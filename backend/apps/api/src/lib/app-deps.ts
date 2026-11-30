import type { ServerEnv } from '../config/env.js';
import type { DbClient } from '../db/client.js';
import type { LlmProvider } from '../providers/llm/index.js';
import type { SttProvider } from '../providers/stt/index.js';
import type { TtsProvider } from '../providers/tts/index.js';
import type { Clock } from './clock.js';
import type { AppEventBus } from './events.js';

export interface AppDeps {
  env: ServerEnv;
  db: DbClient | null;
  events: AppEventBus;
  clock: Clock;
  sttProvider: SttProvider;
  llmProvider: LlmProvider;
  ttsProvider: TtsProvider;
  checkDbReady?: () => Promise<void>;
}
