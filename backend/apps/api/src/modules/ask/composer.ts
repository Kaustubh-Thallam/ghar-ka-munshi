import type { AnswerDTO, AskRequestInput } from '@gkm/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { households, members } from '../../db/schema.js';
import { getLocalTodayIso } from '../../domain/dates.js';
import { verifyAskGrounding } from '../../domain/guardrails.js';
import { resolveReplyLanguage } from '../../domain/language.js';
import type { AppDeps } from '../../lib/app-deps.js';
import type { AuthContext } from '../../plugins/auth.js';
import { requireDb } from '../households/service.js';
import { synthesizeAndCacheTts } from '../tts/service.js';
import { executeAskQuery } from './executor.js';
import { APP_FAQ_CONTEXT, getLocalizedFaqAnswer } from './faq.js';
import { classifyAskSecurityAndScope, getSecurityRefusalText } from './guard.js';
import { planAskQuery } from './planner.js';

async function buildStaticGroundedAnswer(params: {
  deps: AppDeps;
  householdId: string;
  question: string;
  language: string;
  answerText: string;
}): Promise<AnswerDTO> {
  const tts = await synthesizeAndCacheTts(params.deps, {
    householdId: params.householdId,
    text: params.answerText,
    language: params.language,
  });

  return {
    questionText: params.question,
    answerText: params.answerText,
    language: params.language,
    citedEntries: [],
    grounded: true,
    tts,
  };
}

function answerFaqSafely(params: {
  question: string;
  language: string;
}): string {
  // Localized FAQ answers for primary app languages ensure instant zero-hallucination guidance
  return getLocalizedFaqAnswer(params.question, params.language);
}

export async function answerHouseholdQuestion(
  deps: AppDeps,
  ctx: AuthContext,
  input: AskRequestInput,
  detectedLanguageOverride?: string | null,
): Promise<AnswerDTO> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();

  const [[hhRow], [memberRow]] = await Promise.all([
    db
      .select({ name: households.name, timezone: households.timezone })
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
  ]);

  const timeZone = hhRow?.timezone ?? deps.env.DEFAULT_TIMEZONE;
  const todayIso = getLocalTodayIso(now, timeZone);

  const language = resolveReplyLanguage({
    memberReplyLanguage: memberRow?.replyLanguage ?? 'auto',
    sttLanguageCode:
      input.languageHint && input.languageHint !== 'auto' ? input.languageHint : null,
    llmDetectedLanguage: detectedLanguageOverride ?? null,
    transcript: input.question,
  });

  const guardDecision = classifyAskSecurityAndScope({
    question: input.question,
    householdName: hhRow?.name ?? '',
  });

  if (guardDecision === 'cross_tenant_blocked' || guardDecision === 'out_of_scope') {
    return buildStaticGroundedAnswer({
      deps,
      householdId: ctx.householdId,
      question: input.question,
      language,
      answerText: getSecurityRefusalText(guardDecision, language),
    });
  }

  if (guardDecision === 'app_faq') {
    let faqAnswer = answerFaqSafely({ question: input.question, language });
    if (
      !deps.env.USE_FAKE_PROVIDERS &&
      language !== 'en-IN' &&
      language !== 'hi-IN' &&
      language !== 'te-IN' &&
      language !== 'ta-IN'
    ) {
      try {
        const composedFaq = await deps.llmProvider.composeAskAnswer({
          question: input.question,
          language,
          todayIso,
          entries: [],
          faqContext: APP_FAQ_CONTEXT,
        });
        if (composedFaq.answerText.trim()) {
          faqAnswer = composedFaq.answerText.trim();
        }
      } catch {
        // Fall back to deterministic FAQ answer if LLM fails
      }
    }
    return buildStaticGroundedAnswer({
      deps,
      householdId: ctx.householdId,
      question: input.question,
      language,
      answerText: faqAnswer,
    });
  }

  const plan = await planAskQuery({
    llmProvider: deps.llmProvider,
    question: input.question,
    todayIso,
    timeZone,
    languageHint: language,
  });

  if (plan.queryKind === 'other_household_blocked') {
    return buildStaticGroundedAnswer({
      deps,
      householdId: ctx.householdId,
      question: input.question,
      language,
      answerText: getSecurityRefusalText('cross_tenant_blocked', language),
    });
  }

  if (plan.queryKind === 'out_of_scope') {
    return buildStaticGroundedAnswer({
      deps,
      householdId: ctx.householdId,
      question: input.question,
      language,
      answerText: getSecurityRefusalText('out_of_scope', language),
    });
  }

  if (plan.queryKind === 'app_faq') {
    let faqAnswer = answerFaqSafely({ question: input.question, language });
    if (
      !deps.env.USE_FAKE_PROVIDERS &&
      language !== 'en-IN' &&
      language !== 'hi-IN' &&
      language !== 'te-IN' &&
      language !== 'ta-IN'
    ) {
      try {
        const composedFaq = await deps.llmProvider.composeAskAnswer({
          question: input.question,
          language,
          todayIso,
          entries: [],
          faqContext: APP_FAQ_CONTEXT,
        });
        if (composedFaq.answerText.trim()) {
          faqAnswer = composedFaq.answerText.trim();
        }
      } catch {
        // Fall back safely
      }
    }
    return buildStaticGroundedAnswer({
      deps,
      householdId: ctx.householdId,
      question: input.question,
      language,
      answerText: faqAnswer,
    });
  }

  const retrievedEntries = await executeAskQuery({
    db,
    householdId: ctx.householdId,
    plan,
    question: input.question,
    now,
    timeZone,
  });

  const composed = await deps.llmProvider.composeAskAnswer({
    question: input.question,
    language,
    todayIso,
    entries: retrievedEntries,
  });

  const verified = verifyAskGrounding({
    answerText: composed.answerText,
    citedEntryIds: composed.citedEntryIds,
    retrievedEntries,
  });

  const byId = new Map(retrievedEntries.map((entry) => [entry.id, entry]));
  const citedEntries = verified.citedEntryIds
    .map((id) => byId.get(id))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);

  const tts = await synthesizeAndCacheTts(deps, {
    householdId: ctx.householdId,
    text: verified.answerText,
    language,
  });

  return {
    questionText: input.question,
    answerText: verified.answerText,
    language,
    citedEntries,
    grounded: verified.grounded,
    tts,
  };
}
