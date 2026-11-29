import type { BriefingItemDTO, EntryStatus, EntryType } from '@gkm/shared';
import { formatPlainRupees } from '../../domain/amounts.js';
import { daysBetween, getLocalTodayIso } from '../../domain/dates.js';

export interface BriefingCandidateEntry {
  id: string;
  type: EntryType;
  status: EntryStatus;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  createdAt: Date;
}

const MAX_BRIEFING_ITEMS = 5;
const MAX_BRIEFING_WORDS = 60;
const PENDING_LOAN_MAX_ITEMS = 2;
const PENDING_LOAN_MIN_DAYS = 7;

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  const yy = String(utc.getUTCFullYear()).padStart(4, '0');
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function capWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return words.join(' ');
  }
  const clipped = words.slice(0, maxWords).join(' ').replace(/[,;:\s]+$/, '');
  return clipped.endsWith('.') ? clipped : `${clipped}.`;
}

function formatBillBrief(entry: BriefingCandidateEntry, label: string): string {
  const amt =
    typeof entry.amountMinor === 'number' && entry.amountMinor > 0
      ? ` ${formatPlainRupees(entry.amountMinor)} rupees`
      : '';
  const cleanTitle =
    !amt && label.toLowerCase().startsWith('due ')
      ? entry.title.replace(/\s+due$/i, '').trim() || entry.title
      : entry.title;
  return `${cleanTitle}${amt} ${label}`;
}

export function selectBriefingContent(params: {
  entries: readonly BriefingCandidateEntry[];
  now: Date;
  timeZone: string;
  gasCycleDays: number;
}): { briefingDate: string; items: BriefingItemDTO[]; text: string } {
  const todayIso = getLocalTodayIso(params.now, params.timeZone);
  const tomorrowIso = shiftIsoDate(todayIso, 1);

  const selected: BriefingItemDTO[] = [];

  const openBills = params.entries.filter(
    (e) =>
      e.type === 'bill_due' &&
      e.status !== 'paid' &&
      e.status !== 'settled' &&
      e.status !== 'info' &&
      e.dueDate !== null,
  );

  // 1. Overdue bills (oldest due first)
  const overdueBills = openBills
    .filter((b) => b.dueDate! < todayIso)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  for (const bill of overdueBills) {
    if (selected.length >= MAX_BRIEFING_ITEMS) break;
    selected.push({
      kind: 'overdue_bill',
      entryId: bill.id,
      text: formatBillBrief(bill, `overdue since ${bill.dueDate}`),
    });
  }

  // 2. Bills due today
  const dueTodayBills = openBills.filter((b) => b.dueDate === todayIso);
  for (const bill of dueTodayBills) {
    if (selected.length >= MAX_BRIEFING_ITEMS) break;
    selected.push({
      kind: 'bill_due_today',
      entryId: bill.id,
      text: formatBillBrief(bill, 'due today'),
    });
  }

  // 3. Bills due tomorrow
  const dueTomorrowBills = openBills.filter((b) => b.dueDate === tomorrowIso);
  for (const bill of dueTomorrowBills) {
    if (selected.length >= MAX_BRIEFING_ITEMS) break;
    selected.push({
      kind: 'bill_due_tomorrow',
      entryId: bill.id,
      text: formatBillBrief(bill, 'due tomorrow'),
    });
  }

  // 4. Gas booked >= gasCycleDays (default 21) days ago
  if (selected.length < MAX_BRIEFING_ITEMS) {
    const gasEntries = params.entries
      .filter((e) => e.type === 'gas_booked' || e.type === 'gas_delivered')
      .map((e) => ({
        entry: e,
        dateIso: e.eventDate ?? getLocalTodayIso(e.createdAt, params.timeZone),
      }))
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

    const latestGas = gasEntries[0];
    if (latestGas) {
      const daysAgo = daysBetween(latestGas.dateIso, todayIso);
      if (daysAgo >= params.gasCycleDays) {
        selected.push({
          kind: 'gas_nudge',
          entryId: latestGas.entry.id,
          text: `Gas was last recorded ${daysAgo} days ago`,
        });
      }
    }
  }

  // 5. Pending money >= 7 days (max 2, largest outstanding first)
  if (selected.length < MAX_BRIEFING_ITEMS) {
    const pendingLoans = params.entries
      .filter((e) => {
        if (
          (e.type !== 'money_lent' && e.type !== 'money_borrowed') ||
          (e.status !== 'pending' && e.status !== 'partial')
        ) {
          return false;
        }
        const dateIso = e.eventDate ?? getLocalTodayIso(e.createdAt, params.timeZone);
        return daysBetween(dateIso, todayIso) >= PENDING_LOAN_MIN_DAYS;
      })
      .sort((a, b) => {
        const amtA = a.outstandingMinor ?? a.amountMinor ?? 0;
        const amtB = b.outstandingMinor ?? b.amountMinor ?? 0;
        return amtB - amtA;
      })
      .slice(0, PENDING_LOAN_MAX_ITEMS);

    for (const loan of pendingLoans) {
      if (selected.length >= MAX_BRIEFING_ITEMS) break;
      const minor = loan.outstandingMinor ?? loan.amountMinor ?? 0;
      const rupeesText = minor > 0 ? `${formatPlainRupees(minor)} rupees` : '';
      const contact = loan.contactName?.trim() || loan.title;
      const phrase =
        loan.type === 'money_lent'
          ? `${contact} owes ${rupeesText}`.trim()
          : `owe ${contact} ${rupeesText}`.trim();
      selected.push({
        kind: 'pending_money',
        entryId: loan.id,
        text: phrase,
      });
    }
  }

  if (selected.length === 0) {
    const upcomingBills = openBills.length;
    const totalReceivableMinor = params.entries
      .filter((e) => e.type === 'money_lent' && (e.status === 'pending' || e.status === 'partial'))
      .reduce((sum, e) => sum + (e.outstandingMinor ?? e.amountMinor ?? 0), 0);

    if (upcomingBills > 0 || totalReceivableMinor > 0) {
      const parts: string[] = [];
      if (upcomingBills > 0) {
        parts.push(`${upcomingBills} upcoming ${upcomingBills === 1 ? 'bill' : 'bills'}`);
      }
      if (totalReceivableMinor > 0) {
        parts.push(`${formatPlainRupees(totalReceivableMinor)} rupees pending to receive`);
      }
      return {
        briefingDate: todayIso,
        items: [],
        text: capWords(
          `Good morning! Nothing urgent today; you have ${parts.join(' and ')}.`,
          MAX_BRIEFING_WORDS,
        ),
      };
    }

    return {
      briefingDate: todayIso,
      items: [],
      text: 'Good morning! Everything in your household ledger is up to date today.',
    };
  }

  const rawText = `Good morning! ${selected.map((item) => item.text).join('; ')}.`;
  return {
    briefingDate: todayIso,
    items: selected,
    text: capWords(rawText, MAX_BRIEFING_WORDS),
  };
}
