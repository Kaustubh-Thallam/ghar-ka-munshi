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
import { planAskQuery } from './planner.js';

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

  const plan = await planAskQuery({
    llmProvider: deps.llmProvider,
    question: input.question,
    todayIso,
    timeZone,
    languageHint: language,
  });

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
