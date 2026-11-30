import type { BriefingDTO } from '@gkm/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { entries, households, members } from '../../db/schema.js';
import { getLocalTodayIso } from '../../domain/dates.js';
import { resolveReplyLanguage } from '../../domain/language.js';
import type { AppDeps } from '../../lib/app-deps.js';
import type { AppEventBus } from '../../lib/events.js';
import type { AuthContext } from '../../plugins/auth.js';
import { requireDb } from '../households/service.js';
import { synthesizeAndCacheTts } from '../tts/service.js';
import {
  selectBriefingContent,
  selectHouseholdAlerts,
  type HouseholdAlertDTO,
} from './selector.js';

export interface BriefingService {
  getTodayBriefing(
    ctx: AuthContext,
    opts?: { forceRegenerate?: boolean; preferredLanguage?: string | null },
  ): Promise<BriefingDTO>;
  getAlerts(ctx: AuthContext): Promise<{ alerts: HouseholdAlertDTO[]; date: string }>;
  invalidateHousehold(householdId: string): void;
}

const serviceByEventBus = new WeakMap<AppEventBus, BriefingService>();

export function getBriefingService(deps: AppDeps): BriefingService {
  const existing = serviceByEventBus.get(deps.events);
  if (existing) {
    return existing;
  }

  const cache = new Map<string, BriefingDTO>();

  function invalidateHousehold(householdId: string): void {
    const prefix = `${householdId}:`;
    for (const key of cache.keys()) {
      if (key.startsWith(prefix)) {
        cache.delete(key);
      }
    }
  }

  deps.events.on('entries:mutated', ({ householdId }) => {
    invalidateHousehold(householdId);
  });

  const service: BriefingService = {
    invalidateHousehold,
    async getTodayBriefing(ctx, opts = {}) {
      const db = requireDb(deps.db);
      const now = deps.clock.now();

      const [[hhRow], [memberRow]] = await Promise.all([
        db
          .select({
            timezone: households.timezone,
            gasCycleDays: households.gasCycleDays,
          })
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
      const gasCycleDays = hhRow?.gasCycleDays ?? 21;
      const language = resolveReplyLanguage({
        memberReplyLanguage: memberRow?.replyLanguage ?? 'auto',
        sttLanguageCode: opts.preferredLanguage ?? null,
      });
      const localDate = getLocalTodayIso(now, timeZone);
      const cacheKey = `${ctx.householdId}:${localDate}:${language}`;

      if (opts.forceRegenerate) {
        invalidateHousehold(ctx.householdId);
      } else {
        const cached = cache.get(cacheKey);
        if (cached) {
          return cached;
        }
      }

      const activeEntries = await db
        .select({
          id: entries.id,
          type: entries.type,
          status: entries.status,
          title: entries.title,
          contactName: entries.contactName,
          amountMinor: entries.amountMinor,
          outstandingMinor: entries.outstandingMinor,
          eventDate: entries.eventDate,
          dueDate: entries.dueDate,
          createdAt: entries.createdAt,
        })
        .from(entries)
        .where(and(eq(entries.householdId, ctx.householdId), isNull(entries.deletedAt)));

      const selected = selectBriefingContent({
        entries: activeEntries,
        now,
        timeZone,
        gasCycleDays,
        language,
      });

      const tts = await synthesizeAndCacheTts(deps, {
        householdId: ctx.householdId,
        text: selected.text,
        language,
      });

      const briefing: BriefingDTO = {
        briefingDate: selected.briefingDate,
        language,
        text: selected.text,
        items: selected.items,
        tts,
      };

      cache.set(cacheKey, briefing);
      return briefing;
    },

    async getAlerts(ctx) {
      const db = requireDb(deps.db);
      const now = deps.clock.now();
      const [hhRow] = await db
        .select({
          timezone: households.timezone,
          gasCycleDays: households.gasCycleDays,
        })
        .from(households)
        .where(and(eq(households.id, ctx.householdId), isNull(households.deletedAt)))
        .limit(1);

      const timeZone = hhRow?.timezone ?? deps.env.DEFAULT_TIMEZONE;
      const gasCycleDays = hhRow?.gasCycleDays ?? 21;
      const activeEntries = await db
        .select({
          id: entries.id,
          type: entries.type,
          status: entries.status,
          title: entries.title,
          contactName: entries.contactName,
          amountMinor: entries.amountMinor,
          outstandingMinor: entries.outstandingMinor,
          eventDate: entries.eventDate,
          dueDate: entries.dueDate,
          createdAt: entries.createdAt,
        })
        .from(entries)
        .where(and(eq(entries.householdId, ctx.householdId), isNull(entries.deletedAt)));

      return {
        date: getLocalTodayIso(now, timeZone),
        alerts: selectHouseholdAlerts({
          entries: activeEntries,
          now,
          timeZone,
          gasCycleDays,
        }),
      };
    },
  };

  serviceByEventBus.set(deps.events, service);
  return service;
}
