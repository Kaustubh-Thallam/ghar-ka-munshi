import type { QueryPlan } from '@gkm/shared';
import type { LlmProvider } from '../../providers/llm/index.js';

export async function planAskQuery(params: {
  llmProvider: LlmProvider;
  question: string;
  todayIso: string;
  timeZone: string;
  languageHint: string;
}): Promise<QueryPlan> {
  return params.llmProvider.planAskQuery({
    question: params.question,
    todayIso: params.todayIso,
    timeZone: params.timeZone,
    languageHint: params.languageHint,
  });
}
