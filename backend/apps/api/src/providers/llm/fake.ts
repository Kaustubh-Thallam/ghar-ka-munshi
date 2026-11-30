import type {
  AskComposerOutput,
  LlmItem,
  LlmTurnOutput,
  QueryPlan,
} from '@gkm/shared';
import { getLocalizedFaqAnswer } from '../../modules/ask/faq.js';
import { classifyAskSecurityAndScope, getSecurityRefusalText } from '../../modules/ask/guard.js';
import type {
  ComposeAskInput,
  ExtractTurnInput,
  LlmProvider,
  PlanAskInput,
} from './index.js';

function emptyLlmItem(overrides: Partial<LlmItem> & Pick<LlmItem, 'type' | 'title' | 'canonicalEnglish'>): LlmItem {
  return {
    contactName: null,
    amountRupees: null,
    direction: null,
    dateExpression: null,
    resolvedDate: null,
    dateRole: null,
    billName: null,
    provider: null,
    doctorName: null,
    instruction: null,
    documentName: null,
    location: null,
    serviceName: null,
    notes: null,
    keywords: [],
    ...overrides,
  };
}

function parseRupeeNumbers(text: string): number[] {
  const matches = text.replace(/(?<=\d),(?=\d)/g, '').match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n) && n > 0);
}

function detectFakeLanguage(text: string, hint: string): string {
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or-IN';
  if (/[\u0600-\u06FF]/.test(text)) return 'ur-IN';
  if (/\b(aaj|kal|ko|diya|diye|kiya|rupaye|wapas|tarikh|udhaar|paisa|paise|haan|nahi)\b/i.test(text)) {
    return 'hi-IN';
  }
  if (/\b(innikku|pannen|koduthen|rupai|aamaa|vendaam|naalaikku)\b/i.test(text)) {
    return 'ta-IN';
  }
  if (hint && hint !== 'auto') {
    return hint;
  }
  return 'en-IN';
}

