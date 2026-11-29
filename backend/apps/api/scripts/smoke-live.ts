import { existsSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { createDb } from '../src/db/client.js';
import { households } from '../src/db/schema.js';
import { createGroqLlmProvider } from '../src/providers/llm/groq.js';
import { createSarvamSttProvider } from '../src/providers/stt/sarvam.js';
import { createSarvamTtsProvider } from '../src/providers/tts/sarvam.js';

if (!process.env.DATABASE_URL && typeof process.loadEnvFile === 'function') {
  const envPath = path.resolve(import.meta.dirname, '../../../../.env');
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

async function main(): Promise<void> {
  const env = parseEnv();
  if (env.USE_FAKE_PROVIDERS) {
    throw new Error('smoke-live requires USE_FAKE_PROVIDERS=false');
  }

  const tts = createSarvamTtsProvider(env);
  const stt = createSarvamSttProvider(env);
  const llm = createGroqLlmProvider(env);

  console.log('1. Testing Sarvam bulbul:v3 TTS (hi-IN, ta-IN, or-IN -> od-IN)...');
  const hiWav = await tts.synthesize({
    text: 'Aaj gas book kiya, Ravi ko 500 rupaye diye, aur bijli ka bill kal hai.',
    languageCode: 'hi-IN',
  });
  if (hiWav.audioBytes.subarray(0, 4).toString('ascii') !== 'RIFF') {
    throw new Error('Sarvam TTS hi-IN did not return RIFF WAV');
  }
  const taWav = await tts.synthesize({
    text: 'Innikku gas book panninen.',
    languageCode: 'ta-IN',
  });
  const odWav = await tts.synthesize({
    text: 'Gas book hela.',
    languageCode: 'or-IN',
  });
  console.log(
    `   TTS OK: hi=${hiWav.audioBytes.length}B, ta=${taWav.audioBytes.length}B, or->od=${odWav.audioBytes.length}B`,
  );

  console.log('2. Testing Sarvam saaras:v4 STT on live WAV...');
  const sttRes = await stt.transcribe({
    buffer: hiWav.audioBytes,
    mimeType: 'audio/wav',
    filename: 'live-hindi.wav',
    languageHint: 'auto',
  });
  console.log(`   STT OK: lang=${sttRes.languageCode} transcript="${sttRes.transcript}"`);

  console.log('3. Testing Groq openai/gpt-oss-120b strict JSON extraction...');
  const llmRes = await llm.extractTurn({
    text: sttRes.transcript,
    languageHint: 'auto',
    todayIso: '2026-11-29',
    timeZone: 'Asia/Kolkata',
    mode: 'auto',
  });
  console.log(
    `   LLM OK: intent=${llmRes.intent} lang=${llmRes.detectedLanguage} items=${llmRes.items.length}`,
  );
  if (llmRes.items.length === 0) {
    throw new Error('Groq LLM extracted 0 items from spoken capture');
  }

  console.log('4. Testing full Fastify + Neon + Sarvam + Groq pipeline...');
  const dbHandle = createDb(env.DATABASE_URL);
  let testHouseholdId: string | null = null;
  try {
    const app = await buildApp({ env, db: dbHandle.db });
    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: {
        householdName: 'Live Smoke Pariwar',
        displayName: 'Amma',
        pin: '4829',
        replyLanguage: 'hi-IN',
      },
    });
    if (hhRes.statusCode !== 201) {
      throw new Error(`POST /households failed: ${hhRes.statusCode} ${hhRes.body}`);
    }
    testHouseholdId = hhRes.json().data.household.id;
    const tokenMatch = String(hhRes.headers['set-cookie']).match(/gkm_session=([^;]+)/);
    const token = tokenMatch?.[1] ?? '';

    // Multipart WAV -> STT -> LLM -> Guardrails -> TTS -> Capture
    const boundary = '----LiveSmokeBoundary';
    const mpPayload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="context"\r\n\r\n{"mode":"auto","durationMs":4000,"languageHint":"auto"}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="live.wav"\r\nContent-Type: audio/wav\r\n\r\n`,
        'utf8',
      ),
      hiWav.audioBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
    ]);

    const voiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: mpPayload,
    });
    if (voiceRes.statusCode !== 200) {
      throw new Error(`POST /voice/turns failed: ${voiceRes.statusCode} ${voiceRes.body}`);
    }
    const turn = voiceRes.json().data;
    if (turn.kind !== 'capture_created' || !turn.capture?.id) {
      throw new Error(`Expected capture_created, got: ${JSON.stringify(turn)}`);
    }
    console.log(
      `   Voice turn OK: items=${turn.capture.items.length}, readBack="${turn.capture.readBackText}"`,
    );

    if (turn.tts?.url) {
      const u = new URL(turn.tts.url);
      const audioRes = await app.inject({
        method: 'GET',
        url: `${u.pathname}${u.search}`,
      });
      if (audioRes.statusCode !== 200 || audioRes.headers['content-type'] !== 'audio/wav') {
        throw new Error(`Signed TTS fetch failed: ${audioRes.statusCode}`);
      }
      console.log(`   Signed TTS audio stream OK: ${audioRes.rawPayload.length}B`);
    }

    // Fast-path confirm
    const confirmRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        text: 'Haan, save kar do',
        context: { mode: 'auto', activeCaptureId: turn.capture.id, languageHint: 'hi-IN' },
      },
    });
    if (confirmRes.statusCode !== 200 || confirmRes.json().data.kind !== 'capture_confirmed') {
      throw new Error(`Fast-path confirm failed: ${confirmRes.statusCode} ${confirmRes.body}`);
    }

    // Live Ask
    const askRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { authorization: `Bearer ${token}` },
      payload: { question: 'Who owes us money?' },
    });
    if (askRes.statusCode !== 200) {
      throw new Error(`POST /ask failed: ${askRes.statusCode} ${askRes.body}`);
    }
    console.log(
      `   Ask OK: grounded=${askRes.json().data.grounded} answer="${askRes.json().data.answerText}"`,
    );

    // Live Briefing
    const briefRes = await app.inject({
      method: 'GET',
      url: '/api/v1/briefings/today',
      headers: { authorization: `Bearer ${token}` },
    });
    if (briefRes.statusCode !== 200) {
      throw new Error(`GET /briefings/today failed: ${briefRes.statusCode} ${briefRes.body}`);
    }
    console.log(`   Briefing OK: "${briefRes.json().data.text}"`);

    await app.close();
  } finally {
    if (testHouseholdId) {
      await dbHandle.db.delete(households).where(eq(households.id, testHouseholdId));
    }
    await dbHandle.close();
  }
  console.log('ALL LIVE SMOKE CHECKS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
