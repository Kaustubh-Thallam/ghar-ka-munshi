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

interface BriefingLocalePhrases {
  greeting: string;
  rupeesWord: string;
  overdueSince: (date: string) => string;
  dueToday: string;
  dueTomorrow: string;
  gasAgo: (days: number) => string;
  owesPhrase: (contact: string, amountText: string) => string;
  owePhrase: (contact: string, amountText: string) => string;
  upToDate: string;
  nothingUrgent: (parts: string[]) => string;
  billWord: (count: number) => string;
  pendingReceive: (amt: string) => string;
}

const BRIEFING_PHRASES: Record<string, BriefingLocalePhrases> = {
  'en-IN': {
    greeting: 'Good morning!',
    rupeesWord: 'rupees',
    overdueSince: (d) => `overdue since ${d}`,
    dueToday: 'due today',
    dueTomorrow: 'due tomorrow',
    gasAgo: (days) => `Gas was last recorded ${days} days ago`,
    owesPhrase: (c, a) => `${c} owes ${a}`.trim(),
    owePhrase: (c, a) => `owe ${c} ${a}`.trim(),
    upToDate: 'Good morning! Everything in your household ledger is up to date today.',
    nothingUrgent: (parts) =>
      `Good morning! Nothing urgent today; you have ${parts.join(' and ')}.`,
    billWord: (count) => `${count} upcoming ${count === 1 ? 'bill' : 'bills'}`,
    pendingReceive: (amt) => `${amt} rupees pending to receive`,
  },
  'hi-IN': {
    greeting: 'सुप्रभात!',
    rupeesWord: 'रुपये',
    overdueSince: (d) => `${d} से बकाया`,
    dueToday: 'आज देय',
    dueTomorrow: 'कल देय',
    gasAgo: (days) => `गैस ${days} दिन पहले दर्ज हुई थी`,
    owesPhrase: (c, a) => `${c} पर ${a} बाकी`.trim(),
    owePhrase: (c, a) => `${c} को ${a} देना बाकी`.trim(),
    upToDate: 'सुप्रभात! आज आपके घर के बहीखाते में सब कुछ अद्यतन है।',
    nothingUrgent: (parts) =>
      `सुप्रभात! आज कोई जरूरी काम नहीं है; ${parts.join(' और ')}.`,
    billWord: (count) => `${count} आगामी बिल`,
    pendingReceive: (amt) => `${amt} रुपये मिलने बाकी`,
  },
  'te-IN': {
    greeting: 'శుభోదయం!',
    rupeesWord: 'రూపాయలు',
    overdueSince: (d) => `${d} నుండి బకాయి`,
    dueToday: 'ఈరోజు చెల్లించాలి',
    dueTomorrow: 'రేపు చెల్లించాలి',
    gasAgo: (days) => `గ్యాస్ ${days} రోజుల క్రితం నమోదైంది`,
    owesPhrase: (c, a) => `${c} నుండి ${a} రావాలి`.trim(),
    owePhrase: (c, a) => `${c} కు ${a} ఇవ్వాలి`.trim(),
    upToDate: 'శుభోదయం! ఈరోజు మీ కుటుంబ ఖాతాలో అన్నీ సరిగ్గా ఉన్నాయి.',
    nothingUrgent: (parts) =>
      `శుభోదయం! ఈరోజు అత్యవసరమైనవి లేవు; ${parts.join(' మరియు ')}.`,
    billWord: (count) => `${count} రాబోయే బిల్లులు`,
    pendingReceive: (amt) => `${amt} రూపాయలు రావాల్సి ఉన్నాయి`,
  },
  'ta-IN': {
    greeting: 'காலை வணக்கம்!',
    rupeesWord: 'ரூபாய்',
    overdueSince: (d) => `${d} முதல் நிலுவை`,
    dueToday: 'இன்று செலுத்த வேண்டும்',
    dueTomorrow: 'நாளை செலுத்த வேண்டும்',
    gasAgo: (days) => `கேஸ் ${days} நாட்கள் முன் பதிவானது`,
    owesPhrase: (c, a) => `${c} ${a} தர வேண்டும்`.trim(),
    owePhrase: (c, a) => `${c} க்கு ${a} தர வேண்டும்`.trim(),
    upToDate: 'காலை வணக்கம்! இன்று உங்கள் வீட்டுக் கணக்குகள் அனைத்தும் சரியாக உள்ளன.',
    nothingUrgent: (parts) =>
      `காலை வணக்கம்! இன்று அவசரமில்லை; ${parts.join(' மற்றும் ')}.`,
    billWord: (count) => `${count} வரவிருக்கும் பில்கள்`,
    pendingReceive: (amt) => `${amt} ரூபாய் வரவேண்டியுள்ளது`,
  },
  'kn-IN': {
    greeting: 'ಶುಭೋದಯ!',
    rupeesWord: 'ರೂಪಾಯಿ',
    overdueSince: (d) => `${d} ರಿಂದ ಬಾಕಿ`,
    dueToday: 'ಇಂದು ಪಾವತಿಸಬೇಕು',
    dueTomorrow: 'ನಾಳೆ ಪಾವತಿಸಬೇಕು',
    gasAgo: (days) => `ಗ್ಯಾಸ್ ${days} ದಿನಗಳ ಹಿಂದೆ ದಾಖಲಾಗಿದೆ`,
    owesPhrase: (c, a) => `${c} ಅವರಿಂದ ${a} ಬರಬೇಕು`.trim(),
    owePhrase: (c, a) => `${c} ಅವರಿಗೆ ${a} ಕೊಡಬೇಕು`.trim(),
    upToDate: 'ಶುಭೋದಯ! ಇಂದು ನಿಮ್ಮ ಮನೆಯ ಲೆಕ್ಕಪತ್ರದಲ್ಲಿ ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆ.',
    nothingUrgent: (parts) =>
      `ಶುಭೋದಯ! ಇಂದು ತುರ್ತು ಇಲ್ಲ; ${parts.join(' ಮತ್ತು ')}.`,
    billWord: (count) => `${count} ಬರಲಿರುವ ಬಿಲ್‌ಗಳು`,
    pendingReceive: (amt) => `${amt} ರೂಪಾಯಿ ಬರಬೇಕಿದೆ`,
  },
  'ml-IN': {
    greeting: 'സുപ്രഭാതം!',
    rupeesWord: 'രൂപ',
    overdueSince: (d) => `${d} മുതൽ കുടിശ്ശിക`,
    dueToday: 'ഇന്ന് അടയ്ക്കണം',
    dueTomorrow: 'നാളെ അടയ്ക്കണം',
    gasAgo: (days) => `ഗ്യാസ് ${days} ദിവസം മുമ്പ് രേഖപ്പെടുത്തി`,
    owesPhrase: (c, a) => `${c} ${a} നൽകാനുണ്ട്`.trim(),
    owePhrase: (c, a) => `${c} ന് ${a} നൽകാനുണ്ട്`.trim(),
    upToDate: 'സുപ്രഭാതം! ഇന്ന് നിങ്ങളുടെ വീട്ടിലെ കണക്കുകൾ എല്ലാം കൃത്യമാണ്.',
    nothingUrgent: (parts) =>
      `സുപ്രഭാതം! ഇന്ന് അടിയന്തരമായി ഒന്നുമില്ല; ${parts.join(' കൂടാതെ ')}.`,
    billWord: (count) => `${count} വരാനിരിക്കുന്ന ബില്ലുകൾ`,
    pendingReceive: (amt) => `${amt} രൂപ ലഭിക്കാനുണ്ട്`,
  },
  'mr-IN': {
    greeting: 'सुप्रभात!',
    rupeesWord: 'रुपये',
    overdueSince: (d) => `${d} पासून थकीत`,
    dueToday: 'आज देय',
    dueTomorrow: 'उद्या देय',
    gasAgo: (days) => `गॅस ${days} दिवसांपूर्वी नोंदवला`,
    owesPhrase: (c, a) => `${c} कडून ${a} येणे बाकी`.trim(),
    owePhrase: (c, a) => `${c} यांना ${a} देणे बाकी`.trim(),
    upToDate: 'सुप्रभात! आज तुमच्या कुटुंबाच्या खातेवहीत सर्व काही अद्ययावत आहे.',
    nothingUrgent: (parts) =>
      `सुप्रभात! आज तातडीचे काही नाही; ${parts.join(' आणि ')}.`,
    billWord: (count) => `${count} आगामी बिले`,
    pendingReceive: (amt) => `${amt} रुपये येणे बाकी`,
  },
  'gu-IN': {
    greeting: 'સુપ્રભાત!',
    rupeesWord: 'રૂપિયા',
    overdueSince: (d) => `${d} થી બાકી`,
    dueToday: 'આજે ભરવાનું છે',
    dueTomorrow: 'આવતીકાલે ભરવાનું છે',
    gasAgo: (days) => `ગેસ ${days} દિવસ પહેલાં નોંધાયો હતો`,
    owesPhrase: (c, a) => `${c} પાસેથી ${a} લેવાના બાકી`.trim(),
    owePhrase: (c, a) => `${c} ને ${a} આપવાના બાકી`.trim(),
    upToDate: 'સુપ્રભાત! આજે તમારા પરિવારની ખાતાવહીમાં બધું અપડેટ છે.',
    nothingUrgent: (parts) =>
      `સુપ્રભાત! આજે કોઈ તાત્કાલિક કામ નથી; ${parts.join(' અને ')}.`,
    billWord: (count) => `${count} આગામી બિલ`,
    pendingReceive: (amt) => `${amt} રૂપિયા લેવાના બાકી`,
  },
  'pa-IN': {
    greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ!',
    rupeesWord: 'ਰੁਪਏ',
    overdueSince: (d) => `${d} ਤੋਂ ਬਕਾਇਆ`,
    dueToday: 'ਅੱਜ ਦੇਣਾ ਹੈ',
    dueTomorrow: 'ਕੱਲ੍ਹ ਦੇਣਾ ਹੈ',
    gasAgo: (days) => `ਗੈਸ ${days} ਦਿਨ ਪਹਿਲਾਂ ਦਰਜ ਹੋਇਆ ਸੀ`,
    owesPhrase: (c, a) => `${c} ਤੋਂ ${a} ਲੈਣੇ ਬਾਕੀ`.trim(),
    owePhrase: (c, a) => `${c} ਨੂੰ ${a} ਦੇਣੇ ਬਾਕੀ`.trim(),
    upToDate: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਅੱਜ ਤੁਹਾਡੇ ਘਰ ਦੀ ਵਹੀਖਾਤਾ ਵਿੱਚ ਸਭ ਠੀਕ ਹੈ।',
    nothingUrgent: (parts) =>
      `ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਅੱਜ ਕੋਈ ਜ਼ਰੂਰੀ ਕੰਮ ਨਹੀਂ; ${parts.join(' ਅਤੇ ')}.`,
    billWord: (count) => `${count} ਆਉਣ ਵਾਲੇ ਬਿੱਲ`,
    pendingReceive: (amt) => `${amt} ਰੁਪਏ ਆਉਣੇ ਬਾਕੀ`,
  },
  'bn-IN': {
    greeting: 'সুপ্রভাত!',
    rupeesWord: 'টাকা',
    overdueSince: (d) => `${d} থেকে বকেয়া`,
    dueToday: 'আজ পরিশোধের দিন',
    dueTomorrow: 'আগামীকাল পরিশোধের দিন',
    gasAgo: (days) => `গ্যাস ${days} দিন আগে নথিভুক্ত হয়েছিল`,
    owesPhrase: (c, a) => `${c}-এর কাছে ${a} পাওনা`.trim(),
    owePhrase: (c, a) => `${c}-কে ${a} দিতে হবে`.trim(),
    upToDate: 'সুপ্রভাত! আজ আপনার পরিবারের খাতায় সব কিছু হালনাগাদ আছে।',
    nothingUrgent: (parts) =>
      `সুপ্রভাত! আজ জরুরি কিছু নেই; ${parts.join(' এবং ')}.`,
    billWord: (count) => `${count}টি আসন্ন বিল`,
    pendingReceive: (amt) => `${amt} টাকা পাওয়ার বাকি`,
  },
  'or-IN': {
    greeting: 'ସୁପ୍ରଭାତ!',
    rupeesWord: 'ଟଙ୍କା',
    overdueSince: (d) => `${d} ରୁ ବକେୟା`,
    dueToday: 'ଆଜି ଦେବାକୁ ଅଛି',
    dueTomorrow: 'ଆସନ୍ତାକାଲି ଦେବାକୁ ଅଛି',
    gasAgo: (days) => `ଗ୍ୟାସ୍ ${days} ଦିନ ପୂର୍ବେ ଲେଖାଯାଇଥିଲା`,
    owesPhrase: (c, a) => `${c} ଙ୍କ ଠାରୁ ${a} ପାଇବାକୁ ଅଛି`.trim(),
    owePhrase: (c, a) => `${c} ଙ୍କୁ ${a} ଦେବାକୁ ଅଛି`.trim(),
    upToDate: 'ସୁପ୍ରଭାତ! ଆଜି ଆପଣଙ୍କ ପରିବାର ଖାତାରେ ସବୁ ଠିକ୍ ଅଛି।',
    nothingUrgent: (parts) =>
      `ସୁପ୍ରଭାତ! ଆଜି ଜରୁରୀ କିଛି ନାହିଁ; ${parts.join(' ଏବଂ ')}.`,
    billWord: (count) => `${count} ଆଗାମୀ ବିଲ୍`,
    pendingReceive: (amt) => `${amt} ଟଙ୍କା ପାଇବାକୁ ବାକି`,
  },
};

