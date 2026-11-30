type FaqTopicId =
  | 'overview'
  | 'add_entry'
  | 'update_settle'
  | 'ask_help'
  | 'briefing'
  | 'family_invite'
  | 'language_display'
  | 'edit_delete_undo'
  | 'privacy_security';

interface FaqEntry {
  id: FaqTopicId;
  patterns: RegExp[];
  answers: {
    'en-IN': string;
    'hi-IN': string;
    'te-IN': string;
    'ta-IN': string;
  };
}

export const APP_FAQ_CONTEXT = [
  'Ghar Ka Munshi is a voice-first shared family ledger for Indian households.',
  '1) Add entries: Tap the orange Mic button anywhere or Type instead on Home (or + Add on Records). It extracts multiple bills, loans, gas bookings, health notes, documents, or repairs automatically.',
  '2) Update or settle: Tap the 1-tap Mark Paid / Mark Settled button on cards, or speak/type an update (like paid electricity bill or Ramesh returned 500) and confirm Updates Existing Record.',
  '3) Ask & FAQs: Use the Ask tab or Mic to ask about your household records or how to use the app.',
  '4) Morning Briefing: Shows urgent overdue/due bills, gas cylinder days, and receivables on Home. Tap Listen to briefing to hear it.',
  '5) Family Invite & Switch: Share your 6-character code from Settings via Copy Link or WhatsApp. Members can Join or Switch Family Member via Account menu or Welcome.',
  '6) Languages & Text Size: Understands 22 Indian languages and speaks 11. Change app & voice language or text size (100%/125%/150%) from Edit Profile or Settings.',
  '7) Edit/Delete/Undo: Tap any entry in Records to Edit or Delete (with instant Restore), or say Undo for voice captures.',
  '8) Privacy: Every household ledger is strictly isolated to your signed-in family.',
].join(' ');

