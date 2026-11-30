type FaqTopicId =
  | 'overview'
  | 'conversational_check'
  | 'add_entry'
  | 'update_settle'
  | 'notifications_alerts'
  | 'briefing'
  | 'family_invite'
  | 'language_display'
  | 'edit_delete_undo'
  | 'privacy_security'
  | 'ask_help';

type SupportedFaqLang =
  | 'en-IN'
  | 'hi-IN'
  | 'te-IN'
  | 'ta-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'bn-IN'
  | 'or-IN';

interface FaqEntry {
  id: FaqTopicId;
  patterns: RegExp[];
  answers: Record<SupportedFaqLang, string>;
}

export const APP_FAQ_CONTEXT = [
  'Ghar Ka Munshi is a voice-first shared family ledger for Indian households.',
  '1) Create/Add records: Tap the orange Mic button anywhere or Type instead on Home (or + Add on Records). It extracts multiple bills, loans, gas bookings, health notes, documents, or repairs automatically.',
  '2) Update or settle: Tap the 1-tap Mark Paid / Mark Settled button on cards, or speak/type an update (like paid electricity bill or Ramesh returned 500) and confirm Updates Existing Record.',
  '3) Notifications & Prior Alerts: Tap the Bell icon in the top header or view Notifications & Alerts on Home to see overdue bills, bills due today, prior upcoming due reminders (next 7 days), gas refill nudges, and pending money alerts.',
  '4) Morning Briefing: Shows urgent overdue/due bills, gas cylinder days, and receivables on Home. Tap Listen to briefing to hear it.',
  '5) Ask & FAQs: Use the Ask tab or Mic to ask about your household records or how to use the app.',
  '6) Family Invite & Switch: Share your 6-character code from Settings via Copy Link or WhatsApp. Members can Join or Switch Family Member via Account menu or Welcome.',
  '7) Languages & Text Size: Understands and speaks 11 Indian languages. Change app & voice language or text size (100%/125%/150%) from Edit Profile or Settings.',
  '8) Edit/Delete/Undo: Tap any entry in Records to Edit or Delete (with instant Restore), or say Undo for voice captures.',
  '9) Privacy: Every household ledger is strictly isolated to your signed-in family.',
].join(' ');