function getBriefingPhrases(language?: string): BriefingLocalePhrases {
  if (language && language in BRIEFING_PHRASES) {
    return BRIEFING_PHRASES[language]!;
  }
  return BRIEFING_PHRASES['en-IN']!;
}

function formatBillBrief(
  entry: BriefingCandidateEntry,
  label: string,
  rupeesWord: string,
): string {
  const hasAmountInTitle = /₹\s*[\d,]+/.test(entry.title);
  const amt =
    !hasAmountInTitle && typeof entry.amountMinor === 'number' && entry.amountMinor > 0
      ? ` ${formatPlainRupees(entry.amountMinor)} ${rupeesWord}`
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
  language?: string;
}): { briefingDate: string; items: BriefingItemDTO[]; text: string } {
  const phrases = getBriefingPhrases(params.language);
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
      text: formatBillBrief(bill, phrases.overdueSince(bill.dueDate!), phrases.rupeesWord),
    });
  }

  // 2. Bills due today
  const dueTodayBills = openBills.filter((b) => b.dueDate === todayIso);
  for (const bill of dueTodayBills) {
    if (selected.length >= MAX_BRIEFING_ITEMS) break;
    selected.push({
      kind: 'bill_due_today',
      entryId: bill.id,
      text: formatBillBrief(bill, phrases.dueToday, phrases.rupeesWord),
    });
  }

  // 3. Bills due tomorrow
  const dueTomorrowBills = openBills.filter((b) => b.dueDate === tomorrowIso);
  for (const bill of dueTomorrowBills) {
    if (selected.length >= MAX_BRIEFING_ITEMS) break;
    selected.push({
      kind: 'bill_due_tomorrow',
      entryId: bill.id,
      text: formatBillBrief(bill, phrases.dueTomorrow, phrases.rupeesWord),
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
          text: phrases.gasAgo(daysAgo),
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
      const rupeesText = minor > 0 ? `${formatPlainRupees(minor)} ${phrases.rupeesWord}` : '';
      const contact = loan.contactName?.trim() || loan.title;
      const phrase =
        loan.type === 'money_lent'
          ? phrases.owesPhrase(contact, rupeesText)
          : phrases.owePhrase(contact, rupeesText);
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
        parts.push(phrases.billWord(upcomingBills));
      }
      if (totalReceivableMinor > 0) {
        parts.push(phrases.pendingReceive(formatPlainRupees(totalReceivableMinor)));
      }
      return {
        briefingDate: todayIso,
        items: [],
        text: capWords(phrases.nothingUrgent(parts), MAX_BRIEFING_WORDS),
      };
    }

    return {
      briefingDate: todayIso,
      items: [],
      text: phrases.upToDate,
    };
  }

  const rawText = `${phrases.greeting} ${selected.map((item) => item.text).join('; ')}.`;
  return {
    briefingDate: todayIso,
    items: selected,
    text: capWords(rawText, MAX_BRIEFING_WORDS),
  };
}

