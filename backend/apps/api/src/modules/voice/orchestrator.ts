import type {
  CaptureDTO,
  CaptureSource,
  VoiceTurnContext,
  VoiceTurnResult,
} from '@gkm/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { households, members } from '../../db/schema.js';
import { getLocalTodayIso } from '../../domain/dates.js';
import { resolveReplyLanguage } from '../../domain/language.js';
import type { AppDeps } from '../../lib/app-deps.js';
import { AppError } from '../../lib/errors.js';
import type { AuthContext } from '../../plugins/auth.js';
import { answerHouseholdQuestion } from '../ask/composer.js';
import { getBriefingService } from '../briefings/service.js';
import {
  applyLlmCorrectionToItems,
  buildVerifiedReadBackText,
  normalizeLlmItemsToCaptureItems,
} from '../captures/extraction.js';
import {
  attachMatchedTargets,
  fetchOpenObligations,
  toPromptOpenObligations,
} from '../captures/matcher.js';
import {
  cancelCapture,
  confirmCapture,
  createPendingCapture,
  getActiveCaptureForTurn,
  updateCaptureItems,
} from '../captures/service.js';
import { undoLastEntryBatch } from '../entries/service.js';
import { requireDb } from '../households/service.js';
import { synthesizeAndCacheTts } from '../tts/service.js';
import { detectFastPathIntent } from './fast-path.js';

const NOT_UNDERSTOOD_MESSAGES: Record<string, string> = {
  'en-IN': 'Could not understand that clearly. Please try again.',
  'hi-IN': 'स्पष्ट समझ नहीं पाया। कृपया फिर से बोलें या लिखें।',
  'te-IN': 'మీరు చెప్పింది స్పష్టంగా అర్థం కాలేదు. దయచేసి మళ్లీ చెప్పండి.',
  'ta-IN': 'தெளிவாகப் புரியவில்லை. தயவுசெய்து மீண்டும் சொல்லுங்கள்.',
  'kn-IN': 'ಸ್ಪಷ್ಟವಾಗಿ ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'ml-IN': 'വ്യക്തമായി മനസ്സിലായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കൂ.',
  'mr-IN': 'स्पष्ट समजले नाही. कृपया पुन्हा प्रयत्न करा.',
  'gu-IN': 'સ્પષ્ટ સમજાયું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો.',
  'pa-IN': 'ਸਾਫ਼ ਸਮਝ ਨਹੀਂ ਆਇਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
  'bn-IN': 'স্পষ্ট বুঝতে পারিনি। অনুগ্রহ করে আবার চেষ্টা করুন।',
  'or-IN': 'ସ୍ପଷ୍ଟ ଭାବେ ବୁଝିପାରିଲି ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
};

export interface ProcessVoiceTurnInput {
  source: CaptureSource;
  text: string;
  sttLanguageCode?: string | null;
  context: VoiceTurnContext;
}

async function confirmActiveCaptureOrAck(params: {
  deps: AppDeps;
  ctx: AuthContext;
  turnId: string;
  transcript: string;
  language: string;
  activeCapture: CaptureDTO;
}): Promise<VoiceTurnResult> {
  try {
    const confirmed = await confirmCapture(
      params.deps,
      params.ctx,
      params.activeCapture.id,
      { largeAmountAcknowledged: false },
    );
    return {
      kind: 'capture_confirmed',
      turnId: params.turnId,
      transcript: params.transcript,
      language: params.language,
      replyText: confirmed.replyText,
      tts: confirmed.tts,
      captureId: params.activeCapture.id,
      entries: confirmed.entries,
    };
  } catch (err) {
    if (
      err instanceof AppError &&
      err.code === 'LARGE_AMOUNT_CONFIRMATION_REQUIRED'
    ) {
      const ackPrompt = 'Large amount detected (₹1,00,000 or more). Please confirm to save.';
      const tts = await synthesizeAndCacheTts(params.deps, {
        householdId: params.ctx.householdId,
        text: ackPrompt,
        language: params.language,
      });
      return {
        kind: 'needs_large_amount_ack',
        turnId: params.turnId,
        transcript: params.transcript,
        language: params.language,
        replyText: ackPrompt,
        tts,
        capture: params.activeCapture,
      };
    }
    throw err;
  }
}