const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'conversational_check',
    patterns: [
      /\b(do you understand|can you understand|are you understanding|can you hear|are you listening|which language do you speak|can you speak|namaste|vanakkam|namaskaram|hello|hi munshi|thank you|thanks)\b/i,
      /(అర్థం|వినపడుతుందా|మాట్లాడుతావా|నమస్తే|సమझ|समझ|बोल सकते|புரியுதா|பேசு|ಅರ್ಥವಾಗುತ್ತದ|ಮತಾಡುತ್ತೀ|മനസ്സിലാ|समजत|સમજાય|ਸਮਝ|বুঝতে|ବୁଝି)/u,
    ],
    answers: {
      'en-IN':
        'Yes, I hear and understand you clearly! Tell me a bill, loan, gas refill, or note to record, or ask about any family record.',
      'hi-IN':
        'हाँ, मैं आपकी बात साफ समझ रहा हूँ! कोई बिल, उधार, गैस या घरेलू नोट बोलकर दर्ज करें, या अपने परिवार के रिकॉर्ड के बारे में पूछें।',
      'te-IN':
        'అవును, మీరు చెప్పేది నాకు స్పష్టంగా అర్థమవుతోంది! మీ బిల్లులు, అప్పులు, గ్యాస్ బుకింగ్ లేదా కుటుంబ ఖాతా వివరాలను చెప్పండి లేదా అడగండి.',
      'ta-IN':
        'ஆம், நீங்கள் சொல்வது எனக்குத் தெளிவாகப் புரிகிறது! பில், கடன், கேஸ் அல்லது குடும்பப் பதிவைச் சொல்லுங்கள் அல்லது கேளுங்கள்.',
      'kn-IN':
        'ಹೌದು, ನೀವು ಹೇಳುವುದು ನನಗೆ ಸ್ಪಷ್ಟವಾಗಿ ಅರ್ಥವಾಗುತ್ತಿದೆ! ಬಿಲ್, ಸಾಲ, ಗ್ಯಾಸ್ ಅಥವಾ ಕುಟುಂಬದ ದಾಖಲೆಗಳನ್ನು ಹೇಳಿ ಅಥವಾ ಕೇಳಿ.',
      'ml-IN':
        'അതെ, നിങ്ങൾ പറയുന്നത് എനിക്ക് വ്യക്തമായി മനസ്സിലാകുന്നുണ്ട്! ബില്ലുകൾ, കടം, ഗ്യാസ് അല്ലെങ്കിൽ കുടുംബ രേഖകൾ പറയുകയോ ചോദിക്കുകയോ ചെയ്യാം.',
      'mr-IN':
        'हो, तुम्ही काय म्हणताय ते मला स्पष्ट समजत आहे! बिल, उधार, गॅस किंवा घरगुती नोंद बोला किंवा काहीही विचारा.',
      'gu-IN':
        'હા, તમે જે કહો છો તે મને સ્પષ્ટ સમજાય છે! બિલ, ઉધાર, ગેસ કે ઘરની નોંધ બોલીને ઉમેરો અથવા પ્રશ્ન પૂછો.',
      'pa-IN':
        'ਹਾਂ, ਤੁਹਾਡੀ ਗੱਲ ਮੈਨੂੰ ਸਾਫ਼ ਸਮਝ ਆ ਰਹੀ ਹੈ! ਕੋਈ ਬਿੱਲ, ਉਧਾਰ, ਗੈਸ ਜਾਂ ਘਰ ਦਾ ਨੋਟ ਬੋਲ ਕੇ ਦਰਜ ਕਰੋ ਜਾਂ ਸਵਾਲ ਪੁੱਛੋ।',
      'bn-IN':
        'হ্যাঁ, আপনি যা বলছেন আমি স্পষ্ট বুঝতে পারছি! বিল, ধার, গ্যাস বা পারিবারিক নথি বলুন বা আপনার হিসাব সম্পর্কে জিজ্ঞাসা করুন।',
      'or-IN':
        'ହଁ, ଆପଣ ଯାହା କହୁଛନ୍ତି ମୁଁ ସ୍ପଷ୍ଟ ଭାବେ ବୁଝିପାରୁଛି! ବିଲ୍, ଉଧାର, ଗ୍ୟାସ୍ କିମ୍ବା ପରିବାର ଖାତା ବିଷୟରେ କୁହନ୍ତୁ କିମ୍ବା ପଚାରନ୍ତୁ।',
    },
  },
  {
    id: 'add_entry',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i|should\s+i)\s+(?:create|add|make|new|record|log|enter|save|store|write|capture|use\s+the\s+mic)\b/i,
      /\b(?:create|add|make|log|record|save|capture)\s+(?:a|an|new)?\s*(?:record|entry|entries|bill|loan|gas|note|expense|reminder|item)\b/i,
      /\b(?:kaise|ela|eppadi|hege|kivabe)\b.*\b(?:create|add|likh|record|save|jode|banaye|cheyali)\b/i,
      /(कैसे\s*(बनाएं|जोड़ें|लिखें|दर्ज)|ఎలా\s*(సృష్టించాలి|జోడించాలి|నమోదు|చేర్చాలి)|எப்படி\s*(உருவாக்க|சேர்க்க|பதிவ)|ಹೇಗೆ\s*(ಸೇರಿಸ|ರಚಿಸ))/u,
    ],
    answers: {
      'en-IN':
        'To create a record, tap the orange Mic button anywhere and speak naturally, or tap "Type instead" on Home, or tap "+ Add" in the Records tab to fill in a bill, loan, gas refill, medicine, or document.',
      'hi-IN':
        'नया रिकॉर्ड बनाने के लिए नीचे नारंगी माइक दबाकर बोलें, या होम पर "बोलने की बजाय लिखें" दबाएं, या रिकॉर्ड टैब में "+ जोड़ें" चुनें।',
      'te-IN':
        'కొత్త రికార్డు సృష్టించడానికి నారింజ మైక్ నొక్కి మాట్లాడండి, లేదా హోమ్‌లో "టైప్ చేయండి" నొక్కండి, లేదా రికార్డులు ట్యాబ్‌లో "+ జోడించు" వాడండి.',
      'ta-IN':
        'புதிய பதிவை உருவாக்க ஆரஞ்சு மைக் பட்டனை அழுத்திப் பேசுங்கள், முகப்பில் "டைப் செய்க" அழுத்துங்கள், அல்லது பதிவுகள் பகுதியில் "+ சேர்" தட்டுங்கள்.',
      'kn-IN':
        'ಹೊಸ ದಾಖಲೆ ರಚಿಸಲು ಕಿತ್ತಳೆ ಮೈಕ್ ಒತ್ತಿ ಮಾತನಾಡಿ, ಹೋಮ್‌ನಲ್ಲಿ "ಟೈಪ್ ಮಾಡಿ" ಒತ್ತಿ, ಅಥವಾ ದಾಖಲೆಗಳ ಟ್ಯಾಬ್‌ನಲ್ಲಿ "+ ಸೇರಿಸಿ" ಬಳಸಿ.',
      'ml-IN':
        'പുതിയ രേഖ ഉണ്ടാക്കാൻ ഓറഞ്ച് മൈക്ക് അമർത്തി സംസാരിക്കുക, ഹോമിൽ "ടൈപ്പ് ചെയ്യുക" അമർത്തുക, അല്ലെങ്കിൽ രേഖകൾ ടാബിൽ "+ ചേർക്കുക" ഉപയോഗിക്കുക.',
      'mr-IN':
        'नवीन नोंद तयार करण्यासाठी केशरी माइक दाबून बोला, होमवर "लिहा" निवडा, किंवा नोंदी टॅबमध्ये "+ जोडा" दाबा.',
      'gu-IN':
        'નવી નોંધ બનાવવા માટે નારંગી માઇક દબાવીને બોલો, હોમ પર "લખો" દબાવો, અથવા નોંધોમાં "+ ઉમેરો" નો ઉપયોગ કરો.',
      'pa-IN':
        'ਨਵਾਂ ਰਿਕਾਰਡ ਬਣਾਉਣ ਲਈ ਸੰਤਰੀ ਮਾਈਕ ਦਬਾ ਕੇ ਬੋਲੋ, ਹੋਮ ਤੇ "ਲਿਖੋ" ਦਬਾਓ, ਜਾਂ ਰਿਕਾਰਡ ਟੈਬ ਵਿੱਚ "+ ਸ਼ਾਮਲ ਕਰੋ" ਵਰਤੋ।',
      'bn-IN':
        'নতুন হিসাব তৈরি করতে কমলা মাইক বোতাম চেপে বলুন, হোমে "লিখে যোগ করুন" চাপুন, অথবা হিসাব ট্যাবে "+ যোগ করুন" ব্যবহার করুন।',
      'or-IN':
        'ନୂଆ ରେକର୍ଡ ତିଆରି କରିବାକୁ କମଳା ମାଇକ୍ ଦବାଇ କୁହନ୍ତୁ, ହୋମରେ "ଲେଖି ଯୋଡ଼ନ୍ତୁ" ଦବାନ୍ତୁ, କିମ୍ବା ହିସାବ ଟ୍ୟାବରେ "+ ଯୋଡ଼ନ୍ତୁ" ବ୍ୟବହାର କରନ୍ତୁ।',
    },
  },
  {
    id: 'notifications_alerts',
    patterns: [
      /\b(notification|notifications|alert|alerts|prior reminder|reminder|reminders|bell|overdue warning|before due|upcoming due)\b/i,
      /(सूचना|अलर्ट|याद दिला|హెచ్చరిక|నోటిఫికేషన్|அறிவிப்பு|ಎಚ್ಚರಿಕೆ|അറിയിപ്പ്)/u,
    ],
    answers: {
      'en-IN':
        'Tap the Bell icon in the top header or check the Notifications & Alerts section on Home. It alerts you prior to upcoming bills due within 7 days, overdue bills, gas refill cycles, and pending loans.',
      'hi-IN':
        'ऊपर घंटी आइकन या होम पेज पर "सूचनाएं और अलर्ट" देखें। यह 7 दिन में आने वाले देय बिलों, बकाया बिल, गैस रिफिल और बाकी लेन-देन की समय से पहले चेतावनी देता है।',
      'te-IN':
        'పైన ఉన్న గంట (Bell) గుర్తు నొక్కండి లేదా హోమ్‌లో "నోటిఫికేషన్లు & హెచ్చరికలు" చూడండి. రాబోయే 7 రోజుల్లో ఉన్న బిల్లులు, గడువు దాటినవి, గ్యాస్ రీఫిల్ మరియు అప్పుల ముందుస్తు అలర్ట్‌లు ఇక్కడే ఉంటాయి.',
      'ta-IN':
        'மேல் உள்ள மணி (Bell) சின்னத்தைத் தட்டவும் அல்லது முகப்பில் உள்ள "அறிவிப்புகள் & எச்சரிக்கைகள்" பார்க்கவும். அடுத்த 7 நாட்களில் உள்ள பில்கள், தாமதமான பில்கள் மற்றும் கேஸ் நினைவூட்டல்கள் இங்கே காட்டப்படும்.',
      'kn-IN':
        'ಮೇಲಿನ ಬೆಲ್ ಐಕಾನ್ ಒತ್ತಿ ಅಥವಾ ಹೋಮ್‌ನಲ್ಲಿ "ಅಧಿಸೂಚನೆಗಳು ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು" ನೋಡಿ. ಮುಂದಿನ 7 ದಿನಗಳ ಮುಂಬರುವ ಬಿಲ್‌ಗಳು, ಬಾಕಿ ಬಿಲ್‌ಗಳು ಮತ್ತು ಗ್ಯಾಸ್ ಜ್ಞಾಪನೆಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
      'ml-IN':
        'മുകളിലുള്ള ബെൽ ഐക്കൺ ടാപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഹോമിലെ "അറിയിപ്പുകളും മുന്നറിയിപ്പുകളും" കാണുക. അടുത്ത 7 ദിവസത്തെ ബില്ലുകളും ഗ്യാസ് ഓർമ്മപ്പെടുത്തലുകളും ഇവിടെ ലഭിക്കും.',
      'mr-IN':
        'वरील बेल आयकॉन दाबा किंवा होमवरील "सूचना आणि अलर्ट" पहा. पुढील 7 दिवसांतील देय बिले, थकबाकी आणि गॅस रिमाइंडर्स आधीच दिसतात.',
      'gu-IN':
        'ઉપર ઘંટડી આઇકન દબાવો અથવા હોમ પર "સૂચનાઓ અને એલર્ટ" જુઓ. આગામી 7 દિવસમાં આવતા બિલ અને બાકી રકમની અગાઉથી ચેતવણી અહીં મળે છે.',
      'pa-IN':
        'ਉੱਪਰ ਘੰਟੀ ਆਈਕਨ ਦਬਾਓ ਜਾਂ ਹੋਮ ਤੇ "ਸੂਚਨਾਵਾਂ ਅਤੇ ਅਲਰਟ" ਵੇਖੋ। ਅਗਲੇ 7 ਦਿਨਾਂ ਦੇ ਬਿੱਲਾਂ ਅਤੇ ਬਕਾਏ ਦੀ ਪਹਿਲਾਂ ਹੀ ਸੂਚਨਾ ਮਿਲਦੀ ਹੈ।',
      'bn-IN':
        'উপরের ঘণ্টা আইকনে চাপুন বা হোমে "বিজ্ঞপ্তি ও সতর্কতা" দেখুন। আগামী ৭ দিনের আসন্ন বিল, বকেয়া ও গ্যাস রিমাইন্ডার আগে থেকেই দেখায়।',
      'or-IN':
        'ଉପର ଘଣ୍ଟି ଆଇକନ୍ ଦବାନ୍ତୁ କିମ୍ବା ହୋମରେ "ସୂଚନା ଏବଂ ସତର୍କତା" ଦେଖନ୍ତୁ। ଆଗାମୀ ୭ ଦିନର ବିଲ୍ ଓ ବକେୟା ଆଗୁଆ ସୂଚନା ଏଠାରେ ମିଳେ।',
    },
  },
  {
    id: 'update_settle',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:mark|settle|update|close|clear|complete)\b/i,
      /\b(mark paid|mark settled|quick settle|update existing record|clear due|settle (?:a )?(?:bill|loan))\b/i,
    ],
    answers: {
      'en-IN':
        'Tap "Mark Paid" or "Mark Settled" directly on a bill, alert, or loan card for 1-tap settlement, or speak/type the payment (e.g., "Ravi returned 500") and review "Updates Existing Record".',
      'hi-IN':
        'बिल या उधार पूरा करने के लिए कार्ड पर "भुगतान हुआ" या "हिसाब चुकता" बटन दबाएं, या बोलें जैसे "रवि ने 500 वापस किए" और पुष्टि करें।',
      'te-IN':
        'బిల్లు లేదా అప్పు తీరిందని గుర్తించడానికి కార్డుపై "చెల్లించాము" / "తీరిపోయింది" బటన్ నొక్కండి, లేదా "రవి 500 తిరిగి ఇచ్చాడు" అని చెప్పి సేవ్ చేయండి.',
      'ta-IN':
        'பில் அல்லது கடனை முடிக்க கார்டில் உள்ள "செலுத்தப்பட்டது" / "முடிந்தது" பொத்தானை அழுத்தவும், அல்லது கட்டிய விவரத்தைப் பேசிப் புதுப்பிக்கவும்.',
      'kn-IN':
        'ಬಿಲ್ ಅಥವಾ ಸಾಲ ತೀರಿಸಲು ಕಾರ್ಡ್ ಮೇಲಿನ "ಪಾವತಿಸಲಾಗಿದೆ" / "ತೀರಿದೆ" ಬಟನ್ ಒತ್ತಿ, ಅಥವಾ ಪಾವತಿ ವಿವರವನ್ನು ಮಾತನಾಡಿ ನವೀಕರಿಸಿ.',
      'ml-IN':
        'ബിൽ അല്ലെങ്കിൽ വായ്പ തീർക്കാൻ കാർഡിലെ "അടച്ചു" / "തീർന്നു" ബട്ടൺ അമർത്തുക, അല്ലെങ്കിൽ പണം നൽകിയ വിവരം സംസാരിച്ച് പുതുക്കുക.',
      'mr-IN':
        'बिल किंवा कर्ज पूर्ण करण्यासाठी कार्डवरील "भरले" किंवा "पूर्ण झाले" बटण दाबा, किंवा पेमेंट बोलून नोंदवा.',
      'gu-IN':
        'બિલ કે ઉધાર ચૂકતે કરવા કાર્ડ પર "ચૂકવ્યું" / "હિસાબ પૂરો" દબાવો, અથવા ચુકવણી બોલીને અપડેટ કરો.',
      'pa-IN':
        'ਬਿੱਲ ਜਾਂ ਉਧਾਰ ਪੂਰਾ ਕਰਨ ਲਈ ਕਾਰਡ ਤੇ "ਭੁਗਤਾਨ ਹੋਇਆ" / "ਹਿਸਾਬ ਪੂਰਾ" ਦਬਾਓ, ਜਾਂ ਬੋਲ ਕੇ ਅਪਡੇਟ ਕਰੋ।',
      'bn-IN':
        'বিল বা ধার মেটাতে কার্ডের "পরিশোধিত" / "নিষ্পত্তি হয়েছে" বোতামে চাপুন, অথবা মুখের কথায় পেমেন্ট আপডেট করুন।',
      'or-IN':
        'ବିଲ୍ କିମ୍ବା ଉଧାର ଶେଷ କରିବାକୁ କାର୍ଡରେ "ଦେଇସାରିଛି" / "ହିସାବ ସରିଲା" ଦବାନ୍ତୁ କିମ୍ବା କହି ଅପଡେଟ୍ କରନ୍ତୁ।',
    },
  },
  {
    id: 'briefing',
    patterns: [
      /\b(morning briefing|listen to briefing|daily summary|what is briefing)\b/i,
      /(सारांश|सुबह की जानकारी|ఉదయపు వివరాలు|காலைச் சுருக்கம்|ಬೆಳಗಿನ ಸಾರಾಂಶ|രാവിലത്തെ വിവരം)/u,
    ],
    answers: {
      'en-IN':
        'Morning Briefing at the top of Home highlights overdue bills, today/tomorrow dues, gas refill days, and pending loans. Tap "Listen to briefing" to hear it read aloud, or "Generate briefing" to refresh it.',
      'hi-IN':
        'होम पेज पर "सुबह की जानकारी" बकाया बिल, गैस के दिन और लेन-देन का सारांश दिखाता है। सुनने के लिए "सारांश सुनें" या नया करने के लिए "अपडेट करें" दबाएं।',
      'te-IN':
        'హోమ్ పైన ఉన్న "ఉదయపు వివరాలు" గడువు దాటిన బిల్లులు, గ్యాస్ రోజులు, రావాల్సిన డబ్బు చూపిస్తుంది. వినడానికి "వివరాలు వినండి" లేదా అప్‌డేట్ నొక్కండి.',
      'ta-IN':
        'முகப்பில் உள்ள "காலைச் சுருக்கம்" பாக்கி பில்கள், கேஸ் நாட்கள் மற்றும் கடன் நிலுவைகளைக் காட்டும். கேட்க "சுருக்கத்தைக் கேள்" பொத்தானை அழுத்தவும்.',
      'kn-IN':
        'ಹೋಮ್‌ನಲ್ಲಿರುವ "ಬೆಳಗಿನ ಸಾರಾಂಶ" ಬಾಕಿ ಬಿಲ್‌ಗಳು, ಗ್ಯಾಸ್ ದಿನಗಳು ಮತ್ತು ಬಾಕಿ ಹಣವನ್ನು ತೋರಿಸುತ್ತದೆ. ಕೇಳಲು "ಸಾರಾಂಶ ಕೇಳಿ" ಒತ್ತಿ.',
      'ml-IN':
        'ഹോമിലെ "രാവിലത്തെ വിവരം" കുടിശ്ശിക ബില്ലുകൾ, ഗ്യാസ് ദിവസങ്ങൾ, ബാക്കി തുക എന്നിവ കാണിക്കുന്നു. കേൾക്കാൻ "വിവരം കേൾക്കുക" അമർത്തുക.',
      'mr-IN':
        'होमवरील "सकाळचा गोषवारा" थकीत बिले, गॅसचे दिवस आणि बाकी व्यवहार दाखवतो. ऐकण्यासाठी "गोषवारा ऐका" दाबा.',
      'gu-IN':
        'હોમ પર "સવારની માહિતી" બાકી બિલ, ગેસના દિવસો અને લેણાં બતાવે છે. સાંભળવા માટે "માહિતી સાંભળો" દબાવો.',
      'pa-IN':
        'ਹੋਮ ਤੇ "ਸਵੇਰ ਦੀ ਜਾਣਕਾਰੀ" ਬਕਾਇਆ ਬਿੱਲ, ਗੈਸ ਦੇ ਦਿਨ ਅਤੇ ਉਧਾਰ ਦਿਖਾਉਂਦੀ ਹੈ। ਸੁਣਨ ਲਈ "ਜਾਣਕਾਰੀ ਸੁਣੋ" ਦਬਾਓ।',
      'bn-IN':
        'হোমের "সকালের বিবরণ" বকেয়া বিল, গ্যাসের দিন ও পাওনা দেখায়। শুনতে "বিবরণ শুনুন" বোতামে চাপুন।',
      'or-IN':
        'ହୋମରେ "ସକାଳର ସୂଚନା" ବକେୟା ବିଲ୍, ଗ୍ୟାସ୍ ଦିନ ଓ ବାକି ଟଙ୍କା ଦେଖାଏ। ଶୁଣିବାକୁ "ସୂଚନା ଶୁଣନ୍ତୁ" ଦବାନ୍ତୁ।',
    },
  },
  {
    id: 'family_invite',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:invite|join|switch|add\s+(?:a\s+)?member|share|edit\s+profile|sign\s*out|logout)\b/i,
      /\b(invite code|family code|switch member|switch account|viewer role|member role|edit profile|account menu)\b/i,
      /(आमंत्रण|परिवार कोड|సభ్యు|ఆహ్వాన|కుటుంబ కోడ్|அழைப்பு|குடும்ப குறியீடு)/u,
    ],
    answers: {
      'en-IN':
        'Go to Settings to copy or share your 6-character Family Code via WhatsApp. New members join on Welcome -> Join, and you can Edit Profile, Switch Family Member, or Sign Out anytime from your top-right profile menu.',
      'hi-IN':
        'सेटिंग्स में आपका 6-अक्षरों का परिवार कोड मिलता है, जिसे आप WhatsApp या लिंक कॉपी करके साझा कर सकते हैं। ऊपर दाएँ नाम पर क्लिक करके प्रोफ़ाइल बदलें, सदस्य बदलें या साइन आउट करें।',
      'te-IN':
        'సెట్టింగులలో మీ 6-అక్షరాల కుటుంబ కోడ్ ఉంటుంది, దానిని WhatsApp ద్వారా పంపవచ్చు. పైన కుడివైపు మీ పేరు నొక్కి ప్రొఫైల్ మార్చుకోవచ్చు లేదా సభ్యుడిని మార్చవచ్చు.',
      'ta-IN':
        'அமைப்புகளில் உங்கள் 6-எழுத்து குடும்ப குறியீட்டை WhatsApp வழியாகப் பகிரலாம். மேல் வலதுபுறம் உள்ள பெயரை அழுத்தி சுயவிவரம், உறுப்பினர் மாற்றம் அல்லது வெளியேறுதல் செய்யலாம்.',
      'kn-IN':
        'ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ನಿಮ್ಮ 6-ಅಕ್ಷರದ ಕುಟುಂಬ ಕೋಡ್ ಅನ್ನು WhatsApp ಮೂಲಕ ಹಂಚಿಕೊಳ್ಳಿ. ಮೇಲಿನ ಬಲಭಾಗದ ಹೆಸರನ್ನು ಒತ್ತಿ ಪ್ರೊಫೈಲ್ ಬದಲಿಸಿ ಅಥವಾ ಸದಸ್ಯರನ್ನು ಬದಲಿಸಿ.',
      'ml-IN':
        'സെറ്റിംഗുകളിൽ നിന്ന് നിങ്ങളുടെ 6-അക്ഷര കുടുംബ കോഡ് WhatsApp വഴി പങ്കിടാം. മുകളിൽ വലതുവശത്തുള്ള പേര് ടാപ്പ് ചെയ്ത് പ്രൊഫൈലോ അംഗത്തെയോ മാറ്റാം.',
      'mr-IN':
        'सेटिंग्जमधून तुमचा 6-अक्षरी कुटुंब कोड WhatsApp द्वारे शेअर करा. वरच्या उजव्या नावावर क्लिक करून प्रोफाइल किंवा सदस्य बदला.',
      'gu-IN':
        'સેટિંગ્સમાંથી તમારો 6-અક્ષરનો પરિવાર કોડ WhatsApp દ્વારા શેર કરો. ઉપર જમણે નામ પર ક્લિક કરીને પ્રોફાઇલ કે સભ્ય બદલી શકો છો.',
      'pa-IN':
        'ਸੈਟਿੰਗਾਂ ਵਿੱਚੋਂ ਆਪਣਾ 6-ਅੱਖਰਾਂ ਦਾ ਪਰਿਵਾਰ ਕੋਡ WhatsApp ਤੇ ਸਾਂਝਾ ਕਰੋ। ਉੱਪਰ ਸੱਜੇ ਨਾਮ ਤੇ ਕਲਿੱਕ ਕਰਕੇ ਪ੍ਰੋਫਾਈਲ ਜਾਂ ਮੈਂਬਰ ਬਦਲੋ।',
      'bn-IN':
        'সেটিংস থেকে আপনার ৬-অক্ষরের পরিবার কোড WhatsApp-এ শেয়ার করুন। উপরে ডানদিকের নামে ক্লিক করে প্রোফাইল বা সদস্য বদলান।',
      'or-IN':
        'ସେଟିଂସରୁ ଆପଣଙ୍କ ୬-ଅକ୍ଷର ପରିବାର କୋଡ୍ WhatsApp ରେ ସେୟାର କରନ୍ତୁ। ଉପରେ ଡାହାଣ ନାମରେ କ୍ଲିକ୍ କରି ପ୍ରୋଫାଇଲ୍ କିମ୍ବା ସଦସ୍ୟ ବଦଳାନ୍ତୁ।',
    },
  },
  {
    id: 'language_display',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:change|switch|select)\s+(?:the\s+)?(?:app\s+)?(?:language|text size|font size|voice)\b/i,
      /\b(which languages|how many languages|supported languages|text size|font size|hold to talk|autoplay)\b/i,
      /(भाषा|टेक्स्ट|భాష|అక్షర|மொழி|எழுத்து|ಭಾಷೆ|ഭാഷ)/u,
    ],
    answers: {
      'en-IN':
        'Ghar Ka Munshi understands and speaks 11 Indian languages in natural voices. Change your app & voice language or text size (100%, 125%, 150%) anytime from Welcome, Edit Profile, or Settings.',
      'hi-IN':
        'घर का मुंशी 11 भारतीय भाषाएँ समझता है और स्वाभाविक आवाज़ में बोलता है। आप प्रोफ़ाइल बदलें या सेटिंग्स से कभी भी ऐप और आवाज़ की भाषा तथा टेक्स्ट आकार (100%-150%) बदल सकते हैं।',
      'te-IN':
        'ఇంటి మున్షీ 11 భారతీయ భాషలు అర్థం చేసుకుంటుంది మరియు సహజ గొంతులో మాట్లాడుతుంది. ఎడిట్ ప్రొఫైల్ లేదా సెట్టింగులలో యాప్ భాష మరియు అక్షర పరిమాణం (100%-150%) మార్చుకోవచ్చు.',
      'ta-IN':
        'வீட்டு முன்ஷி 11 இந்திய மொழிகளைப் புரிந்துகொண்டு இயல்பாகப் பேசும். சுயவிவரம் அல்லது அமைப்புகளில் மொழி மற்றும் எழுத்து அளவை (100%-150%) மாற்றலாம்.',
      'kn-IN':
        'ಮನೆ ಮುನ್ಶಿ 11 ಭಾರತೀಯ ಭಾಷೆಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತದೆ ಮತ್ತು ಸಹಜ ಧ್ವನಿಯಲ್ಲಿ ಮಾತನಾಡುತ್ತದೆ. ಪ್ರೊಫೈಲ್ ಅಥವಾ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಭಾಷೆ ಮತ್ತು ಅಕ್ಷರದ ಗಾತ್ರ ಬದಲಿಸಿ.',
      'ml-IN':
        'വീട്ടിലെ മുൻഷി 11 ഇന്ത്യൻ ഭാഷകൾ മനസ്സിലാക്കുകയും സ്വാഭാവിക ശബ്ദത്തിൽ സംസാരിക്കുകയും ചെയ്യുന്നു. പ്രൊഫൈലിലോ സെറ്റിംഗുകളിലോ ഭാഷ മാറ്റാം.',
      'mr-IN':
        'घरचा मुनीम 11 भारतीय भाषा समजतो आणि नैसर्गिक आवाजात बोलतो. प्रोफाइल किंवा सेटिंग्जमधून भाषा आणि अक्षरांचा आकार बदला.',
      'gu-IN':
        'ઘરનો મુનશી 11 ભારતીય ભાષાઓ સમજે છે અને કુદરતી અવાજમાં બોલે છે. પ્રોફાઇલ અથવા સેટિંગ્સમાંથી ભાષા અને અક્ષરનું માપ બદલો.',
      'pa-IN':
        'ਘਰ ਦਾ ਮੁਨਸ਼ੀ 11 ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ ਸਮਝਦਾ ਹੈ ਅਤੇ ਕੁਦਰਤੀ ਆਵਾਜ਼ ਵਿੱਚ ਬੋਲਦਾ ਹੈ। ਪ੍ਰੋਫਾਈਲ ਜਾਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚੋਂ ਭਾਸ਼ਾ ਅਤੇ ਅੱਖਰਾਂ ਦਾ ਆਕਾਰ ਬਦਲੋ।',
      'bn-IN':
        'ঘরের মুন্সী ১১টি ভারতীয় ভাষা বোঝে এবং স্বাভাবিক কণ্ঠে কথা বলে। প্রোফাইল বা সেটিংস থেকে ভাষা ও লেখার আকার পরিবর্তন করুন।',
      'or-IN':
        'ଘରର ମୁନ୍ସୀ ୧୧ଟି ଭାରତୀୟ ଭାଷା ବୁଝେ ଏବଂ ସ୍ୱାଭାବିକ ସ୍ୱରରେ କଥା ହୁଏ। ପ୍ରୋଫାଇଲ୍ କିମ୍ବା ସେଟିଂସରୁ ଭାଷା ଓ ଅକ୍ଷର ଆକାର ବଦଳାନ୍ତୁ।',
    },
  },
  {
    id: 'edit_delete_undo',
    patterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i)\s+(?:edit|delete|remove|restore|undo|fix)\b/i,
      /(हटाएँ|बदलें|वापस|మార్చ|తొలగించ|తిరిగి|திருத்த|நீக்க)/u,
    ],
    answers: {
      'en-IN':
        'Tap any entry in the Records tab to Edit details or Delete it (an instant Restore button appears after deletion). After saving by voice, you can also tap Undo or say "Undo".',
      'hi-IN':
        'रिकॉर्ड टैब में किसी भी एंट्री पर टैप करके उसे बदलें या हटाएँ (हटाने के बाद तुरंत वापस लाने का विकल्प मिलता है)। आवाज़ से सेव करने के बाद "Undo" भी कर सकते हैं।',
      'te-IN':
        'రికార్డులు ట్యాబ్‌లో ఏ రికార్డునైనా నొక్కి మార్చవచ్చు లేదా తొలగించవచ్చు (వెంటనే తిరిగి తెచ్చుకునే బటన్ కనిపిస్తుంది). వాయిస్ ద్వారా సేవ్ చేసిన తర్వాత "Undo" చేయవచ్చు.',
      'ta-IN':
        'பதிவுகள் பகுதியில் எந்தப் பதிவையும் தட்டித் திருத்தலாம் அல்லது நீக்கலாம் (உடனடி மீட்டெடுக்கும் வசதி உள்ளது). குரல் பதிவுக்குப் பிறகு "Undo" செய்யலாம்.',
      'kn-IN':
        'ದಾಖಲೆಗಳ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಯಾವುದೇ ದಾಖಲೆಯನ್ನು ಒತ್ತಿ ತಿದ್ದುಪಡಿ ಮಾಡಿ ಅಥವಾ ಅಳಿಸಿ (ತಕ್ಷಣ ಮರುಸ್ಥಾಪನೆ ಬಟನ್ ಕಾಣಿಸುತ್ತದೆ).',
      'ml-IN':
        'രേഖകൾ ടാബിൽ ഏതെങ്കിലും രേഖ ടാപ്പ് ചെയ്ത് തിരുത്തുകയോ നീക്കം ചെയ്യുകയോ ചെയ്യാം (ഉടൻ പുനഃസ്ഥാപിക്കാനുള്ള ബട്ടൺ ലഭിക്കും).',
      'mr-IN':
        'नोंदी टॅबमध्ये कोणत्याही नोंदीवर टॅप करून ती बदला किंवा हटवा (लगेच परत आणण्याचे बटण मिळते).',
      'gu-IN':
        'નોંધો ટેબમાં કોઈપણ નોંધ પર ટેપ કરીને તેને બદલો અથવા કાઢી નાખો (તરત જ પાછી લાવવાનું બટન મળે છે).',
      'pa-IN':
        'ਰਿਕਾਰਡ ਟੈਬ ਵਿੱਚ ਕਿਸੇ ਵੀ ਐਂਟਰੀ ਤੇ ਟੈਪ ਕਰਕੇ ਬਦਲੋ ਜਾਂ ਹਟਾਓ (ਤੁਰੰਤ ਵਾਪਸ ਲਿਆਉਣ ਦਾ ਬਟਨ ਮਿਲਦਾ ਹੈ)।',
      'bn-IN':
        'হিসাব ট্যাবে যেকোনো রেকর্ডে ট্যাপ করে সম্পাদনা বা মুছে ফেলুন (তাৎক্ষণিক পুনরুদ্ধার বোতাম দেখাবে)।',
      'or-IN':
        'ହିସାବ ଟ୍ୟାବରେ ଯେକୌଣସି ରେକର୍ଡକୁ ଟ୍ୟାପ୍ କରି ବଦଳାନ୍ତୁ କିମ୍ବା ଡିଲିଟ୍ କରନ୍ତୁ (ତୁରନ୍ତ ପୁନରୁଦ୍ଧାର ବଟନ୍ ମିଳେ)।',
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
      'kn-IN':
        'ನಿಮ್ಮ ಕುಟುಂಬದ ಲೆಕ್ಕಪತ್ರವು ಕುಟುಂಬ ಕೋಡ್ ಮತ್ತು ಪಿನ್ ಮೂಲಕ ಸುರಕ್ಷಿತವಾಗಿ ಪ್ರತ್ಯೇಕಿಸಲ್ಪಟ್ಟಿದೆ. ಬೇರೆ ಕುಟುಂಬಗಳು ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ನೋಡಲು ಸಾಧ್ಯವಿಲ್ಲ.',
      'ml-IN':
        'നിങ്ങളുടെ കുടുംബ കണക്ക് കുടുംബ കോഡും പിന്നും ഉപയോഗിച്ച് സുരക്ഷിതമായി വേർതിരിച്ചിരിക്കുന്നു. മറ്റു കുടുംബങ്ങൾക്ക് ഇത് കാണാൻ കഴിയില്ല.',
      'mr-IN':
        'प्रत्येक कुटुंबाचे खाते कुटुंब कोड आणि पिनद्वारे सुरक्षित आणि वेगळे ठेवले जाते. इतर कुटुंबे तुमच्या नोंदी पाहू शकत नाहीत.',
      'gu-IN':
        'દરેક પરિવારનું ખાતું પરિવાર કોડ અને પિન દ્વારા સુરક્ષિત રીતે અલગ રાખવામાં આવે છે. અન્ય પરિવારો તમારી વિગતો જોઈ શકતા નથી.',
      'pa-IN':
        'ਹਰ ਪਰਿਵਾਰ ਦਾ ਵਹੀਖਾਤਾ ਪਰਿਵਾਰ ਕੋਡ ਅਤੇ ਪਿਨ ਨਾਲ ਸੁਰੱਖਿਅਤ ਤੇ ਵੱਖਰਾ ਰਹਿੰਦਾ ਹੈ। ਹੋਰ ਪਰਿਵਾਰ ਤੁਹਾਡੇ ਰਿਕਾਰਡ ਨਹੀਂ ਦੇਖ ਸਕਦੇ।',
      'bn-IN':
        'প্রতিটি পরিবারের খাতা আলাদা ও সুরক্ষিত থাকে। অন্য কোনো পরিবার আপনার ঘরের হিসাব দেখতে বা জানতে পারে না।',
      'or-IN':
        'ପ୍ରତି ପରିବାରର ହିସାବ ଅଲଗା ଓ ସୁରକ୍ଷିତ ରହେ। ଅନ୍ୟ କୌଣସି ପରିବାର ଆପଣଙ୍କ ତଥ୍ୟ ଦେଖିପାରିବେ ନାହିଁ।',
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
      'kn-IN':
        '"ಕೇಳಿ" ಟ್ಯಾಬ್ ಅಥವಾ ಮೈಕ್ ಮೂಲಕ ನಿಮ್ಮ ಕುಟುಂಬದ ಬಿಲ್‌ಗಳು, ಸಾಲ, ಗ್ಯಾಸ್, ದಾಖಲೆಗಳು ಮತ್ತು ಆಪ್ ಬಳಕೆಯ ಬಗ್ಗೆ ಕೇಳಬಹುದು.',
      'ml-IN':
        '"ചോദിക്കുക" ടാബ് അല്ലെങ്കിൽ മൈക്ക് വഴി നിങ്ങളുടെ കുടുംബ ബില്ലുകൾ, കടം, ഗ്യാസ്, രേഖകൾ, ആപ്പ് ഉപയോഗം എന്നിവയെക്കുറിച്ച് ചോദിക്കാം.',
      'mr-IN':
        '"विचारा" टॅब किंवा माइकद्वारे तुमच्या कुटुंबाची बिले, उधार, गॅस, कागदपत्रे आणि या ॲपच्या वापराबद्दल प्रश्न विचारा.',
      'gu-IN':
        '"પૂછો" ટેબ અથવા માઇક દ્વારા તમારા પરિવારના બિલ, ઉધાર, ગેસ, દસ્તાવેજો અને એપના ઉપયોગ વિશે પૂછી શકો છો.',
      'pa-IN':
        '"ਪੁੱਛੋ" ਟੈਬ ਜਾਂ ਮਾਈਕ ਰਾਹੀਂ ਆਪਣੇ ਪਰਿਵਾਰ ਦੇ ਬਿੱਲਾਂ, ਉਧਾਰ, ਗੈਸ, ਕਾਗਜ਼ਾਂ ਅਤੇ ਐਪ ਬਾਰੇ ਸਵਾਲ ਪੁੱਛੋ।',
      'bn-IN':
        '"জিজ্ঞাসা" ট্যাব বা মাইকের মাধ্যমে আপনার পরিবারের বিল, ধার, গ্যাস, নথি এবং এই অ্যাপ সম্পর্কে প্রশ্ন করুন।',
      'or-IN':
        '"ପଚାରନ୍ତୁ" ଟ୍ୟାବ୍ କିମ୍ବା ମାଇକ୍ ଦ୍ୱାରା ଆପଣଙ୍କ ପରିବାରର ବିଲ୍, ଉଧାର, ଗ୍ୟାସ୍ ଓ ଆପ୍ ବିଷୟରେ ପଚାରନ୍ତୁ।',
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
        'Ghar Ka Munshi is your shared voice family ledger: tap the orange Mic or "Type instead" to record bills, loans, gas, health notes, or documents in 11 Indian languages, tap "Mark Paid/Settled" in one click, view Due Alerts on Home, or ask questions in Ask.',
      'hi-IN':
        'घर का मुंशी आपका साझा परिवार वॉइस बहीखाता है: बिल, उधार, गैस, सेहत या कागज़ात बोलकर या लिखकर दर्ज करें, होम पर सुबह का सारांश और देय अलर्ट देखें, एक क्लिक में बिल चुकता करें और "पूछें" में कुछ भी पूछें।',
      'te-IN':
        'ఇంటి మున్షీ మీ కుటుంబ వాయిస్ ఖాతా: మైక్ నొక్కి బిల్లులు, అప్పులు, గ్యాస్, పత్రాలు 11 భాషల్లో నమోదు చేయండి, హోమ్‌లో ఉదయపు వివరాలు & డ్యూ అలర్ట్‌లు చూడండి, ఒక క్లిక్‌తో బిల్లులు చెల్లించండి, మరియు "అడగండి"లో ప్రశ్నలు అడగండి.',
      'ta-IN':
        'வீட்டு முன்ஷி உங்கள் குடும்ப குரல் கணக்குப் புத்தகம்: மைக் மூலம் பில், கடன், கேஸ், ஆவணங்களைப் பதியுங்கள், காலைச் சுருக்கம் & அறிவிப்புகளைப் பாருங்கள், ஒரு தட்டில் பில்களை முடிக்கலாம், "கேள்" பகுதியில் கேட்கலாம்.',
      'kn-IN':
        'ಮನೆ ಮುನ್ಶಿ ನಿಮ್ಮ ಕುಟುಂಬದ ಧ್ವನಿ ಲೆಕ್ಕಪತ್ರ: ಬಿಲ್‌ಗಳು, ಸಾಲ, ಗ್ಯಾಸ್, ದಾಖಲೆಗಳನ್ನು ಮಾತನಾಡಿ ದಾಖಲಿಸಿ, ಬೆಳಗಿನ ಸಾರಾಂಶ ಮತ್ತು ಬಾಕಿ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ, ಒಂದೇ ಕ್ಲಿಕ್‌ನಲ್ಲಿ ಪಾವತಿಸಿ.',
      'ml-IN':
        'വീട്ടിലെ മുൻഷി നിങ്ങളുടെ കുടുംബ വോയ്‌സ് കണക്കുപുസ്തകമാണ്: ബില്ലുകൾ, കടം, ഗ്യാസ്, രേഖകൾ എന്നിവ സംസാരിച്ച് രേഖപ്പെടുത്തുക, രാവിലത്തെ വിവരവും അലർട്ടുകളും കാണുക.',
      'mr-IN':
        'घरचा मुनीम तुमची कुटुंब व्हॉइस खातेवही आहे: बिले, उधार, गॅस, कागदपत्रे बोलून नोंदवा, सकाळचा गोषवारा आणि देय अलर्ट पहा, एका क्लिकमध्ये भरा.',
      'gu-IN':
        'ઘરનો મુનશી તમારી પરિવાર વૉઇસ ખાતાવહી છે: બિલ, ઉધાર, ગેસ, દસ્તાવેજો બોલીને નોંધો, સવારની માહિતી અને એલર્ટ જુઓ, એક ક્લિકમાં ચૂકતે કરો.',
      'pa-IN':
        'ਘਰ ਦਾ ਮੁਨਸ਼ੀ ਤੁਹਾਡੀ ਸਾਂਝੀ ਵੌਇਸ ਵਹੀਖਾਤਾ ਹੈ: ਬਿੱਲ, ਉਧਾਰ, ਗੈਸ, ਕਾਗਜ਼ ਬੋਲ ਕੇ ਦਰਜ ਕਰੋ, ਸਵੇਰ ਦੀ ਜਾਣਕਾਰੀ ਤੇ ਅਲਰਟ ਵੇਖੋ, ਇੱਕ ਕਲਿੱਕ ਵਿੱਚ ਭੁਗਤਾਨ ਕਰੋ।',
      'bn-IN':
        'ঘরের মুন্সী আপনার পরিবারের ভয়েস হিসাব খাতা: বিল, ধার, গ্যাস, নথি বলে বা লিখে যোগ করুন, সকালের বিবরণ ও সতর্কতা দেখুন, এক ক্লিকে পরিশোধ করুন।',
      'or-IN':
        'ଘରର ମୁନ୍ସୀ ଆପଣଙ୍କ ପରିବାରର ଭଏସ୍ ଖାତା: ବିଲ୍, ଉଧାର, ଗ୍ୟାସ୍, କାଗଜପତ୍ର କହି କିମ୍ବା ଲେଖି ଯୋଡ଼ନ୍ତୁ, ସକାଳର ସୂଚନା ଓ ଆଲର୍ଟ ଦେଖନ୍ତୁ।',
    },
  },
];