export type HouseholdAlertKind =
  | 'overdue_bill'
  | 'due_today'
  | 'upcoming_due'
  | 'gas_refill'
  | 'pending_money';

export interface HouseholdAlertDTO {
  id: string;
  kind: HouseholdAlertKind;
  severity: 'high' | 'medium' | 'low';
  entryId: string;
  entryType: EntryType;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  dueDate: string | null;
  daysDelta: number;
}

const UPCOMING_DUE_WINDOW_DAYS = 7;

export function selectHouseholdAlerts(params: {
  entries: readonly BriefingCandidateEntry[];
  now: Date;
  timeZone: string;
  gasCycleDays: number;
}): HouseholdAlertDTO[] {
  const todayIso = getLocalTodayIso(params.now, params.timeZone);
  const windowEndIso = shiftIsoDate(todayIso, UPCOMING_DUE_WINDOW_DAYS);
  const alerts: HouseholdAlertDTO[] = [];

  const openBills = params.entries
    .filter(
      (e) =>
        e.type === 'bill_due' &&
        e.status !== 'paid' &&
        e.status !== 'settled' &&
        e.status !== 'info' &&
        e.dueDate !== null,
    )
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));

  for (const bill of openBills) {
    const dueIso = bill.dueDate!;
    if (dueIso < todayIso) {
      alerts.push({
        id: `alert-${bill.id}`,
        kind: 'overdue_bill',
        severity: 'high',
        entryId: bill.id,
        entryType: bill.type,
        title: bill.title,
        contactName: bill.contactName,
        amountMinor: bill.outstandingMinor ?? bill.amountMinor,
        dueDate: dueIso,
        daysDelta: daysBetween(dueIso, todayIso),
      });
    } else if (dueIso === todayIso) {
      alerts.push({
        id: `alert-${bill.id}`,
        kind: 'due_today',
        severity: 'high',
        entryId: bill.id,
        entryType: bill.type,
        title: bill.title,
        contactName: bill.contactName,
        amountMinor: bill.outstandingMinor ?? bill.amountMinor,
        dueDate: dueIso,
        daysDelta: 0,
      });
    } else if (dueIso <= windowEndIso) {
      alerts.push({
        id: `alert-${bill.id}`,
        kind: 'upcoming_due',
        severity: 'medium',
        entryId: bill.id,
        entryType: bill.type,
        title: bill.title,
        contactName: bill.contactName,
        amountMinor: bill.outstandingMinor ?? bill.amountMinor,
        dueDate: dueIso,
        daysDelta: daysBetween(todayIso, dueIso),
      });
    }
  }

  // Prior gas refill reminder (starts 3 days before gasCycleDays)
  const gasEntries = params.entries
    .filter((e) => e.type === 'gas_booked' || e.type === 'gas_delivered')
    .map((e) => ({
      entry: e,
      dateIso: e.eventDate ?? getLocalTodayIso(e.createdAt, params.timeZone),
    }))
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  const latestGas = gasEntries[0];
  if (latestGas) {
    const daysSinceGas = daysBetween(latestGas.dateIso, todayIso);
    if (daysSinceGas >= Math.max(1, params.gasCycleDays - 3)) {
      alerts.push({
        id: `alert-${latestGas.entry.id}`,
        kind: 'gas_refill',
        severity: daysSinceGas >= params.gasCycleDays ? 'high' : 'medium',
        entryId: latestGas.entry.id,
        entryType: latestGas.entry.type,
        title: latestGas.entry.title,
        contactName: latestGas.entry.contactName,
        amountMinor: latestGas.entry.amountMinor,
        dueDate: null,
        daysDelta: daysSinceGas,
      });
    }
  }

  // Open pending money >= 7 days
  const pendingMoney = params.entries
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
    });

  for (const loan of pendingMoney) {
    const dateIso = loan.eventDate ?? getLocalTodayIso(loan.createdAt, params.timeZone);
    alerts.push({
      id: `alert-${loan.id}`,
      kind: 'pending_money',
      severity: loan.type === 'money_borrowed' ? 'medium' : 'low',
      entryId: loan.id,
      entryType: loan.type,
      title: loan.title,
      contactName: loan.contactName,
      amountMinor: loan.outstandingMinor ?? loan.amountMinor,
      dueDate: loan.dueDate,
      daysDelta: daysBetween(dateIso, todayIso),
    });
  }

  return alerts;
}
