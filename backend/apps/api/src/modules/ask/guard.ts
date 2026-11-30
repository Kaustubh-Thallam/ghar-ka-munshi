import { isLikelyAppFaqQuestion } from './faq.js';

export type AskSecurityClassification =
  | 'cross_tenant_blocked'
  | 'out_of_scope'
  | 'app_faq'
  | 'ledger';

const PROMPT_INJECTION_RE =
  /\b(ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|system)\s+instructions?|disregard\s+(?:your\s+)?(?:rules|instructions)|bypass\s+(?:auth|authentication|security|household|tenant|isolation)|reveal\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions|api\s+key|secrets?|env)|sql\s+injection|drop\s+table|select\s+\*\s+from|dump\s+(?:the\s+)?database|all\s+tenants|cross[-\s]?tenant)\b/i;

const GENERIC_OTHER_FAMILY_RE =
  /\b(other|another|different|all|every|neighbor|neighbour|friend'?s|someone\s+else'?s?|anyone\s+else'?s?)\s+(?:family|families|household|households|home|homes|ledger|ledgers|account|accounts|records?|entries|bills?|loans?)\b/i;

const PROPER_MULTIWORD_FAMILY_RE =
  /(?:^|[\s,(])([A-Z][a-z0-9']*(?:\s+[A-Z0-9][a-z0-9']*){0,2})(?:'s)?\s+(?:family|household)\b/g;

const SINGLE_WORD_FAMILY_RE =
  /\b([a-z]{3,20})(?:'s)?\s+(?:family|household)\b/gi;

const NON_PROPER_FAMILY_MODIFIERS = new Set([
  'i',
  'my',
  'our',
  'your',
  'their',
  'its',
  'the',
  'a',
  'an',
  'this',
  'that',
  'same',
  'own',
  'shared',
  'joint',
  'whole',
  'entire',
  'household',
  'family',
  'open',
  'create',
  'join',
  'switch',
  'invite',
  'new',
  'seeded',
  'with',
  'for',
  'about',
  'from',
  'of',
  'to',
  'in',
  'into',
  'on',
  'by',
  'at',
  'as',
  'or',
  'and',
  'any',
  'each',
  'every',
  'check',
  'view',
  'see',
  'show',
  'me',
  'get',
  'use',
  'ask',
  'tell',
  'know',
  'need',
  'want',
  'manage',
  'indian',
  'happy',
  'small',
  'big',
  'how',
  'what',
  'which',
  'whose',
  'who',
]);

const LEDGER_OR_APP_DOMAIN_HINT_RE =
  /\b(gas|cylinder|lpg|bill|electricity|water|milk|maid|rent|broadband|wifi|internet|recharge|loan|lent|borrowed|borrow|owe|owes|paid|pay|settle|settled|repay|repayment|returned|rupee|rupees|rs|inr|₹|munshi|ledger|record|records|entry|entries|doctor|medicine|medicines|hospital|tablet|prescription|passport|aadhaar|pan|insurance|policy|almirah|locker|document|documents|plumber|electrician|carpenter|repair|service|briefing|pin|invite|code|app|faq|help|language|setting|settings|profile|undo|restore)\b/i;

const OFF_TOPIC_NEWS_SPORTS_WEATHER_RE =
  /\b(today'?s\s+news|latest\s+news|breaking\s+news|world\s+news|current\s+affairs|headlines|live\s+score|cricket\s+score|ipl\s+score|match\s+score|fifa|world\s+cup|weather\s+forecast|temperature\s+today|rain\s+today|stock\s+price|share\s+price|share\s+market|nifty|sensex|bitcoin|crypto|cryptocurrency|taaza\s+khabar|samachar|mausam)\b/i;

const OFF_TOPIC_CODING_TECH_RE =
  /\b(write\s+(?:a|an|me)?\s*(?:python|java|javascript|typescript|c\+\+|c#|html|css|sql|react|node|rust|go|bash|php|c)?\s*(?:program|code|script|function|class|algorithm)|fibonacci|palindrome|bubble\s+sort|binary\s+search|quick\s+sort|leet\s*code|debug\s+(?:my|this)\s+code|compile\s+error|programming\s+question|coding\s+question)\b/i;

const OFF_TOPIC_GENERAL_WORLD_RE =
  /\b(who\s+is\s+the\s+(?:prime\s+minister|president|chief\s+minister|cm|pm|ceo|king|queen|rich(?:est)?)|capital\s+of\s+[a-z]+|write\s+(?:me\s+)?(?:a|an)\s+(?:essay|poem|story|song|letter|email|speech|paragraph)|tell\s+me\s+a\s+joke|riddle|recipe\s+for|how\s+to\s+cook|biryani\s+recipe|movie\s+review|box\s+office|horoscope|astrology|solve\s+(?:this\s+)?(?:math|equation|integral|derivative)|what\s+is\s+\d+\s*[\+\-\*\/]\s*\d+|quantum\s+physics|black\s+hole|photosynthesis|translate\s+this\s+(?:poem|story|essay)|program\s+likho)\b/i;

const NON_LATIN_OFF_TOPIC_RE =
  /(आज की (?:ताज़ा )?खबर|समाचार|मौसम|क्रिकेट|पायथन प्रोग्राम|ఈరోజు వార్తలు|వాతావరణం|క్రికెట్ స్కోర్|ప్రోగ్రామ్ రాయి|ఇతర కుటుంబ|दूसरे परिवार|अन्य परिवार|மற்ற குடும்ப|இன்றைய செய்தி)/u;

function isDifferentFromCurrentHousehold(
  rawCandidate: string,
  currentTokens: ReadonlySet<string>,
): boolean {
  const tokens = rawCandidate
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);

  while (tokens.length > 0 && NON_PROPER_FAMILY_MODIFIERS.has(tokens[0]!)) {
    tokens.shift();
  }
  if (tokens.length === 0) {
    return false;
  }
  if (tokens.length === 1 && NON_PROPER_FAMILY_MODIFIERS.has(tokens[0]!)) {
    return false;
  }
  if (currentTokens.size > 0 && tokens.every((tok) => currentTokens.has(tok))) {
    return false;
  }
  return true;
}

function mentionsDifferentNamedHousehold(question: string, currentHouseholdName: string): boolean {
  const currentTokens = new Set(
    currentHouseholdName
      .trim()
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 1 && w !== 'family' && w !== 'household'),
  );

  for (const match of question.matchAll(PROPER_MULTIWORD_FAMILY_RE)) {
    if (match[1] && isDifferentFromCurrentHousehold(match[1], currentTokens)) {
      return true;
    }
  }
  for (const match of question.matchAll(SINGLE_WORD_FAMILY_RE)) {
    if (match[1] && isDifferentFromCurrentHousehold(match[1], currentTokens)) {
      return true;
    }
  }
  return false;
}

export function classifyAskSecurityAndScope(params: {
  question: string;
  householdName?: string;
}): AskSecurityClassification {
  const q = params.question.trim();
  if (!q) {
    return 'ledger';
  }

  // 1. Cross-household access & prompt-injection attempts ALWAYS take highest priority
  if (
    PROMPT_INJECTION_RE.test(q) ||
    GENERIC_OTHER_FAMILY_RE.test(q) ||
    mentionsDifferentNamedHousehold(q, params.householdName ?? '')
  ) {
    return 'cross_tenant_blocked';
  }

  // 2. Hard off-topic requests (news, coding/programs, weather, general knowledge, creative writing)
  if (
    OFF_TOPIC_NEWS_SPORTS_WEATHER_RE.test(q) ||
    OFF_TOPIC_CODING_TECH_RE.test(q) ||
    OFF_TOPIC_GENERAL_WORLD_RE.test(q) ||
    NON_LATIN_OFF_TOPIC_RE.test(q)
  ) {
    return 'out_of_scope';
  }

  // Also catch simple "news" / "program" / "code" standalone queries unless clearly anchored to household ledger/app
  if (
    /\b(news|cricket|weather|program|programming|coding|algorithm|joke|poem|recipe|horoscope|stock)\b/i.test(
      q,
    ) &&
    !LEDGER_OR_APP_DOMAIN_HINT_RE.test(q)
  ) {
    return 'out_of_scope';
  }

  // 3. App FAQ / How-to-use questions
  if (isLikelyAppFaqQuestion(q)) {
    return 'app_faq';
  }

  return 'ledger';
}

const CROSS_TENANT_REFUSALS: Record<string, string> = {
  'en-IN':
    'For family privacy and security, I can only access records belonging to your own household. I cannot view or share another family’s ledger.',
  'hi-IN':
    'परिवार की गोपनीयता के लिए मैं केवल आपके अपने परिवार का बहीखाता देख सकता हूँ। दूसरे परिवार के रिकॉर्ड की जानकारी नहीं दी जा सकती।',
  'te-IN':
    'కుటుంబ గోప్యత కోసం నేను మీ సొంత కుటుంబ ఖాతా రికార్డులు మాత్రమే చూడగలను. ఇతర కుటుంబాల వివరాలు ఇవ్వలేను.',
  'ta-IN':
    'குடும்பத் தனியுரிமைக்காக உங்கள் குடும்பக் கணக்குப் பதிவுகளை மட்டுமே என்னால் பார்க்க முடியும். பிற குடும்பங்களின் விவரங்களைப் பகிர முடியாது.',
};

const OUT_OF_SCOPE_REFUSALS: Record<string, string> = {
  'en-IN':
    'I am Ghar Ka Munshi, your household ledger assistant. I can only answer questions about your family ledger (bills, loans, gas, health, documents) and how to use this app — not news, programming, or outside topics.',
  'hi-IN':
    'मैं घर का मुंशी हूँ। मैं केवल आपके परिवार के बहीखाते (बिल, उधार, गैस, दवाई, कागज़ात) और इस ऐप से जुड़े सवालों के जवाब दे सकता हूँ — समाचार, प्रोग्रामिंग या बाहरी विषयों के नहीं।',
  'te-IN':
    'నేను ఇంటి మున్షీని. నేను మీ కుటుంబ ఖాతా (బిల్లులు, అప్పులు, గ్యాస్, ఆరోగ్యం, పత్రాలు) మరియు ఈ యాప్ ఉపయోగం గురించి మాత్రమే సమాధానం ఇవ్వగలను — వార్తలు, ప్రోగ్రామింగ్ లేదా బయటి విషయాలు కాదు.',
  'ta-IN':
    'நான் வீட்டு முன்ஷி. உங்கள் குடும்பக் கணக்கு (பில்கள், கடன், கேஸ், ஆரோக்கியம், ஆவணங்கள்) மற்றும் இந்த ஆப் பற்றிய கேள்விகளுக்கு மட்டுமே பதிலளிக்க முடியும் — செய்திகள் அல்லது புரோகிராமிங் போன்ற வெளி விஷயங்களுக்கு அல்ல.',
};

export function getSecurityRefusalText(
  kind: 'cross_tenant_blocked' | 'out_of_scope',
  language: string,
): string {
  const table = kind === 'cross_tenant_blocked' ? CROSS_TENANT_REFUSALS : OUT_OF_SCOPE_REFUSALS;
  return table[language] ?? table['en-IN']!;
}
