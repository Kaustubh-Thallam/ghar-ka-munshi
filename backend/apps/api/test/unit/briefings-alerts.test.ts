import { describe, expect, it } from 'vitest';
import { selectHouseholdAlerts } from '../../src/modules/briefings/selector.js';

describe('selectHouseholdAlerts', () => {
  const now = new Date('2026-11-30T08:00:00Z'); // IST 2026-11-30 13:30
  const timeZone = 'Asia/Kolkata';

  it('produces overdue, due-today, and 7-day prior upcoming due alerts while excluding >7d or settled bills', () => {
    const alerts = selectHouseholdAlerts({
      now,
      timeZone,
      gasCycleDays: 21,
      entries: [
        {
          id: 'bill-overdue',
          type: 'bill_due',
          status: 'due',
          title: 'EB Bill',
          contactName: 'TNEB',
          amountMinor: 185_000,
          outstandingMinor: 185_000,
          eventDate: '2026-11-20',
          dueDate: '2026-11-27',
          createdAt: now,
        },
        {
          id: 'bill-today',
          type: 'bill_due',
          status: 'due',
          title: 'Water Bill',
          contactName: null,
          amountMinor: 40_000,
          outstandingMinor: 40_000,
          eventDate: '2026-11-20',
          dueDate: '2026-11-30',
          createdAt: now,
        },
        {
          id: 'bill-upcoming-3d',
          type: 'bill_due',
          status: 'due',
          title: 'Fiber Internet',
          contactName: 'Airtel',
          amountMinor: 99_900,
          outstandingMinor: 99_900,
          eventDate: '2026-11-25',
          dueDate: '2026-12-03',
          createdAt: now,
        },
        {
          id: 'bill-upcoming-7d',
          type: 'bill_due',
          status: 'due',
          title: 'Society Maintenance',
          contactName: null,
          amountMinor: 250_000,
          outstandingMinor: 250_000,
          eventDate: '2026-11-25',
          dueDate: '2026-12-07',
          createdAt: now,
        },
        {
          id: 'bill-far-8d',
          type: 'bill_due',
          status: 'due',
          title: 'Future School Fee',
          contactName: null,
          amountMinor: 500_000,
          outstandingMinor: 500_000,
          eventDate: '2026-11-25',
          dueDate: '2026-12-08',
          createdAt: now,
        },
        {
          id: 'bill-paid',
          type: 'bill_due',
          status: 'paid',
          title: 'Paid Gas Bill',
          contactName: null,
          amountMinor: 90_000,
          outstandingMinor: 0,
          eventDate: '2026-11-20',
          dueDate: '2026-11-28',
          createdAt: now,
        },
      ],
    });

    expect(alerts.map((a) => [a.entryId, a.kind, a.severity, a.daysDelta])).toEqual([
      ['bill-overdue', 'overdue_bill', 'high', 3],
      ['bill-today', 'due_today', 'high', 0],
      ['bill-upcoming-3d', 'upcoming_due', 'medium', 3],
      ['bill-upcoming-7d', 'upcoming_due', 'medium', 7],
    ]);
  });

  it('produces prior gas refill alerts starting 3 days before gasCycleDays and escalates on cycle day', () => {
    const earlyAlerts = selectHouseholdAlerts({
      now,
      timeZone,
      gasCycleDays: 21,
      entries: [
        {
          id: 'gas-17d',
          type: 'gas_booked',
          status: 'info',
          title: 'Indane Gas',
          contactName: null,
          amountMinor: 90_300,
          outstandingMinor: null,
          eventDate: '2026-11-13',
          dueDate: null,
          createdAt: now,
        },
      ],
    });
    expect(earlyAlerts).toEqual([]);

    const priorAlerts = selectHouseholdAlerts({
      now,
      timeZone,
      gasCycleDays: 21,
      entries: [
        {
          id: 'gas-18d',
          type: 'gas_booked',
          status: 'info',
          title: 'Indane Gas',
          contactName: null,
          amountMinor: 90_300,
          outstandingMinor: null,
          eventDate: '2026-11-12',
          dueDate: null,
          createdAt: now,
        },
      ],
    });
    expect(priorAlerts).toHaveLength(1);
    expect(priorAlerts[0]).toMatchObject({
      entryId: 'gas-18d',
      kind: 'gas_refill',
      severity: 'medium',
      daysDelta: 18,
    });

    const overdueGasAlerts = selectHouseholdAlerts({
      now,
      timeZone,
      gasCycleDays: 21,
      entries: [
        {
          id: 'gas-23d',
          type: 'gas_delivered',
          status: 'info',
          title: 'HP Gas',
          contactName: null,
          amountMinor: 90_300,
          outstandingMinor: null,
          eventDate: '2026-11-07',
          dueDate: null,
          createdAt: now,
        },
      ],
    });
    expect(overdueGasAlerts[0]).toMatchObject({
      kind: 'gas_refill',
      severity: 'high',
      daysDelta: 23,
    });
  });

  it('includes open loans >= 7 days old and omits recent or settled loans', () => {
    const alerts = selectHouseholdAlerts({
      now,
      timeZone,
      gasCycleDays: 21,
      entries: [
        {
          id: 'loan-old-lent',
          type: 'money_lent',
          status: 'pending',
          title: 'Lent to Mohan',
          contactName: 'Mohan',
          amountMinor: 100_000,
          outstandingMinor: 100_000,
          eventDate: '2026-11-15',
          dueDate: null,
          createdAt: now,
        },
        {
          id: 'loan-settled',
          type: 'money_lent',
          status: 'settled',
          title: 'Ramesh ji',
          contactName: 'Ramesh ji',
          amountMinor: 50_000,
          outstandingMinor: 0,
          eventDate: '2026-11-10',
          dueDate: null,
          createdAt: now,
        },
        {
          id: 'loan-recent',
          type: 'money_borrowed',
          status: 'pending',
          title: 'Borrowed yesterday',
          contactName: 'Sita',
          amountMinor: 30_000,
          outstandingMinor: 30_000,
          eventDate: '2026-11-29',
          dueDate: null,
          createdAt: now,
        },
      ],
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      entryId: 'loan-old-lent',
      kind: 'pending_money',
      severity: 'low',
      daysDelta: 15,
    });
  });
});