const APP_HELP_INTENT_RE =
  /\b(ghar\s*ka\s*munshi|this\s+app|the\s+app|how\s+to\s+use|how\s+do\s+i|how\s+can\s+i|how\s+should\s+i|how\s+does\s+(?:this|it)\s+work|what\s+can\s+(?:you|this\s+app)\s+do|do\s+you\s+understand|can\s+you\s+understand|can\s+you\s+hear|can\s+you\s+speak|help\s+me|faq|faqs|tutorial|features|invite\s+code|family\s+code|morning\s+briefing|mark\s+paid|mark\s+settled|quick\s+settle|change\s+language|font\s+size|text\s+size|hold\s+to\s+talk|viewer\s+role|notifications?|alerts?|prior\s+reminder)\b/i;

const QUESTION_CUE_RE =
  /(?:\?|\b(?:how|what|can\s+i|could\s+i|do\s+you|can\s+you|are\s+you|does\s+(?:this|the)|where\s+(?:do|can|is|are)|explain|guide|help|tutorial|faq|faqs|tell\s+me|hello|hi|namaste|vanakkam|namaskaram|thanks|thank\s+you|kaise|kya\s+hai|samajh|ela|eppadi)\b|(?:అర్థం|వినపడు|నమస్తే|కैसे|क्या\s+है|समझ|नमस्ते|ఎలా|ఏంటి|எப்படி|என்ன|புரியு|வணக்கம்|ಹೇಗೆ|ಅರ್ಥ|എങ്ങനെ|മനസ്സില|कसे|समज|સમજ|ਕਿਵੇਂ|ਸਮਝ|কিভাবে|বুঝ|କିପରି|ବୁଝ))/iu;

export function isLikelyAppFaqQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) {
    return false;
  }
  const specificMatched = FAQ_ENTRIES.some((entry) => entry.patterns.some((p) => p.test(q)));
  if (specificMatched) {
    return true;
  }
  if (!QUESTION_CUE_RE.test(q)) {
    return false;
  }
  return APP_HELP_INTENT_RE.test(q);
}

export function getLocalizedFaqAnswer(question: string, language: string): string {
  // Prefer specific topic entries before falling back to generic 'overview'
  const specificEntries = FAQ_ENTRIES.filter((entry) => entry.id !== 'overview');
  const matched =
    specificEntries.find((entry) => entry.patterns.some((p) => p.test(question))) ??
    FAQ_ENTRIES.find((entry) => entry.id === 'overview')!;

  if (language in matched.answers) {
    return matched.answers[language as SupportedFaqLang];
  }
  return matched.answers['en-IN'];
}
