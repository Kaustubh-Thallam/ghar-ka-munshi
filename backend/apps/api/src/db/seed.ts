import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLocalTodayIso } from '../domain/dates.js';
import {
  buildSearchText,
  defaultStatusForEntryType,
  entryTypeToCategory,
  normalizeContactKey,
} from '../domain/entry-types.js';
import { hashPin } from '../modules/auth/pin.js';
import { createDb, type DbClient } from './client.js';
import { entries, households, members } from './schema.js';

export const SEED_IDS = {
  household: '10000000-0000-4000-8000-000000000001',
  amma: '20000000-0000-4000-8000-000000000001',
  appa: '20000000-0000-4000-8000-000000000002',
  ravi: '20000000-0000-4000-8000-000000000003',
  entryMoneyLent: '30000000-0000-4000-8000-000000000001',
  entryBillOverdue: '30000000-0000-4000-8000-000000000002',
  entryBillToday: '30000000-0000-4000-8000-000000000003',
  entryGasBooked: '30000000-0000-4000-8000-000000000004',
  entryHealthNote: '30000000-0000-4000-8000-000000000005',
  entryDocument: '30000000-0000-4000-8000-000000000006',
} as const;

function shiftIsoDate(baseIso: string, daysDelta: number): string {
  const [yStr, mStr, dStr] = baseIso.split('-');
  const utc = new Date(
    Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + daysDelta),
  );
  const y = String(utc.getUTCFullYear()).padStart(4, '0');
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function seedDatabase(
  db: DbClient,
  now: Date = new Date(),
): Promise<void> {
  const timeZone = 'Asia/Kolkata';
  const todayIso = getLocalTodayIso(now, timeZone);
  const ammaPinHash = await hashPin('4829');

  await db
    .insert(households)
    .values({
      id: SEED_IDS.household,
      name: 'Sharma Family',
      inviteCode: 'GHAR26',
      timezone: timeZone,
      gasCycleDays: 21,
    })
    .onConflictDoNothing();

  await db
    .insert(members)
    .values([
      {
        id: SEED_IDS.amma,
        householdId: SEED_IDS.household,
        displayName: 'Amma',
        role: 'owner',
        pinHash: ammaPinHash,
        replyLanguage: 'hi-IN',
        fontScale: 125,
      },
      {
        id: SEED_IDS.appa,
        householdId: SEED_IDS.household,
        displayName: 'Appa',
        role: 'member',
        pinHash: null,
        replyLanguage: 'ta-IN',
        fontScale: 125,
      },
      {
        id: SEED_IDS.ravi,
        householdId: SEED_IDS.household,
        displayName: 'Ravi',
        role: 'member',
        pinHash: null,
        replyLanguage: 'en-IN',
        fontScale: 100,
      },
    ])
    .onConflictDoNothing();

  const seedEntries = [
    {
      id: SEED_IDS.entryMoneyLent,
      householdId: SEED_IDS.household,
      type: 'money_lent' as const,
      category: entryTypeToCategory('money_lent'),
      status: defaultStatusForEntryType('money_lent'),
      title: 'Ramesh ji ko ₹500 udhaar diye',
      contactName: 'Ramesh ji',
      contactKey: normalizeContactKey('Ramesh ji'),
      amountMinor: 50000,
      currency: 'INR',
      outstandingMinor: 50000,
      eventDate: shiftIsoDate(todayIso, -10),
      dueDate: null,
      attributes: {},
      notes: '10 din pehle cash diya tha',
      language: 'hi-IN',
      searchText: buildSearchText({
        title: 'Ramesh ji ko ₹500 udhaar diye',
        contactName: 'Ramesh ji',
        notes: '10 din pehle cash diya tha',
        canonicalEnglish: 'Lent 500 rupees to Ramesh ji',
        keywords: ['ramesh', 'udhaar', 'money lent', '500'],
      }),
      createdByMemberId: SEED_IDS.amma,
      updatedByMemberId: SEED_IDS.amma,
    },
    {
      id: SEED_IDS.entryBillOverdue,
      householdId: SEED_IDS.household,
      type: 'bill_due' as const,
      category: entryTypeToCategory('bill_due'),
      status: defaultStatusForEntryType('bill_due'),
      title: 'EB மின் கட்டணம் — ₹1,850',
      contactName: null,
      contactKey: null,
      amountMinor: 185000,
      currency: 'INR',
      outstandingMinor: null,
      eventDate: null,
      dueDate: shiftIsoDate(todayIso, -2),
      attributes: { billName: 'EB Bill', provider: 'TNEB' },
      notes: 'TNEB monthly electricity bill',
      language: 'ta-IN',
      searchText: buildSearchText({
        title: 'EB மின் கட்டணம் — ₹1,850',
        notes: 'TNEB monthly electricity bill',
        canonicalEnglish: 'Electricity EB bill due 1850 rupees TNEB',
        keywords: ['eb', 'electricity', 'tneb', 'bill'],
        attributes: { billName: 'EB Bill', provider: 'TNEB' },
      }),
      createdByMemberId: SEED_IDS.appa,
      updatedByMemberId: SEED_IDS.appa,
    },
    {
      id: SEED_IDS.entryBillToday,
      householdId: SEED_IDS.household,
      type: 'bill_due' as const,
      category: entryTypeToCategory('bill_due'),
      status: defaultStatusForEntryType('bill_due'),
      title: 'Airtel Fiber Broadband Bill',
      contactName: null,
      contactKey: null,
      amountMinor: 99900,
      currency: 'INR',
      outstandingMinor: null,
      eventDate: null,
      dueDate: todayIso,
      attributes: { billName: 'Broadband Bill', provider: 'Airtel' },
      notes: 'Monthly internet bill due today',
      language: 'en-IN',
      searchText: buildSearchText({
        title: 'Airtel Fiber Broadband Bill',
        notes: 'Monthly internet bill due today',
        canonicalEnglish: 'Airtel fiber broadband bill due today 999 rupees',
        keywords: ['airtel', 'broadband', 'internet', 'bill'],
        attributes: { billName: 'Broadband Bill', provider: 'Airtel' },
      }),
      createdByMemberId: SEED_IDS.ravi,
      updatedByMemberId: SEED_IDS.ravi,
    },
    {
      id: SEED_IDS.entryGasBooked,
      householdId: SEED_IDS.household,
      type: 'gas_booked' as const,
      category: entryTypeToCategory('gas_booked'),
      status: defaultStatusForEntryType('gas_booked'),
      title: 'Indane LPG gas cylinder book kiya',
      contactName: null,
      contactKey: null,
      amountMinor: 90300,
      currency: 'INR',
      outstandingMinor: null,
      eventDate: shiftIsoDate(todayIso, -22),
      dueDate: null,
      attributes: { provider: 'Indane' },
      notes: 'Domestic 14.2 kg cylinder booking',
      language: 'hi-IN',
      searchText: buildSearchText({
        title: 'Indane LPG gas cylinder book kiya',
        notes: 'Domestic 14.2 kg cylinder booking',
        canonicalEnglish: 'Indane LPG gas cylinder booked 903 rupees',
        keywords: ['indane', 'gas', 'lpg', 'cylinder'],
        attributes: { provider: 'Indane' },
      }),
      createdByMemberId: SEED_IDS.amma,
      updatedByMemberId: SEED_IDS.amma,
    },
    {
      id: SEED_IDS.entryHealthNote,
      householdId: SEED_IDS.household,
      type: 'health_note' as const,
      category: entryTypeToCategory('health_note'),
      status: defaultStatusForEntryType('health_note'),
      title: 'டாக்டர் மீரா — BP மாத்திரை காலை உணவுக்குப் பிறகு',
      contactName: 'Dr. Meera',
      contactKey: normalizeContactKey('Dr. Meera'),
      amountMinor: null,
      currency: 'INR',
      outstandingMinor: null,
      eventDate: shiftIsoDate(todayIso, -5),
      dueDate: null,
      attributes: {
        doctorName: 'Dr. Meera',
        instruction: 'BP tablet after breakfast daily',
      },
      notes: 'Morning BP prescription reminder',
      language: 'ta-IN',
      searchText: buildSearchText({
        title: 'டாக்டர் மீரா — BP மாத்திரை காலை உணவுக்குப் பிறகு',
        contactName: 'Dr. Meera',
        notes: 'Morning BP prescription reminder',
        canonicalEnglish: 'Dr Meera BP tablet after breakfast daily',
        keywords: ['meera', 'doctor', 'bp', 'tablet', 'health'],
        attributes: {
          doctorName: 'Dr. Meera',
          instruction: 'BP tablet after breakfast daily',
        },
      }),
      createdByMemberId: SEED_IDS.appa,
      updatedByMemberId: SEED_IDS.appa,
    },
    {
      id: SEED_IDS.entryDocument,
      householdId: SEED_IDS.household,
      type: 'document_location' as const,
      category: entryTypeToCategory('document_location'),
      status: defaultStatusForEntryType('document_location'),
      title: 'Property papers & LIC policy folder',
      contactName: null,
      contactKey: null,
      amountMinor: null,
      currency: 'INR',
      outstandingMinor: null,
      eventDate: shiftIsoDate(todayIso, -30),
      dueDate: null,
      attributes: {
        documentName: 'Property papers & LIC policy',
        location: 'Bedroom steel almirah, top right locker',
      },
      notes: 'Original house registry and LIC receipts',
      language: 'en-IN',
      searchText: buildSearchText({
        title: 'Property papers & LIC policy folder',
        notes: 'Original house registry and LIC receipts',
        canonicalEnglish:
          'Property papers and LIC policy kept in bedroom steel almirah top right locker',
        keywords: ['property', 'lic', 'policy', 'almirah', 'locker', 'document'],
        attributes: {
          documentName: 'Property papers & LIC policy',
          location: 'Bedroom steel almirah, top right locker',
        },
      }),
      createdByMemberId: SEED_IDS.amma,
      updatedByMemberId: SEED_IDS.amma,
    },
  ];

  await db.insert(entries).values(seedEntries).onConflictDoNothing();
}

async function runSeed(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required to run seed');
  }
  const dbHandle = createDb(databaseUrl);
  try {
    await seedDatabase(dbHandle.db);
    console.log('Seed completed cleanly (Sharma Family / GHAR26).');
  } finally {
    await dbHandle.close();
  }
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isDirectExecution) {
  runSeed().catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  });
}
