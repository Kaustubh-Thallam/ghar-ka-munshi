import type { ServerEnv } from '../../config/env.js';
import { createFakeTtsProvider } from './fake.js';
import { createSarvamTtsProvider } from './sarvam.js';

export interface TtsSynthesizeInput {
  text: string;
  languageCode: string;
}

export interface TtsSynthesizeResult {
  audioBytes: Buffer;
  contentType: string;
  model: string;
  speaker: string;
}

export interface TtsProvider {
  readonly model: string;
  readonly speaker: string;
  synthesize(input: TtsSynthesizeInput): Promise<TtsSynthesizeResult>;
}

export function createTtsProvider(env: ServerEnv): TtsProvider {
  if (env.USE_FAKE_PROVIDERS) {
    return createFakeTtsProvider(env);
  }
  return createSarvamTtsProvider(env);
}
