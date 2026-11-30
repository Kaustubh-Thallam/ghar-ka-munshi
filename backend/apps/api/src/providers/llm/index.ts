import type {
  AskComposerOutput,
  CaptureDTO,
  LlmTurnOutput,
  QueryPlan,
} from '@gkm/shared';
import type { ServerEnv } from '../../config/env.js';
import type { AskRetrievedEntry } from '../../domain/guardrails.js';
import type { PromptOpenObligation } from '../../modules/captures/matcher.js';
import { createFakeLlmProvider } from './fake.js';
import { createGroqLlmProvider } from './groq.js';

export interface ExtractTurnInput {
  text: string;
  languageHint: string;
  todayIso: string;
  timeZone: string;
  mode: 'auto' | 'capture' | 'ask';
  activeCapture?: CaptureDTO | null;
  openObligations?: readonly PromptOpenObligation[];
}

export interface PlanAskInput {
  question: string;
  todayIso: string;
  timeZone: string;
  languageHint: string;
}

export interface ComposeAskInput {
  question: string;
  language: string;
  todayIso: string;
  entries: AskRetrievedEntry[];
  faqContext?: string | null;
  scopeMode?: 'faq' | 'out_of_scope_refusal' | null;
}

export interface LlmProvider {
  extractTurn(input: ExtractTurnInput): Promise<LlmTurnOutput>;
  planAskQuery(input: PlanAskInput): Promise<QueryPlan>;
  composeAskAnswer(input: ComposeAskInput): Promise<AskComposerOutput>;
}

export function createLlmProvider(env: ServerEnv): LlmProvider {
  if (env.USE_FAKE_PROVIDERS) {
    return createFakeLlmProvider();
  }
  return createGroqLlmProvider(env);
}