export async function processVoiceTurn(
  deps: AppDeps,
  ctx: AuthContext,
  input: ProcessVoiceTurnInput,
): Promise<VoiceTurnResult> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();
  const turnId = uuidv7();
  const transcript = input.text.trim();

  const [[hhRow], [memberRow], openRows] = await Promise.all([
    db
      .select({ timezone: households.timezone })
      .from(households)
      .where(and(eq(households.id, ctx.householdId), isNull(households.deletedAt)))
      .limit(1),
    db
      .select({ replyLanguage: members.replyLanguage })
      .from(members)
      .where(
        and(
          eq(members.id, ctx.memberId),
          eq(members.householdId, ctx.householdId),
          isNull(members.deletedAt),
        ),
      )
      .limit(1),
    fetchOpenObligations(db, ctx.householdId),
  ]);

  const timeZone = hhRow?.timezone ?? deps.env.DEFAULT_TIMEZONE;
  const todayIso = getLocalTodayIso(now, timeZone);
  const memberReplyLanguage = memberRow?.replyLanguage ?? 'auto';

  const activeCapture = input.context.activeCaptureId
    ? await getActiveCaptureForTurn(deps, ctx, input.context.activeCaptureId)
    : null;

  // Fast-path multilingual confirm/reject when activeCapture is pending
  if (activeCapture) {
    const fastIntent = detectFastPathIntent(transcript);
    const fastLang = resolveReplyLanguage({
      memberReplyLanguage,
      sttLanguageCode: input.sttLanguageCode ?? null,
      llmDetectedLanguage: activeCapture.language,
      transcript,
    });

    if (fastIntent === 'confirm') {
      return confirmActiveCaptureOrAck({
        deps,
        ctx,
        turnId,
        transcript,
        language: fastLang,
        activeCapture,
      });
    }

    if (fastIntent === 'reject') {
      await cancelCapture(deps, ctx, activeCapture.id);
      const replyText = 'Cancelled.';
      const tts = await synthesizeAndCacheTts(deps, {
        householdId: ctx.householdId,
        text: replyText,
        language: fastLang,
      });
      return {
        kind: 'capture_cancelled',
        turnId,
        transcript,
        language: fastLang,
        replyText,
        tts,
        captureId: activeCapture.id,
      };
    }
  }

  const extractLanguageHint =
    memberReplyLanguage !== 'auto'
      ? memberReplyLanguage
      : input.sttLanguageCode && input.sttLanguageCode !== 'unknown'
        ? input.sttLanguageCode
        : input.context.languageHint;

  const llmTurn = await deps.llmProvider.extractTurn({
    text: transcript,
    languageHint: extractLanguageHint,
    todayIso,
    timeZone,
    mode: input.context.mode,
    activeCapture,
    openObligations: toPromptOpenObligations(openRows),
  });

  const resolvedLanguage = resolveReplyLanguage({
    memberReplyLanguage,
    sttLanguageCode: input.sttLanguageCode ?? null,
    llmDetectedLanguage: llmTurn.detectedLanguage,
    transcript,
  });

  if (activeCapture && llmTurn.intent === 'confirm') {
    return confirmActiveCaptureOrAck({
      deps,
      ctx,
      turnId,
      transcript,
      language: resolvedLanguage,
      activeCapture,
    });
  }

  if (activeCapture && llmTurn.intent === 'reject') {
    await cancelCapture(deps, ctx, activeCapture.id);
    const replyText = 'Cancelled.';
    const tts = await synthesizeAndCacheTts(deps, {
      householdId: ctx.householdId,
      text: replyText,
      language: resolvedLanguage,
    });
    return {
      kind: 'capture_cancelled',
      turnId,
      transcript,
      language: resolvedLanguage,
      replyText,
      tts,
      captureId: activeCapture.id,
    };
  }

  if (activeCapture && llmTurn.intent === 'correct') {
    const correctedItems = attachMatchedTargets({
      items: applyLlmCorrectionToItems({
        existingItems: activeCapture.items,
        correction: llmTurn,
      }),
      openRows,
      transcript: activeCapture.transcript,
      targetIdOverrides: activeCapture.items.map((i) => i.targetEntry?.entryId ?? undefined),
    });
    const readBackText = buildVerifiedReadBackText(null, correctedItems);
    const updatedCapture = await updateCaptureItems(
      deps,
      ctx,
      activeCapture.id,
      correctedItems,
      readBackText,
    );
    const tts = await synthesizeAndCacheTts(deps, {
      householdId: ctx.householdId,
      text: readBackText,
      language: resolvedLanguage,
    });
    return {
      kind: 'capture_updated',
      turnId,
      transcript,
      language: resolvedLanguage,
      replyText: readBackText,
      tts,
      capture: updatedCapture,
    };
  }

  if (llmTurn.intent === 'undo_last') {
    const undoneEntries = await undoLastEntryBatch(deps.db!, deps.events, ctx, now);
    const titlePreview = undoneEntries[0]?.title ?? 'last entry';
    const replyText =
      undoneEntries.length === 1
        ? `Removed ${titlePreview}.`
        : `Removed ${undoneEntries.length} items.`;
    const tts = await synthesizeAndCacheTts(deps, {
      householdId: ctx.householdId,
      text: replyText,
      language: resolvedLanguage,
    });
    return {
      kind: 'undo_done',
      turnId,
      transcript,
      language: resolvedLanguage,
      replyText,
      tts,
      entries: undoneEntries,
    };
  }

  if (llmTurn.intent === 'briefing') {
    const briefing = await getBriefingService(deps).getTodayBriefing(ctx);
    return {
      kind: 'briefing',
      turnId,
      transcript,
      language: briefing.language,
      replyText: briefing.text,
      tts: briefing.tts,
      briefing,
    };
  }

  if (
    input.context.mode === 'ask' ||
    (input.context.mode === 'auto' && llmTurn.intent === 'ask')
  ) {
    const question = (llmTurn.question ?? transcript).trim();
    const answer = await answerHouseholdQuestion(
      deps,
      ctx,
      {
        question: question.length >= 2 ? question : transcript,
        languageHint: resolvedLanguage,
      },
      llmTurn.detectedLanguage,
    );
    return {
      kind: 'answer',
      turnId,
      transcript,
      language: answer.language,
      replyText: answer.answerText,
      tts: answer.tts,
      answer,
    };
  }

  if (llmTurn.intent === 'capture' && llmTurn.items.length > 0) {
    const normalizedItems = normalizeLlmItemsToCaptureItems({
      items: llmTurn.items,
      now,
      timeZone,
    });
    const items = attachMatchedTargets({
      items: normalizedItems,
      openRows,
      transcript,
    });
    const readBackText = buildVerifiedReadBackText(
      llmTurn.readBackInUserLanguage,
      items,
    );

    const missingSummary = items
      .filter((i) => i.missingFields.length > 0)
      .map((i) => `${i.title} missing ${i.missingFields.join(', ')}`);
    const clarificationQuestion =
      missingSummary.length > 0 ? missingSummary.join('; ') : null;

    const capture = await createPendingCapture(deps, ctx, {
      source: input.source,
      transcript,
      language: resolvedLanguage,
      readBackText,
      clarificationQuestion,
      items,
    });

    const tts = await synthesizeAndCacheTts(deps, {
      householdId: ctx.householdId,
      text: readBackText,
      language: resolvedLanguage,
    });

    return {
      kind: 'capture_created',
      turnId,
      transcript,
      language: resolvedLanguage,
      replyText: readBackText,
      tts,
      capture,
    };
  }

  const replyText =
    NOT_UNDERSTOOD_MESSAGES[resolvedLanguage] ?? NOT_UNDERSTOOD_MESSAGES['en-IN']!;
  const tts = await synthesizeAndCacheTts(deps, {
    householdId: ctx.householdId,
    text: replyText,
    language: resolvedLanguage,
  });
  return {
    kind: 'not_understood',
    turnId,
    transcript,
    language: resolvedLanguage,
    replyText,
    tts,
  };
}