const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'add_entry',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:add|record|log|enter|save|use\s+the\s+mic)\b/i,
      /\b(kaise|ela|eppadi)\b.*\b(add|likh|record|save|jode|bill)\b/i,
      /(कैसे\s*(जोड़ें|लिखें|दर्ज)|ఎలా\s*(జోడించాలి|నమోదు|చేర్చాలి)|எப்படி\s*(சேர்க்க|பதிவ))/u,
    ],
    answers: {
      'en-IN':
        'Tap the orange Mic button anywhere to speak naturally, or tap "Type instead" on Home or "+ Add" in Records. Munshi automatically splits bills, loans, gas bookings, and notes into draft cards to confirm.',
      'hi-IN':
        'कुछ भी दर्ज करने के लिए नीचे नारंगी माइक बटन दबाकर बोलें, या होम पर "लिखें" या रिकॉर्ड में "जोड़ें" दबाएं। मुंशी जी बिल, उधार, गैस और नोट्स अलग-अलग तैयार कर देंगे।',
      'te-IN':
        'కొత్త రికార్డు జోడించడానికి నారింజ మైక్ నొక్కి మాట్లాడండి, లేదా హోమ్‌లో "టైప్ చేయండి" / రికార్డులలో "జోడించు" నొక్కండి. బిల్లులు, అప్పులు, గ్యాస్ వివరాలు దానంతట అదే విడిపోతాయి.',
      'ta-IN':
        'புதிய பதிவு சேர்க்க ஆரஞ்சு மைக் பட்டனை அழுத்திப் பேசுங்கள், அல்லது முகப்பில் "டைப் செய்" / பதிவுகளில் "சேர்" பயன்படுத்துங்கள். பில்கள், கடன், கேஸ் விவரங்கள் தானாக பிரிக்கப்படும்.',
    },
  },
  {
    id: 'update_settle',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:mark|settle|update|close|clear)\b/i,
      /\b(mark paid|mark settled|quick settle|update existing record|clear due)\b/i,
    ],
    answers: {
      'en-IN':
        'Tap "Mark Paid" or "Mark Settled" directly on a bill or loan card for 1-tap settlement, or say/type the payment (for example "Ravi returned 500") and review "Updates Existing Record" before saving.',
      'hi-IN':
        'बिल या उधार पूरा करने के लिए कार्ड पर "भुगतान हुआ" या "हिसाब चुकता" बटन दबाएं, या बोलें जैसे "रवि ने 500 वापस किए" और पुष्टि करें।',
      'te-IN':
        'బిల్లు లేదా అప్పు తీరిందని గుర్తించడానికి కార్డుపై "చెల్లించాము" / "తీరిపోయింది" బటన్ నొక్కండి, లేదా "రవి 500 తిరిగి ఇచ్చాడు" అని చెప్పి సేవ్ చేయండి.',
      'ta-IN':
        'பில் அல்லது கடனை முடிக்க கார்டில் உள்ள "செலுத்தியது" / "தீர்ந்தது" பொத்தானை அழுத்தவும், அல்லது கட்டிய விவரத்தைப் பேசிப் புதுப்பிக்கவும்.',
    },
  },
  {
    id: 'briefing',
    patterns: [
      /\b(morning briefing|listen to briefing|daily summary|what is briefing)\b/i,
      /(सारांश|सुबह की जानकारी|ఉదయపు వివరాలు|காலை சுருக்கம்)/u,
    ],
    answers: {
      'en-IN':
        'Morning Briefing at the top of Home highlights overdue bills, today/tomorrow dues, gas refill days, and pending loans. Tap "Listen to briefing" to hear it read aloud, or "Generate briefing" to refresh it.',
      'hi-IN':
        'होम पेज पर "सुबह की जानकारी" बकाया बिल, गैस के दिन और लेन-देन का सारांश दिखाता है। सुनने के लिए "सारांश सुनें" या नया करने के लिए "अपडेट करें" दबाएं।',
      'te-IN':
        'హోమ్ పైన ఉన్న "ఉదయపు వివరాలు" గడువు దాటిన బిల్లులు, గ్యాస్ రోజులు, రావాల్సిన డబ్బు చూపిస్తుంది. వినడానికి "వివరాలు వినండి" లేదా అప్‌డేట్ నొక్కండి.',
      'ta-IN':
        'முகப்பில் உள்ள "காலை சுருக்கம்" பாக்கி பில்கள், கேஸ் நாட்கள் மற்றும் கடன் நிலுவைகளைக் காட்டும். கேட்க "சுருக்கத்தைக் கேள்" பொத்தானை அழுத்தவும்.',
    },
  },
  {
    id: 'family_invite',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:invite|join|switch|add\s+(?:a\s+)?member|share)\b/i,
      /\b(invite code|family code|switch member|switch account|viewer role|member role)\b/i,
      /(आमंत्रण|परिवार कोड|సభ్యు|ఆహ్వాన|కుటుంబ కోడ్|அழைப்பு|குடும்ப குறியீடு)/u,
    ],
    answers: {
      'en-IN':
        'Go to Settings to see your 6-character Family Code and share it via WhatsApp or Copy Link. Family members can join on Welcome -> Join, and you can switch members or edit your profile from the top-right member menu.',
      'hi-IN':
        'सेटिंग्स में आपका 6-अक्षरों का परिवार कोड मिलता है, जिसे आप WhatsApp या लिंक कॉपी करके साझा कर सकते हैं। ऊपर दाएँ नाम पर क्लिक करके प्रोफ़ाइल बदल सकते हैं या सदस्य बदल सकते हैं।',
      'te-IN':
        'సెట్టింగులలో మీ 6-అక్షరాల కుటుంబ కోడ్ ఉంటుంది, దానిని WhatsApp లేదా లింక్ ద్వారా పంపవచ్చు. పైన కుడివైపు మీ పేరు నొక్కి ప్రొఫైల్ లేదా సభ్యుడిని మార్చవచ్చు.',
      'ta-IN':
        'அமைப்புகளில் உங்கள் 6-எழுத்து குடும்ப குறியீட்டை WhatsApp அல்லது நகல் இணைப்பு மூலம் பகிரலாம். மேல் வலதுபுறம் உள்ள பெயரை அழுத்தி உறுப்பினரை மாற்றலாம்.',
    },
  },
  {
    id: 'language_display',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:change|switch)\s+(?:the\s+)?(?:language|text size|font size|voice)\b/i,
      /\b(which languages|how many languages|supported languages|text size|font size|hold to talk|autoplay)\b/i,
      /(भाषा|टेक्स्ट|భాష|అక్షర|மொழி|எழுத்து)/u,
    ],
    answers: {
      'en-IN':
        'Ghar Ka Munshi understands 22 Indian languages and speaks 11 in natural voices. Change your app & voice language or text size (100%, 125%, 150%) anytime from the top-right Edit Profile menu or Settings.',
      'hi-IN':
        'घर का मुंशी 22 भारतीय भाषाएँ समझता है और 11 में बोलता है। आप ऊपर प्रोफ़ाइल बदलें या सेटिंग्स से कभी भी ऐप और आवाज़ की भाषा तथा टेक्स्ट आकार (100%-150%) बदल सकते हैं।',
      'te-IN':
        'ఇంటి మున్షీ 22 భారతీయ భాషలు అర్థం చేసుకుంటుంది, 11 భాషల్లో మాట్లాడుతుంది. పైన ఎడిట్ ప్రొఫైల్ లేదా సెట్టింగులలో యాప్ భాష మరియు అక్షర పరిమాణం (100%-150%) ఎప్పుడైనా మార్చుకోవచ్చు.',
      'ta-IN':
        'வீட்டு முன்ஷி 22 இந்திய மொழிகளைப் புரிந்துகொண்டு 11 மொழிகளில் பேசும். மேல் சுயவிவரம் அல்லது அமைப்புகளில் மொழி மற்றும் எழுத்து அளவை (100%-150%) மாற்றலாம்.',
    },
  },
  {
    id: 'edit_delete_undo',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:edit|delete|remove|restore|undo)\b/i,
      /(हटाएँ|बदलें|वापस|మార్చ|తొలగించ|తిరిగి|திருத்த|நீக்க)/u,
    ],
    answers: {
      'en-IN':
        'Tap any entry in the Records tab to Edit details or Delete it (an instant Restore button appears after deletion). After saving by voice, you can also tap Undo or say "Undo".',
      'hi-IN':
        'रिकॉर्ड टैब में किसी भी एंट्री पर टैप करके उसे बदलें या हटाएँ (हटाने के बाद तुरंत वापस लाने का विकल्प मिलता है)। आवाज़ से सेव करने के बाद "Undo" भी कर सकते हैं।',
      'te-IN':
        'రికార్డులు ట్యాబ్‌లో ఏ రికార్డునైనా నొక్కి మార్చవచ్చు లేదా తొలగించవచ్చు (వెంటనే తిరిగి తెచ్చుకునే బటన్ కనిపిస్తుంది). వాయిస్ ద్వారా సేవ్ చేసిన తర్వాత "Undo" కూడా చేయవచ్చు.',
      'ta-IN':
        'பதிவுகள் பகுதியில் எந்தப் பதிவையும் தட்டித் திருத்தலாம் அல்லது நீக்கலாம் (உடனடி மீட்டெடுக்கும் வசதி உள்ளது). குரல் பதிவுக்குப் பிறகு "Undo" செய்யலாம்.',
    },
  },
  {
    id: 'privacy_security',
    patterns: [
      /\b(private|privacy|data safe|security|isolate|who can see)\b/i,
    ],
    answers: {
      'en-IN':
        'Every household ledger is strictly isolated using your Family Code, session authentication, and optional 4-digit PINs. Other families can never access or query your household records.',
      'hi-IN':
        'हर परिवार का बहीखाता अलग और सुरक्षित रहता है। कोई अन्य परिवार या व्यक्ति आपके घरेलू रिकॉर्ड नहीं देख सकता।',
      'te-IN':
        'ప్రతి కుటుంబ ఖాతా మీ కుటుంబ కోడ్ మరియు పిన్ ద్వారా పూర్తిగా సురక్షితంగా విడిగా ఉంటుంది. ఇతర కుటుంబాలు మీ రికార్డులను చూడలేవు.',
      'ta-IN':
        'உங்கள் குடும்பக் கணக்கு உங்கள் குடும்ப குறியீடு மற்றும் பின் மூலம் பாதுகாப்பாகத் தனிமைப்படுத்தப்பட்டுள்ளது. பிற குடும்பங்கள் உங்கள் தரவைப் பார்க்க முடியாது.',
    },
  },
  {
    id: 'ask_help',
    patterns: [
      /\b(ask tab|ask your home|how to ask|what can i ask|faq|faqs)\b/i,
    ],
    answers: {
      'en-IN':
        'In the Ask tab or by tapping the Mic, ask questions about your own household ledger (bills, loans, gas, medicines, documents) or how to use Ghar Ka Munshi. I only answer questions about your family ledger and this app.',
      'hi-IN':
        'आप "पूछें" टैब या माइक से अपने परिवार के बिल, उधार, गैस, दवाई, कागज़ात या इस ऐप के उपयोग से जुड़े सवाल पूछ सकते हैं।',
      'te-IN':
        'మీరు "అడగండి" ట్యాబ్ లేదా మైక్ ద్వారా మీ కుటుంబ బిల్లులు, అప్పులు, గ్యాస్, పత్రాలు లేదా ఈ యాప్ ఉపయోగం గురించి అడగవచ్చు.',
      'ta-IN':
        '"கேள்" பகுதி அல்லது மைக் மூலம் உங்கள் குடும்ப பில்கள், கடன், கேஸ், ஆவணங்கள் மற்றும் இந்த ஆப் பயன்பாடு குறித்துக் கேட்கலாம்.',
    },
  },
  {
    id: 'overview',
    patterns: [
      /\b(how to use|how do i use|how does (?:this|the) app work|what is ghar ka munshi|what can (?:this|the) app do|what can you do|help me use|guide me|tutorial|getting started|about this app|features)\b/i,
      /(యాప్ ఎలా ఉపయోగించాలి|ఈ యాప్ ఏం చేస్తుంది|ऐप कैसे इस्तेमाल|ये ऐप क्या|இந்த ஆப் எப்படி)/u,
    ],
    answers: {
      'en-IN':
        'Ghar Ka Munshi is your shared voice family ledger: tap the orange Mic or "Type instead" to record bills, loans, gas, health notes, or documents in 22 Indian languages, tap "Mark Paid/Settled" in one click, check Morning Briefing on Home, or ask questions in Ask.',
      'hi-IN':
        'घर का मुंशी आपका साझा परिवार वॉइस बहीखाता है: बिल, उधार, गैस, सेहत या कागज़ात माइक से बोलकर या लिखकर दर्ज करें, होम पर सुबह का सारांश सुनें, एक क्लिक में बिल चुकता करें और "पूछें" में कुछ भी पूछें।',
      'te-IN':
        'ఇంటి మున్షీ మీ కుటుంబ వాయిస్ ఖాతా: మైక్ నొక్కి బిల్లులు, అప్పులు, గ్యాస్, ఆరోగ్య నోట్స్, పత్రాలు 22 భాషల్లో నమోదు చేయండి, హోమ్‌లో ఉదయపు వివరాలు వినండి, ఒక క్లిక్‌తో బిల్లులు క్లియర్ చేయండి, మరియు "అడగండి"లో ప్రశ్నలు అడగండి.',
      'ta-IN':
        'வீட்டு முன்ஷி உங்கள் குடும்ப குரல் கணக்குப் புத்தகம்: மைக் மூலம் பில், கடன், கேஸ், ஆரோக்கியம், ஆவணங்களைப் பதியுங்கள், காலை சுருக்கத்தைக் கேளுங்கள், ஒரு தட்டில் பில்களை முடிக்கலாம், "கேள்" பகுதியில் விவரங்களைக் கேட்கலாம்.',
    },
  },
];

