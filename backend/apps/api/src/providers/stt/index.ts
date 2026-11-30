import type { ServerEnv } from '../../config/env.js';
import { createFakeSttProvider } from './fake.js';
import { createSarvamSttProvider } from './sarvam.js';

export interface SttTranscribeInput {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  languageHint?: string;
}

export interface SttTranscribeResult {
  transcript: string;
  languageCode: string;
}

export interface SttProvider {
  transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult>;
}

export function createSttProvider(env: ServerEnv): SttProvider {
  if (env.USE_FAKE_PROVIDERS) {
    return createFakeSttProvider();
  }
  return createSarvamSttProvider(env);
}