export function createFakeLlmProvider(): LlmProvider {
  return {
    async extractTurn(input: ExtractTurnInput): Promise<LlmTurnOutput> {
      const text = input.text.trim();
      const lower = text.toLowerCase();
      const detectedLanguage = detectFakeLanguage(text, input.languageHint);

      if (lower.includes('gibberish') || lower === '???') {
        return {
          intent: 'unknown',
          detectedLanguage,
          items: [],
          readBackInUserLanguage: null,
          targetPositions: null,
          patchAmountRupees: null,
          patchContactName: null,
          removePositions: null,
          question: null,
        };
      }

      if (
        lower.includes('delete the last') ||
        lower.includes('undo last') ||
        lower === 'undo' ||
        lower.includes('pichla delete')
      ) {
        return {
          intent: 'undo_last',
          detectedLanguage,
          items: [],
          readBackInUserLanguage: null,
          targetPositions: null,
          patchAmountRupees: null,
          patchContactName: null,
          removePositions: null,
          question: null,
        };
      }

      if (lower.includes('morning briefing') || lower.includes('aaj ka briefing')) {
        return {
          intent: 'briefing',
          detectedLanguage,
          items: [],
          readBackInUserLanguage: null,
          targetPositions: null,
          patchAmountRupees: null,
          patchContactName: null,
          removePositions: null,
          question: null,
        };
      }

      if (input.activeCapture) {
        const removeMatch = lower.match(/(?:remove|delete)\s+(?:item\s+)?(\d+)/);
        if (removeMatch?.[1]) {
          return {
            intent: 'correct',
            detectedLanguage,
            items: [],
            readBackInUserLanguage: null,
            targetPositions: null,
            patchAmountRupees: null,
            patchContactName: null,
            removePositions: [Number(removeMatch[1])],
            question: null,
          };
        }

        const nums = parseRupeeNumbers(text);
        if (
          nums.length > 0 &&
          (lower.startsWith('no') ||
            lower.startsWith('nahi') ||
            lower.includes('change') ||
            lower.includes('make it'))
        ) {
          const itemNumMatch = lower.match(/(?:item\s+)(\d+)/);
          const targetPositions = itemNumMatch?.[1] ? [Number(itemNumMatch[1])] : null;
          return {
            intent: 'correct',
            detectedLanguage,
            items: [],
            readBackInUserLanguage: null,
            targetPositions,
            patchAmountRupees: nums[nums.length - 1] ?? null,
            patchContactName: null,
            removePositions: null,
            question: null,
          };
        }
      }

      const securityScope = classifyAskSecurityAndScope({ question: text });
      const looksLikeQuestion =
        input.mode === 'ask' ||
        (input.mode === 'auto' &&
          (text.endsWith('?') ||
            /^(who|when|what|where|how|can|could|does|do|is|are|why|which|tell|help|explain|show|kis|kab|kya|kitna|kaun|kaise|kahan|kyu|ela|eppadi|yenu|kemon)\b/i.test(
              lower,
            ) ||
            securityScope !== 'ledger'));

      if (looksLikeQuestion) {
        return {
          intent: 'ask',
          detectedLanguage,
          items: [],
          readBackInUserLanguage: null,
          targetPositions: null,
          patchAmountRupees: null,
          patchContactName: null,
          removePositions: null,
          question: text,
        };
      }

      const items: LlmItem[] = [];

      if (/\b(gas|cylinder|lpg)\b/i.test(lower)) {
        const isDelivered = /\b(deliver|aaya|received)\b/i.test(lower);
        items.push(
          emptyLlmItem({
            type: isDelivered ? 'gas_delivered' : 'gas_booked',
            title: isDelivered ? 'Gas cylinder delivered' : 'Gas cylinder booked',
            dateExpression: /\b(innikku|aaj|today)\b/i.test(lower) ? 'today' : null,
            resolvedDate: input.todayIso,
            dateRole: 'event',
            canonicalEnglish: isDelivered
              ? 'Cooking gas cylinder delivered'
              : 'Cooking gas cylinder booked',
            keywords: ['gas', 'cylinder', 'lpg'],
          }),
        );
      }

      if (/\b(returned|wapas|repaid|repay|paid back)\b/i.test(lower)) {
        const nums = parseRupeeNumbers(text);
        const contactMatch = text.match(/^([A-Z][a-z]+)\b/) ?? text.match(/\b([A-Z][a-z]+)\s+(?:returned|wapas|repaid|ne)\b/);
        const contactName = contactMatch?.[1] ?? (lower.includes('suresh') ? 'Suresh' : lower.includes('ravi') ? 'Ravi' : 'Ravi');
        const amountRupees = nums[0] ?? 500;
        items.push(
          emptyLlmItem({
            type: 'money_repayment',
            title: `${contactName} returned money`,
            contactName,
            amountRupees,
            direction: 'we_received',
            dateExpression: 'today',
            resolvedDate: input.todayIso,
            dateRole: 'event',
            canonicalEnglish: `${contactName} repaid ${amountRupees} rupees`,
            keywords: [contactName.toLowerCase(), 'repayment', 'returned'],
          }),
        );
      } else if (/\b(have to pay|need to pay|must pay|owe)\b/i.test(lower) && !/\b(bill|eb|electricity|water)\b/i.test(lower)) {
        const nums = parseRupeeNumbers(text);
        const amountRupees = nums[0] ?? 500;
        const contactMatch =
          text.match(/\b(?:pay|owe)\s+([A-Z][a-z]+)\b/) ??
          text.match(/\b([A-Z][a-z]+)\b/);
        const contactName = contactMatch?.[1] ?? 'Ramesh';
        items.push(
          emptyLlmItem({
            type: 'money_borrowed',
            title: `Owe ${contactName}`,
            contactName,
            amountRupees,
            direction: 'we_received',
            dateExpression: 'today',
            resolvedDate: input.todayIso,
            dateRole: 'event',
            canonicalEnglish: `Have to pay ${contactName} ${amountRupees} rupees`,
            keywords: [contactName.toLowerCase(), 'owe', 'pay'],
          }),
        );
      } else if (
        /\bpaid\b/i.test(lower) &&
        !/\b(bill|eb|electricity|water)\b/i.test(lower) &&
        input.openObligations?.some(
          (o) =>
            o.type === 'money_borrowed' &&
            o.contactName &&
            lower.includes(o.contactName.toLowerCase()),
        )
      ) {
        const matchedObligation = input.openObligations.find(
          (o) =>
            o.type === 'money_borrowed' &&
            o.contactName &&
            lower.includes(o.contactName.toLowerCase()),
        )!;
        const nums = parseRupeeNumbers(text);
        const amountRupees = nums[0] ?? matchedObligation.outstandingRupees ?? 500;
        const contactName = matchedObligation.contactName!;
        items.push(
          emptyLlmItem({
            type: 'money_repayment',
            title: `Paid ${contactName}`,
            contactName,
            amountRupees,
            direction: 'we_gave',
            dateExpression: 'today',
            resolvedDate: input.todayIso,
            dateRole: 'event',
            canonicalEnglish: `Paid ${amountRupees} rupees to ${contactName}`,
            keywords: [contactName.toLowerCase(), 'paid', 'repayment'],
          }),
        );
      } else if (/\b(lent|diye|diya|udhaar|koduthen|borrowed)\b/i.test(lower)) {
        const isBorrowed = /\bborrowed\b/i.test(lower);
        const nums = parseRupeeNumbers(text);
        const amountRupees =
          nums.find((n) => n !== 15) ?? nums[0] ?? (lower.includes('1200') ? 1200 : 500);
        let contactName = 'Ravi';
        if (lower.includes('suresh')) contactName = 'Suresh';
        else if (lower.includes('vikram')) contactName = 'Vikram';
        else if (lower.includes('ramesh')) contactName = 'Ramesh';

        items.push(
          emptyLlmItem({
            type: isBorrowed ? 'money_borrowed' : 'money_lent',
            title: isBorrowed ? `Borrowed from ${contactName}` : `Lent to ${contactName}`,
            contactName,
            amountRupees,
            direction: isBorrowed ? 'we_received' : 'we_gave',
            dateExpression: 'today',
            resolvedDate: input.todayIso,
            dateRole: 'event',
            canonicalEnglish: `${isBorrowed ? 'Borrowed' : 'Lent'} ${amountRupees} rupees ${contactName}`,
            keywords: [contactName.toLowerCase(), 'money', isBorrowed ? 'borrowed' : 'lent'],
          }),
        );
      }

      if (/\b(bill|eb|bijli|electricity|water)\b/i.test(lower)) {
        const isPaid = /\b(paid|bhara)\b/i.test(lower);
        const dateExprMatch = text.match(/\b(\d{1,2}\s+tarikh)\b/i);
        const isWater = lower.includes('water');
        items.push(
          emptyLlmItem({
            type: isPaid ? 'bill_paid' : 'bill_due',
            title: isWater ? 'Water bill' : 'EB bill',
            billName: isWater ? 'Water Bill' : 'EB Bill',
            dateExpression: dateExprMatch?.[1] ?? 'today',
            resolvedDate: input.todayIso,
            dateRole: isPaid ? 'event' : 'due',
            canonicalEnglish: isWater ? 'Water bill due' : 'Electricity EB bill due',
            keywords: [isWater ? 'water' : 'eb', 'electricity', 'bill'],
          }),
        );
      }

      if (items.length === 0) {
        if (/\b(doctor|tablet|medicine|pill)\b/i.test(lower)) {
          items.push(
            emptyLlmItem({
              type: 'health_note',
              title: 'Doctor instruction',
              instruction: text,
              notes: text,
              dateExpression: 'today',
              resolvedDate: input.todayIso,
              dateRole: 'event',
              canonicalEnglish: `Health note: ${text}`,
              keywords: ['doctor', 'medicine', 'health'],
            }),
          );
        } else if (/\b(almirah|locker|passport|insurance|document|paper)\b/i.test(lower)) {
          items.push(
            emptyLlmItem({
              type: 'document_location',
              title: 'Document location',
              documentName: text.slice(0, 60),
              location: text,
              notes: text,
              canonicalEnglish: `Document location: ${text}`,
              keywords: ['document', 'locker', 'papers'],
            }),
          );
        } else if (/\b(plumber|electrician|repair|service)\b/i.test(lower)) {
          const nums = parseRupeeNumbers(text);
          items.push(
            emptyLlmItem({
              type: 'service_visit',
              title: 'Home service visit',
              serviceName: 'Home repair',
              amountRupees: nums[0] ?? null,
              dateExpression: 'today',
              resolvedDate: input.todayIso,
              dateRole: 'event',
              canonicalEnglish: `Service visit: ${text}`,
              keywords: ['service', 'repair'],
            }),
          );
        } else {
          const nums = parseRupeeNumbers(text);
          items.push(
            emptyLlmItem({
              type: 'general_note',
              title: text.slice(0, 75),
              amountRupees: nums[0] ?? null,
              notes: text,
              dateExpression: 'today',
              resolvedDate: input.todayIso,
              dateRole: 'event',
              canonicalEnglish: text.slice(0, 190),
              keywords: ['note'],
            }),
          );
        }
      }

      let readBackInUserLanguage: string | null = items
        .map((item) =>
          item.amountRupees
            ? `${item.title} ${item.amountRupees} rupees`
            : item.title,
        )
        .join(', ');

      if (text.includes('__FAKE_MISSING_READBACK__')) {
        readBackInUserLanguage = 'Note saved without amounts';
      } else if (text.includes('__FAKE_UNGROUNDED_READBACK__')) {
        readBackInUserLanguage = `${readBackInUserLanguage} extra 99999 rupees`;
      } else if (text.includes('__FAKE_INDIC_READBACK__')) {
        readBackInUserLanguage = readBackInUserLanguage.replace(/\d/g, (d) =>
          String.fromCharCode(0x0966 + Number(d)),
        );
      }

      return {
        intent: 'capture',
        detectedLanguage,
        items,
        readBackInUserLanguage,
        targetPositions: null,
        patchAmountRupees: null,
        patchContactName: null,
        removePositions: null,
        question: null,
      };
    },

    async planAskQuery(input: PlanAskInput): Promise<QueryPlan> {
      const lower = input.question.toLowerCase();
      const scope = classifyAskSecurityAndScope({ question: input.question });

      if (scope === 'cross_tenant_blocked') {
        return {
          queryKind: 'other_household_blocked',
          types: null,
          categories: null,
          statuses: null,
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 1,
        };
      }
      if (scope === 'out_of_scope') {
        return {
          queryKind: 'out_of_scope',
          types: null,
          categories: null,
          statuses: null,
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 1,
        };
      }
      if (scope === 'app_faq') {
        return {
          queryKind: 'app_faq',
          types: null,
          categories: null,
          statuses: null,
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 1,
        };
      }

      if (
        lower.includes('owe us') ||
        lower.includes('owes us') ||
        lower.includes('kis se paise') ||
        lower.includes('udhaar')
      ) {
        return {
          queryKind: 'money_owed_to_us',
          types: ['money_lent'],
          categories: ['money'],
          statuses: ['pending', 'partial'],
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 10,
        };
      }
      if (lower.includes('we owe')) {
        return {
          queryKind: 'money_we_owe',
          types: ['money_borrowed'],
          categories: ['money'],
          statuses: ['pending', 'partial'],
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 10,
        };
      }
      if (lower.includes('gas') || lower.includes('cylinder')) {
        return {
          queryKind: 'gas_status',
          types: ['gas_booked', 'gas_delivered'],
          categories: ['supplies'],
          statuses: null,
          contactName: null,
          searchTerms: ['gas'],
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 5,
        };
      }
      if (lower.includes('bill') || lower.includes('due') || lower.includes('eb')) {
        return {
          queryKind: 'bills_due',
          types: ['bill_due'],
          categories: ['bills'],
          statuses: ['due'],
          contactName: null,
          searchTerms: null,
          dateFrom: null,
          dateTo: null,
          includeDeleted: false,
          limit: 10,
        };
      }

      const words = lower
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !['who', 'what', 'when', 'where', 'how', 'the', 'did', 'are'].includes(w))
        .slice(0, 4);

      return {
        queryKind: 'general_search',
        types: null,
        categories: null,
        statuses: null,
        contactName: null,
        searchTerms: words.length > 0 ? words : null,
        dateFrom: null,
        dateTo: null,
        includeDeleted: false,
        limit: 10,
      };
    },

    async composeAskAnswer(input: ComposeAskInput): Promise<AskComposerOutput> {
      if (input.scopeMode === 'out_of_scope_refusal') {
        return {
          answerText: getSecurityRefusalText('out_of_scope', input.language),
          citedEntryIds: [],
        };
      }
      if (input.faqContext || input.scopeMode === 'faq') {
        return {
          answerText: getLocalizedFaqAnswer(input.question, input.language),
          citedEntryIds: [],
        };
      }

      if (input.question.includes('__FAKE_UNGROUNDED_ASK__')) {
        return {
          answerText: 'Ravi owes 99999 rupees on 2099-01-01.',
          citedEntryIds: ['00000000-0000-4000-8000-000000000999'],
        };
      }

      const scope = classifyAskSecurityAndScope({ question: input.question });
      if (scope === 'cross_tenant_blocked' || scope === 'out_of_scope') {
        return {
          answerText: getSecurityRefusalText(scope, input.language),
          citedEntryIds: [],
        };
      }

      if (input.entries.length === 0) {
        const q = input.question.toLowerCase();
        if (q.includes('owe us') || q.includes('owes us') || q.includes('kis se paise')) {
          return {
            answerText: 'No one currently owes pending money in your household.',
            citedEntryIds: [],
          };
        }
        if (q.includes('we owe')) {
          return {
            answerText: 'Your household has no pending borrowed amounts to repay.',
            citedEntryIds: [],
          };
        }
        if (q.includes('bill') || q.includes('due')) {
          return {
            answerText: 'No pending bills are due right now.',
            citedEntryIds: [],
          };
        }
        return {
          answerText: 'No matching records found in your household.',
          citedEntryIds: [],
        };
      }

      const top = input.entries.slice(0, 3);
      const parts = top.map((entry) => {
        const minor = entry.outstandingMinor ?? entry.amountMinor;
        const amountPart =
          typeof minor === 'number' && minor > 0
            ? ` ${minor % 100 === 0 ? minor / 100 : (minor / 100).toFixed(2)} rupees`
            : '';
        const datePart = entry.dueDate
          ? ` due ${entry.dueDate}`
          : entry.eventDate
            ? ` on ${entry.eventDate}`
            : '';
        return `${entry.title}${amountPart}${datePart}`;
      });

      return {
        answerText: `Found ${parts.join('; ')}.`,
        citedEntryIds: top.map((e) => e.id),
      };
    },
  };
}