const APP_HELP_INTENT_RE =
  /\b(ghar\s*ka\s*munshi|this\s+app|the\s+app|how\s+to\s+use|how\s+do\s+i|how\s+can\s+i|how\s+does\s+(?:this|it)\s+work|what\s+can\s+(?:you|this\s+app)\s+do|help\s+me|faq|faqs|tutorial|features|invite\s+code|family\s+code|morning\s+briefing|mark\s+paid|mark\s+settled|quick\s+settle|change\s+language|font\s+size|text\s+size|hold\s+to\s+talk|viewer\s+role)\b/i;

const QUESTION_CUE_RE =
  /(?:\?|\b(?:how|what|can\s+i|could\s+i|does\s+(?:this|the)|where\s+(?:do|can|is)|explain|guide|help|tutorial|faq|faqs|tell\s+me|kaise|kya\s+hai|ela|eppadi)\b|(?:कैसे|क्या\s+है|ఎలా|ఏంటి|எப்படி|என்ன))/iu;

export function isLikelyAppFaqQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || !QUESTION_CUE_RE.test(q)) {
    return false;
  }
  if (APP_HELP_INTENT_RE.test(q)) {
    return true;
  }
  return FAQ_ENTRIES.some((entry) => entry.patterns.some((p) => p.test(q)));
}

export function getLocalizedFaqAnswer(question: string, language: string): string {
  const matched =
    FAQ_ENTRIES.find((entry) => entry.patterns.some((p) => p.test(question))) ??
    FAQ_ENTRIES[FAQ_ENTRIES.length - 1]!;

  if (language === 'hi-IN' || language === 'te-IN' || language === 'ta-IN') {
    return matched.answers[language];
  }
  return matched.answers['en-IN'];
}
