import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  fromSarvamLangCode,
  isBulbulSupported,
  type TtsDTO,
} from '@gkm/shared';
import { and, eq, gt, isNotNull } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { ttsAssets } from '../../db/schema.js';
import type { AppDeps } from '../../lib/app-deps.js';
import { AppError } from '../../lib/errors.js';
import type { TtsProvider } from '../../providers/tts/index.js';

const TTS_ASSET_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashTtsText(text: string): string {
  return createHash('sha256').update(text.trim(), 'utf8').digest('hex');
}

export function computeTtsSignature(params: {
  ttsId: string;
  exp: number;
  signingSecret: string;
}): string {
  return createHmac('sha256', params.signingSecret)
    .update(`${params.ttsId}:${params.exp}`)
    .digest('hex');
}

export function buildSignedTtsUrl(params: {
  publicApiUrl: string;
  ttsId: string;
  expiresAt: Date;
  signingSecret: string;
}): string {
  const exp = Math.floor(params.expiresAt.getTime() / 1000);
  const sig = computeTtsSignature({
    ttsId: params.ttsId,
    exp,
    signingSecret: params.signingSecret,
  });
  const base = params.publicApiUrl.replace(/\/+$/, '');
  return `${base}/api/v1/tts/${params.ttsId}/audio?exp=${exp}&sig=${sig}`;
}

export function verifyTtsSignature(params: {
  ttsId: string;
  exp: number;
  sig: string;
  signingSecret: string;
  now: Date;
}): void {
  const nowEpochSec = Math.floor(params.now.getTime() / 1000);
  if (params.exp <= nowEpochSec) {
    throw new AppError('FORBIDDEN', 'Audio link has expired');
  }

  const expected = computeTtsSignature({
    ttsId: params.ttsId,
    exp: params.exp,
    signingSecret: params.signingSecret,
  });

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(params.sig, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError('FORBIDDEN', 'Invalid audio signature');
  }
}

export async function synthesizeAndCacheTts(
  deps: Pick<AppDeps, 'db' | 'env' | 'clock'> & { ttsProvider: TtsProvider },
  params: {
    householdId: string;
    text: string;
    language: string;
  },
): Promise<TtsDTO | null> {
  const normalizedLang = fromSarvamLangCode(params.language);
  if (!isBulbulSupported(normalizedLang)) {
    return null;
  }

  const trimmedText = params.text.trim();
  if (!trimmedText || !deps.db) {
    return null;
  }

  const now = deps.clock.now();
  const textHash = hashTtsText(trimmedText);
  const model = deps.ttsProvider.model;
  const speaker = deps.ttsProvider.speaker;

  const [cached] = await deps.db
    .select({
      id: ttsAssets.id,
      expiresAt: ttsAssets.expiresAt,
      hasBytes: ttsAssets.audioBytes,
    })
    .from(ttsAssets)
    .where(
      and(
        eq(ttsAssets.householdId, params.householdId),
        eq(ttsAssets.textHash, textHash),
        eq(ttsAssets.language, normalizedLang),
        eq(ttsAssets.model, model),
        eq(ttsAssets.speaker, speaker),
        gt(ttsAssets.expiresAt, now),
        isNotNull(ttsAssets.audioBytes),
      ),
    )
    .limit(1);

  if (cached) {
    return {
      id: cached.id,
      url: buildSignedTtsUrl({
        publicApiUrl: deps.env.PUBLIC_API_URL,
        ttsId: cached.id,
        expiresAt: cached.expiresAt,
        signingSecret: deps.env.TTS_URL_SIGNING_SECRET,
      }),
      expiresAt: cached.expiresAt.toISOString(),
      language: normalizedLang,
    };
  }

  let audioBytes: Buffer;
  let contentType: string;
  try {
    const synth = await deps.ttsProvider.synthesize({
      text: trimmedText,
      languageCode: normalizedLang,
    });
    audioBytes = synth.audioBytes;
    contentType = synth.contentType;
  } catch (err) {
    if (err instanceof AppError && err.code === 'TTS_UNAVAILABLE') {
      return null;
    }
    throw err;
  }

  const expiresAt = new Date(now.getTime() + TTS_ASSET_TTL_MS);

  const [upserted] = await deps.db
    .insert(ttsAssets)
    .values({
      householdId: params.householdId,
      textHash,
      language: normalizedLang,
      model,
      speaker,
      text: trimmedText,
      contentType,
      audioBytes,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: [
        ttsAssets.householdId,
        ttsAssets.textHash,
        ttsAssets.language,
        ttsAssets.model,
        ttsAssets.speaker,
      ],
      set: {
        audioBytes,
        contentType,
        expiresAt,
      },
    })
    .returning({
      id: ttsAssets.id,
      expiresAt: ttsAssets.expiresAt,
    });

  if (!upserted) {
    return null;
  }

  return {
    id: upserted.id,
    url: buildSignedTtsUrl({
      publicApiUrl: deps.env.PUBLIC_API_URL,
      ttsId: upserted.id,
      expiresAt: upserted.expiresAt,
      signingSecret: deps.env.TTS_URL_SIGNING_SECRET,
    }),
    expiresAt: upserted.expiresAt.toISOString(),
    language: normalizedLang,
  };
}

export async function fetchOrSynthesizeTtsAudio(params: {
  db: DbClient;
  ttsProvider: TtsProvider;
  ttsId: string;
  now: Date;
}): Promise<{ contentType: string; audioBytes: Buffer }> {
  const [asset] = await params.db
    .select()
    .from(ttsAssets)
    .where(and(eq(ttsAssets.id, params.ttsId), gt(ttsAssets.expiresAt, params.now)))
    .limit(1);

  if (!asset) {
    throw new AppError('NOT_FOUND', 'TTS audio asset not found or expired');
  }

  if (asset.audioBytes && asset.audioBytes.length > 0) {
    return {
      contentType: asset.contentType,
      audioBytes: asset.audioBytes,
    };
  }

  const synth = await params.ttsProvider.synthesize({
    text: asset.text,
    languageCode: asset.language,
  });

  await params.db
    .update(ttsAssets)
    .set({
      audioBytes: synth.audioBytes,
      contentType: synth.contentType,
    })
    .where(eq(ttsAssets.id, asset.id));

  return {
    contentType: synth.contentType,
    audioBytes: synth.audioBytes,
  };
}
