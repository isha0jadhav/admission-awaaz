// Core deterministic Voice Admission Counsellor Engine for Sunrise Institute of Technology (SIT).
// Strictly grounded in knowledgeBase.json — handles natural human introductions, combined queries,
// ASR phonetic slips, sticky multilingual flows, zero-hallucination handoffs, and privacy blocking.

import kb from '../data/knowledgeBase.json';
import { tokenize, hasAnyToken, containsPhrase } from './textUtils';
import { detectLanguage } from './languageDetector';
import {
  extractPercentage,
  extractStandaloneNumber,
  extractIncomeInLakhs,
  hasSensitiveIdDigits,
  formatRupeesSpoken,
  formatINR
} from './numberNormalizer';
import { DEMO_CALLER_LABEL } from '../utils/storage';

const INSTITUTE_DISPLAY =
  (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_INSTITUTE_NAME &&
    import.meta.env.VITE_INSTITUTE_NAME.trim()) ||
  `${kb.institute.name} (${kb.institute.shortName})`;

export const INITIAL_GREETING = {
  hinglish: `Namaste! Main ${kb.institute.shortName} ka AI admission assistant hoon. Hindi, Marathi, Hinglish ya English mein poochhiye. Zaroorat padne par aapka sawal counsellor ke liye note kar liya jayega.`,
  hindi: `नमस्ते! मैं ${kb.institute.shortName} का AI एडमिशन असिस्टेंट हूँ। हिंदी, मराठी, हिंग्लिश या इंग्लिश में पूछिए। ज़रूरत पड़ने पर आपका सवाल काउंसलर के लिए नोट कर लिया जाएगा।`,
  marathi: `नमस्कार! मी ${kb.institute.shortName} चे AI अ‍ॅडमिशन असिस्टंट आहे. हिंदी, मराठी किंवा इंग्लिशमध्ये विचारा. गरज पडल्यास तुमचा प्रश्न काउंसलरसाठी नोंदवला जाईल.`,
  english: `Namaste! Welcome to ${INSTITUTE_DISPLAY} AI admission counselling. Ask in Hindi, Marathi, Hinglish, or English. If needed, your question will be noted for a human counsellor.`
};

// Exact yes/no token sets (Unicode-safe, zero \b)
const YES_SET = new Set([
  'haan', 'han', 'ha', 'haa', 'yes', 'yeah', 'yep', 'ok', 'okay', 'sahi',
  'correct', 'right', 'bilkul', 'theek', 'thik', 'hoy', 'hoye', 'barobar',
  'bhej', 'bhejo', 'send',
  'हाँ', 'हां', 'हा', 'जी', 'सही', 'बिल्कुल', 'ठीक', 'होय', 'बरोबर', 'पाठवा', 'भेजो'
]);

const NO_SET = new Set([
  'nahi', 'nahin', 'no', 'nope', 'na', 'galat', 'wrong', 'nako', 'mat',
  'नहीं', 'नाही', 'नको', 'गलत', 'चूक'
]);

// Natural human interaction token sets
const GREETING_TOKENS = new Set([
  'hello', 'hi', 'hey', 'namaste', 'namaskar', 'namaskaar', 'hii', 'helo',
  'नमस्ते', 'नमस्कार', 'हेलो', 'हॅलो', 'हाय'
]);

const THANKS_BYE_TOKENS = new Set([
  'thanks', 'thank', 'thankyou', 'dhanyavaad', 'dhanyawad', 'shukriya', 'bye',
  'goodbye', 'alvida', 'धन्यवाद', 'शुक्रिया', 'आभारी', 'बाय', 'अलविदा'
]);

const GENERAL_ADMISSION_TOKENS = new Set([
  'enquiry', 'inquiry', 'enquire', 'inquire', 'overview', 'courses', 'branches',
  'help', 'information', 'details', 'info',
  'इन्क्वायरी', 'इंक्वायरी', 'इनक्वायरी', 'जानकारी', 'माहिती', 'ब्रांचेस', 'कोर्सेस', 'मदद'
]);

// Intent token sets (including Chrome hi-IN / mr-IN Devanagari loan words & common ASR slips)
const INTENT_TOKENS = {
  fees: new Set([
    'fee', 'fees', 'tuition', 'cost', 'paisa', 'paise', 'charge', 'charges', 'amount',
    'फीस', 'फ़ीस', 'फी', 'फिस', 'फीज', 'ट्यूशन', 'शुल्क', 'पैसे', 'पैसा', 'चार्ज', 'चार्जेस', 'खर्च'
  ]),
  hostel: new Set([
    'hostel', 'hostil', 'ostel', 'mess', 'dorm', 'room', 'accommodation', 'stay', 'rehna',
    'हॉस्टल', 'हॉस्टेल', 'होस्टल', 'हॉस्टिल', 'स्टिल', 'होटल', 'मेस', 'रूम', 'कमरा', 'वसतिगृह'
  ]),
  cutoff: new Set([
    'cutoff', 'cutoffs', 'percentile', 'rank', 'merit',
    'कटऑफ', 'कटऑफ़', 'परसेंटाइल', 'रैंक', 'मेरिट'
  ]),
  eligibility: new Set([
    'eligible', 'eligibility', 'criteria', 'qualified', 'qualify', 'marks',
    'percent', 'percentage', 'cet', 'jee', 'pcm',
    'एलिजिबिलिटी', 'इलिजिबिलिटी', 'एलिजिबल', 'पात्र', 'पात्रता', 'योग्य', 'योग्यता',
    'मार्क्स', 'परसेंट', 'प्रतिशत', 'टक्के', 'सीईटी', 'जेईई'
  ]),
  scholarship: new Set([
    'scholarship', 'scholarships', 'waiver', 'freeship', 'concession', 'income', 'discount',
    'स्कॉलरशिप', 'स्कॉलरशीप', 'कोलरशिप', 'शिष्यवृत्ती', 'छूट', 'सवलत', 'वेवर', 'इनकम', 'आय', 'उत्पन्न'
  ]),
  documents: new Set([
    'document', 'documents', 'doc', 'docs', 'paper', 'papers', 'certificate', 'certificates',
    'marksheet', 'marksheets', 'checklist',
    'डॉक्यूमेंट', 'डॉक्यूमेंट्स', 'डाक्यूमेंट्स', 'डॉक्युमेंट', 'कागदपत्रे', 'कागदपत्र',
    'दस्तावेज', 'दस्तावेज़', 'मार्कशीट', 'सर्टिफिकेट'
  ]),
  deadlines: new Set([
    'deadline', 'deadlines', 'date', 'dates', 'schedule', 'tarikh', 'orientation',
    'डेडलाइन', 'तारीख', 'शेड्यूल', 'अंतिम'
  ]),
  academics: new Set([
    'academics', 'academic', 'syllabus', 'curriculum', 'subjects', 'subject', 'labs', 'lab',
    'faculty', 'semester', 'semesters', 'padhai', 'study', 'studies', 'electives',
    'अकॅडेमिक्स', 'एकेडमिक्स', 'सिलेबस', 'पढ़ाई', 'पढाई', 'सब्जेक्ट',
    'लैब', 'लैब्स', 'अभ्यासक्रम', 'विषय', 'शिक्षण'
  ]),
  placements: new Set([
    'placement', 'placements', 'package', 'salary', 'lpa', 'recruiters', 'recruiter',
    'companies', 'company', 'job', 'jobs', 'placed',
    'प्लेसमेंट', 'प्लेसमेंट्स', 'प्लेसमेन्ट', 'प्रेसमेंट', 'पैकेज', 'पॅकेज',
    'सैलरी', 'जॉब', 'कंपनी', 'कंपनियां', 'रिक्रूटर', 'नोकरी'
  ]),
  admission_process: new Set([
    'process', 'steps', 'step', 'procedure', 'apply', 'application',
    'प्रोसेस', 'प्रक्रिया', 'स्टेप्स', 'अप्लाई', 'दाखिला', 'प्रवेश'
  ]),
  refund_payment: new Set([
    'refund', 'cancel', 'cancellation', 'payment', 'pay', 'upi', 'installment',
    'installments', 'instalment', 'instalments', 'dd', 'banking',
    'रिफंड', 'रिफ़ंड', 'रीफंड', 'कैंसल', 'कैंसिल', 'पेमेंट', 'किस्त', 'किश्त',
    'इंस्टॉलमेंट', 'यूपीआई', 'परतावा', 'रद्द'
  ]),
  visit_contact: new Set([
    'visit', 'campus', 'timing', 'timings', 'hours', 'office', 'contact', 'ragging',
    'antiragging', 'safe', 'safety',
    'विजिट', 'विझिट', 'कैंपस', 'टाइमिंग', 'ऑफिस', 'कॉन्टैक्ट', 'रैगिंग', 'भेट', 'वेळ'
  ]),
  compare_branches: new Set([
    'compare', 'comparison', 'difference', 'versus', 'vs', 'better', 'best',
    'कंपेयर', 'तुलना', 'फर्क', 'अंतर', 'डिफरेंस'
  ]),
  callback: new Set([
    'counsellor', 'counselor', 'human', 'person', 'staff', 'callback', 'agent',
    'काउंसलर', 'काउन्सलर', 'इंसान'
  ]),
  whatsapp: new Set(['whatsapp', 'summary', 'व्हाट्सएप', 'व्हॉट्सअ‍ॅप']),
  out_of_scope: new Set([
    'bus', 'buses', 'route', 'routes', 'transport', 'shuttle', 'donation', 'canteen',
    'uniform', 'diploma', 'lateral', 'foreign', 'exchange',
    'बस', 'रूट', 'ट्रांसपोर्ट', 'डोनेशन', 'कैंटीन', 'यूनिफॉर्म', 'डिप्लोमा'
  ])
};

const CATEGORY_MAP = [
  { key: 'OBC', tokens: new Set(['obc', 'ओबीसी']) },
  { key: 'EWS', tokens: new Set(['ews', 'ईडब्ल्यूएस', 'इडब्ल्यूएस']) },
  { key: 'SC', tokens: new Set(['sc', 'एससी']) },
  { key: 'ST', tokens: new Set(['st', 'एसटी']) },
  { key: 'Open', tokens: new Set(['open', 'general', 'gen', 'ओपन', 'जनरल']) }
];

const EXAM_MAP = [
  { key: 'MHT-CET', tokens: new Set(['cet', 'mhtcet', 'mht', 'सीईटी', 'एमएचटीसीईटी', 'एमएचटी']) },
  { key: 'JEE Main', tokens: new Set(['jee', 'जेईई', 'जीईई']) }
];

const NON_NAME_WORDS = new Set([
  'calling', 'talking', 'speaking', 'here', 'asking', 'looking', 'interested',
  'student', 'parent', 'from', 'eligible', 'baat', 'bol', 'admission', 'enquiry',
  'एडमिशन', 'बात', 'बोल', 'स्टूडेंट', 'कॉल'
]);

export function createInitialSessionState(lang = 'hinglish', demoCallerId = '+91 98••• ••209') {
  return {
    language: lang,
    demoCallerId,
    callerName: null,
    slots: {
      course: null,
      percentage: null,
      category: null,
      examGiven: null,
      incomeLakhs: null
    },
    confirmedMarksCategory: false,
    pendingAction: null,
    pendingIntent: null,
    lowConfidenceCandidate: null,
    consecutiveMisses: 0
  };
}

function t(lang, dict) {
  return dict[lang] || dict.hinglish;
}

function formatNameGreeting(name, lang) {
  if (!name) return '';
  if (lang === 'hindi' || lang === 'marathi') return ` ${name} जी`;
  return ` ${name}`;
}

function extractCallerName(rawText) {
  if (!rawText) return null;
  const patterns = [
    /(?:मेरा\s+नाम|माझं\s+नाव|माझे\s+नाव)\s+([^\s,.!?।]{2,20})/i,
    /(?:mera\s+naam|majha\s+naav|majhe\s+naav)\s+([a-zA-Z]{2,20})/i,
    /(?:my\s+name\s+is|this\s+is)\s+([a-zA-Z]{2,20})/i,
    /(?:^|[\s,.!?])(?:i\s+am|i'm)\s+([a-zA-Z]{2,20})/i,
    /(?:मैं|मी)\s+([^\s,.!?।]{2,20})\s+(?:बोल|बात)/i,
    /(?:main|mi)\s+([a-zA-Z]{2,20})\s+(?:bol|baat)/i
  ];

  for (const pat of patterns) {
    const m = rawText.match(pat);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!NON_NAME_WORDS.has(candidate.toLowerCase())) {
        if (/^[a-zA-Z]+$/.test(candidate)) {
          return candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase();
        }
        return candidate;
      }
    }
  }
  return null;
}

function matchCourse(rawText, tokens) {
  const tokenSet = new Set(tokens);
  for (const [id, course] of Object.entries(kb.courses)) {
    for (const syn of course.synonyms) {
      const synTokens = tokenize(syn);
      if (synTokens.length === 1) {
        if (tokenSet.has(synTokens[0])) return id;
      } else if (synTokens.length > 1) {
        if (containsPhrase(rawText, [syn])) return id;
      }
    }
  }
  return null;
}

function matchCategory(tokens) {
  const tokenSet = new Set(tokens);
  for (const item of CATEGORY_MAP) {
    for (const kw of item.tokens) {
      if (tokenSet.has(kw)) return item.key;
    }
  }
  return null;
}

function matchExam(tokens) {
  const tokenSet = new Set(tokens);
  for (const item of EXAM_MAP) {
    for (const kw of item.tokens) {
      if (tokenSet.has(kw)) return item.key;
    }
  }
  return null;
}

function isAffirmative(tokens) {
  return hasAnyToken(tokens, YES_SET);
}

function isNegative(tokens) {
  return hasAnyToken(tokens, NO_SET);
}

function detectIntents(rawText, tokens) {
  const intents = new Set();

  for (const [name, wordSet] of Object.entries(INTENT_TOKENS)) {
    if (hasAnyToken(tokens, wordSet)) {
      intents.add(name);
    }
  }

  // Multi-word phrase detection (Unicode-safe, zero \b)
  if (containsPhrase(rawText, ['cut off', 'कट ऑफ', 'कट ऑफ़'])) {
    intents.add('cutoff');
  }
  if (containsPhrase(rawText, ['last date', 'kab tak', 'अंतिम तारीख', 'लास्ट डेट'])) {
    intents.add('deadlines');
  }
  if (containsPhrase(rawText, ['management quota', 'seat availability', 'seats available today', 'kitni seat bachi', 'aaj kitni seat', 'आज कितनी सीट', 'मॅनेजमेंट कोटा', 'मैनेजमेंट कोटा', 'bus route', 'बस रूट', 'direct second year'])) {
    intents.add('out_of_scope');
  }
  if (containsPhrase(rawText, ['placement guarantee', '100 percent placement', '100% placement', 'प्लेसमेंट गारंटी'])) {
    intents.add('placement_guarantee');
    intents.add('placements');
  }
  if (containsPhrase(rawText, ['anti ragging', 'anti-ragging', 'campus visit', 'office hours', 'कॅम्पस व्हिजिट'])) {
    intents.add('visit_contact');
  }
  if (containsPhrase(rawText, ['admission process', 'how to apply', 'admission kaise', 'kaise apply', 'एडमिशन कैसे', 'प्रवेश प्रक्रिया'])) {
    intents.add('admission_process');
  }
  if (containsPhrase(rawText, ['talk to counsellor', 'talk to a counsellor', 'request callback', 'call back', 'counsellor se baat', 'काउंसलर से बात'])) {
    intents.add('callback');
  }
  if (containsPhrase(rawText, ['all branches', 'compare branches', 'computer vs it', 'it vs computer', 'computer or it', 'sabhi branch', 'which branches', 'kaunsi branch', 'कौनसी ब्रांच'])) {
    intents.add('compare_branches');
  }
  if (containsPhrase(rawText, ['kya padhai', 'kya padhate', 'course structure', 'branch highlights', 'syllabus kya'])) {
    intents.add('academics');
  }

  // Natural conversation / greeting / general enquiry / thanks / farewell
  if (
    hasAnyToken(tokens, GREETING_TOKENS) ||
    containsPhrase(rawText, ['good morning', 'good afternoon', 'good evening', 'how are you', 'kaise ho', 'kaisi ho', 'who are you', 'aap kaun', 'मेरा नाम', 'माझं नाव', 'माझे नाव', 'my name is', 'mera naam'])
  ) {
    intents.add('greeting');
  }

  if (
    hasAnyToken(tokens, GENERAL_ADMISSION_TOKENS) ||
    containsPhrase(rawText, [
      'admission enquiry', 'admission inquiry', 'एडमिशन इन्क्वायरी', 'एडमिशन इंक्वायरी',
      'admission ke baare', 'एडमिशन के बारे', 'admission lena', 'एडमिशन लेना',
      'प्रवेश माहिती', 'प्रवेश घ्यायचा', 'tell me about college', 'college ke baare',
      'what can you do', 'kya bata sakte', 'बात कर रही', 'बात कर रहा', 'talking for admission',
      'calling for admission'
    ])
  ) {
    intents.add('general_enquiry');
  }

  if (
    hasAnyToken(tokens, THANKS_BYE_TOKENS) ||
    containsPhrase(rawText, ['thank you', 'bas itna hi', 'nothing else', 'that is all', 'thats all', 'बस इतना ही', 'अजून काही नाही'])
  ) {
    intents.add('thanks_bye');
  }

  return intents;
}

function buildWhatsAppPayload(slots) {
  const course = slots.course ? kb.courses[slots.course] : kb.courses.computer;
  const hasWaiver = slots.incomeLakhs !== null && slots.incomeLakhs < 2.5;
  const effectiveTuition = hasWaiver
    ? Math.round(course.annualTuition / 2)
    : course.annualTuition;

  return {
    institute: INSTITUTE_DISPLAY,
    branch: course.displayName,
    tuitionFee: hasWaiver
      ? `${formatINR(effectiveTuition)} / year (after 50% SIT waiver; standard ${formatINR(course.annualTuition)})`
      : `${formatINR(course.annualTuition)} / year`,
    hostelFee: `${formatINR(kb.hostel.annualFee)} / year (mess included, 2 instalments)`,
    totalWithHostel: `${formatINR(effectiveTuition + kb.hostel.annualFee)} / year`,
    category: slots.category || 'Open (50% PCM) / OBC, SC, ST, EWS (45% PCM)',
    scholarship: hasWaiver
      ? '50% SIT institutional tuition waiver (income under ₹2.5 lakh)'
      : '50% SIT waiver if income < ₹2.5 lakh; check official govt portal for govt schemes',
    documents: kb.documents,
    deadlines: [
      `Application: ${kb.deadlines.application}`,
      `Document Verification: ${kb.deadlines.documentVerification}`,
      `Fee Payment: ${kb.deadlines.feePayment}`,
      `Orientation: ${kb.deadlines.orientation}`
    ],
    sourceTag: kb.institute.sourceTag
  };
}

function makeTicket(state, question, reason) {
  return {
    id: `CB-${Date.now().toString().slice(-4)}`,
    callerId: state.demoCallerId,
    callerLabel: DEMO_CALLER_LABEL,
    question,
    reason,
    language: state.language,
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    slots: {
      course: state.slots.course,
      percentage: state.slots.percentage,
      category: state.slots.category
    },
    resolved: false,
    isDemo: false
  };
}

function buildHandoffResponse(state, question, reason) {
  const lang = state.language;
  const ticket = makeTicket(state, question, reason);

  const spokenText =
    reason === 'Caller asked for a human'
      ? t(lang, {
          hinglish: 'Bilkul, aapka request human counsellor ke liye note kar liya hai. Agle working day subah 10 se shaam 6 ke beech isi number par call aayega. Aur kuch poochhna hai?',
          hindi: 'बिल्कुल, आपका अनुरोध काउंसलर के लिए नोट कर लिया गया है। अगले कार्य दिवस सुबह 10 से शाम 6 के बीच इसी नंबर पर कॉल आएगा। क्या कुछ और पूछना है?',
          marathi: 'नक्कीच, तुमची विनंती काउंसलरसाठी नोंदवली आहे. पुढील कामाच्या दिवशी सकाळी 10 ते संध्याकाळी 6 दरम्यान याच नंबरवर कॉल येईल. अजून काही विचारायचे आहे का?',
          english: "Certainly. I've noted your request for a counsellor, who will call you back on this same number next working day between 10 AM and 6 PM. Anything else?"
        })
      : t(lang, {
          hinglish: 'Is baare mein verified jaankari sheet mein nahi hai, isliye andaaza nahi lagaya ja sakta. Aapka sawal counsellor ke liye note kar liya hai; agle working day subah 10 se shaam 6 ke beech isi number par call aayega. Aur kuch poochhna hai?',
          hindi: 'इस बारे में सत्यापित जानकारी शीट में नहीं है, इसलिए अंदाज़ा नहीं लगाया जा सकता। आपका सवाल काउंसलर के लिए नोट कर लिया गया है; अगले कार्य दिवस सुबह 10 से शाम 6 के बीच इसी नंबर पर कॉल आएगा। क्या कुछ और पूछना है?',
          marathi: 'याबद्दल सत्यापित माहिती शीटमध्ये नाही, त्यामुळे अंदाज लावला जाणार नाही. तुमचा प्रश्न काउंसलरसाठी नोंदवला आहे; पुढील कामाच्या दिवशी सकाळी 10 ते संध्याकाळी 6 दरम्यान याच नंबरवर कॉल येईल. अजून काही विचारायचे आहे का?',
          english: "I don't have verified details on this, so I won't guess. I've noted your question for a counsellor, who will call you back on this same number next working day between 10 AM and 6 PM. Anything else?"
        });

  return {
    nextState: state,
    topic: 'handoff',
    countAsEnquiry: true,
    aiResolved: false,
    newCallback: ticket,
    spokenText,
    card: {
      title: `Counsellor Callback Logged (${ticket.id})`,
      sourceTag: reason,
      isDemoData: true,
      highlights: [
        { label: 'Caller ID', value: `${ticket.callerId} (demo caller ID)` },
        { label: 'Reason', value: reason },
        { label: 'Question Logged', value: question },
        { label: 'Callback Window', value: 'Next working day, 10 AM – 6 PM on same number' }
      ]
    }
  };
}

export function createAudioUnclearCallback(prevState) {
  const state = { ...prevState, slots: { ...prevState.slots } };
  const ticket = makeTicket(
    state,
    'Audio unclear after consecutive voice recognition attempts.',
    'Audio unclear'
  );
  const lang = state.language;
  return {
    nextState: state,
    topic: 'handoff',
    countAsEnquiry: true,
    aiResolved: false,
    newCallback: ticket,
    spokenText: t(lang, {
      hinglish: 'Aapka callback request note kar liya hai. Counsellor agle working day subah 10 se shaam 6 ke beech isi number par call karenge.',
      hindi: 'आपका कॉलबैक अनुरोध नोट कर लिया गया है। काउंसलर अगले कार्य दिवस सुबह 10 से शाम 6 के बीच इसी नंबर पर कॉल करेंगे।',
      marathi: 'तुमची कॉलबॅक विनंती नोंदवली आहे. काउंसलर पुढील कामाच्या दिवशी सकाळी 10 ते संध्याकाळी 6 दरम्यान याच नंबरवर कॉल करतील.',
      english: 'Your callback request has been noted. A counsellor will call you back on this same number next working day between 10 AM and 6 PM.'
    }),
    card: {
      title: `Callback Logged (${ticket.id})`,
      sourceTag: 'Audio unclear',
      isDemoData: true,
      highlights: [
        { label: 'Caller ID', value: `${ticket.callerId} (demo caller ID)` },
        { label: 'Reason', value: 'Audio unclear' },
        { label: 'Callback Window', value: 'Next working day, 10 AM – 6 PM on same number' }
      ]
    }
  };
}

export function processCallerTurn(rawInput, prevState, options = {}) {
  const { confidence = 0.95, simulatedNoise = false } = options;
  const text = (rawInput || '').trim();
  const state = {
    ...prevState,
    slots: { ...prevState.slots }
  };

  // 1. Simulated heavy noise or empty silence
  if (!text || simulatedNoise) {
    const misses = state.consecutiveMisses + 1;
    state.consecutiveMisses = misses;
    const lang = state.language;

    if (misses >= 2) {
      return {
        nextState: state,
        topic: 'noise',
        countAsEnquiry: false,
        aiResolved: false,
        stopAutoListen: true,
        showTextFallback: true,
        offerCallback: true,
        spokenText: t(lang, {
          hinglish: 'Aawaz do baar saaf nahi aayi. Auto-listening rok di hai — aap neeche type kar sakte hain ya Request callback button daba sakte hain.',
          hindi: 'आवाज़ दो बार साफ नहीं आई। आप नीचे टाइप कर सकते हैं या कॉलबैक रिक्वेस्ट कर सकते हैं।',
          marathi: 'आवाज दोनदा स्पष्ट आला नाही. तुम्ही खाली टाइप करू शकता किंवा कॉलबॅक विनंती करू शकता.',
          english: 'Audio was unclear twice. Auto-listening is paused — please type below or tap Request callback.'
        }),
        card: {
          title: 'Audio Unclear — Fallback Ready',
          sourceTag: 'Noise Recovery',
          isDemoData: true,
          highlights: [
            { label: 'Status', value: '2 consecutive unclear / silent voice attempts' },
            { label: 'Next Step', value: 'Type your question below or tap Request callback' }
          ]
        }
      };
    }

    return {
      nextState: state,
      topic: 'noise',
      countAsEnquiry: false,
      aiResolved: false,
      spokenText: t(lang, {
        hinglish: 'Aawaz saaf nahi aa rahi, kripya dobara boliye.',
        hindi: 'आवाज़ साफ नहीं आ रही, कृपया दोबारा बोलिए।',
        marathi: 'आवाज स्पष्ट येत नाही, कृपया पुन्हा बोला.',
        english: 'Audio is not clear. Please say that again.'
      }),
      card: {
        title: 'Listening Again',
        sourceTag: 'Noise Guard',
        isDemoData: true,
        highlights: [
          { label: 'Status', value: 'Attempt 1 of 2 before showing typing & callback options' },
          { label: 'Tip', value: 'Speak clearly near the mic or turn off Simulate noisy audio' }
        ]
      }
    };
  }

  // 2. Privacy Guard FIRST — never store Aadhaar numbers or OTPs anywhere
  if (hasSensitiveIdDigits(text)) {
    const lang = state.language;
    return {
      nextState: state,
      topic: 'privacy',
      countAsEnquiry: false,
      aiResolved: true,
      blockedSensitive: true,
      spokenText: t(lang, {
        hinglish: 'Kripya call par apna Aadhaar number ya OTP mat batayein. Hum kabhi Aadhaar number, OTP ya phone number nahi maangte, aur yeh details store nahi ki gayi hain. Admission ke baare mein kya jaanna hai?',
        hindi: 'कृपया कॉल पर अपना आधार नंबर या ओटीपी मत बताइए। हम कभी आधार नंबर, ओटीपी या फोन नंबर नहीं मांगते, और यह जानकारी सेव नहीं की गई है।',
        marathi: 'कृपया कॉलवर तुमचा आधार क्रमांक किंवा ओटीपी सांगू नका. आम्ही कधीही आधार क्रमांक, ओटीपी किंवा फोन नंबर मागत नाही, आणि ही माहिती सेव्ह केलेली नाही.',
        english: 'Please do not share your Aadhaar number or OTP. We never ask for Aadhaar numbers, OTPs, or phone numbers, and nothing was stored. How else can I help with admissions?'
      }),
      card: {
        title: 'Privacy Guard Active — Nothing Stored',
        sourceTag: 'Zero-Storage Safety Policy',
        isDemoData: true,
        highlights: [
          { label: 'Action Taken', value: 'Sensitive 12-digit ID or OTP blocked before storage' },
          { label: 'Policy', value: 'Admission Awaaz never collects Aadhaar numbers, OTPs, or phone numbers' }
        ]
      }
    };
  }

  // 3. Sticky language detection
  const detectedLang = detectLanguage(text, state.language);
  state.language = detectedLang;
  const tokens = tokenize(text);

  // Capture caller name warmly if volunteered
  const maybeName = extractCallerName(text);
  if (maybeName) {
    state.callerName = maybeName;
  }

  // 4. Low confidence (< 0.7) read-back guard
  if (confidence < 0.7 && state.pendingAction !== 'confirm_low_confidence') {
    const misses = state.consecutiveMisses + 1;
    state.consecutiveMisses = misses;
    if (misses >= 2) {
      return {
        nextState: state,
        topic: 'noise',
        countAsEnquiry: false,
        aiResolved: false,
        stopAutoListen: true,
        showTextFallback: true,
        offerCallback: true,
        spokenText: t(detectedLang, {
          hinglish: 'Do baar theek se sunai nahi diya. Kripya neeche type karein ya Request callback dabayein.',
          hindi: 'दो बार ठीक से सुनाई नहीं दिया। कृपया नीचे टाइप करें या कॉलबैक रिक्वेस्ट करें।',
          marathi: 'दोनदा नीट ऐकू आले नाही. कृपया खाली टाइप करा किंवा कॉलबॅक विनंती करा.',
          english: 'I missed that twice. Please type your question below or tap Request callback.'
        })
      };
    }

    state.pendingAction = 'confirm_low_confidence';
    state.lowConfidenceCandidate = text;
    return {
      nextState: state,
      topic: 'clarification',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(detectedLang, {
        hinglish: `Kya aapne "${text}" kaha? Haan ya nahi boliye.`,
        hindi: `क्या आपने "${text}" कहा? हाँ या नहीं बोलिए।`,
        marathi: `तुम्ही "${text}" म्हणालात का? होय किंवा नाही बोला.`,
        english: `Did you say "${text}"? Please say yes or no.`
      }),
      card: {
        title: 'Confirming What Was Heard',
        sourceTag: 'Voice Clarification',
        isDemoData: true,
        highlights: [{ label: 'Heard', value: text }]
      }
    };
  }

  state.consecutiveMisses = 0;

  if (state.pendingAction === 'confirm_low_confidence') {
    const candidate = state.lowConfidenceCandidate;
    state.pendingAction = null;
    state.lowConfidenceCandidate = null;
    if (isAffirmative(tokens) && candidate) {
      return processCallerTurn(candidate, state, { confidence: 0.99 });
    }
    return {
      nextState: state,
      topic: 'clarification',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(detectedLang, {
        hinglish: 'Theek hai, kripya apna sawal dobara boliye.',
        hindi: 'ठीक है, कृपया अपना सवाल दोबारा बोलिए।',
        marathi: 'ठीक आहे, कृपया तुमचा प्रश्न पुन्हा सांगा.',
        english: 'Okay, please repeat your question.'
      })
    };
  }

  // 5. Extract entities & detect intents
  const foundCourse = matchCourse(text, tokens);
  const foundCategory = matchCategory(tokens);
  const foundExam = matchExam(tokens);
  const foundIncome = extractIncomeInLakhs(text);
  let foundPct = extractPercentage(text);
  if (
    foundPct === null &&
    (state.pendingAction === 'ask_percentage' || state.pendingAction === 'confirm_marks_category')
  ) {
    foundPct = extractStandaloneNumber(text);
  }

  const intents = detectIntents(text, tokens);
  const affirmative = isAffirmative(tokens);
  const negative = isNegative(tokens);

  const hasDomainIntent = [
    'fees', 'hostel', 'cutoff', 'eligibility', 'scholarship', 'documents',
    'deadlines', 'academics', 'placements', 'admission_process', 'refund_payment',
    'visit_contact', 'compare_branches', 'callback', 'out_of_scope'
  ].some((k) => intents.has(k));

  // 6. Handle WhatsApp confirmation ("haan" / "हाँ" / "होय" / "yes")
  if (state.pendingAction === 'confirm_whatsapp') {
    const hasNewTopic =
      Boolean(foundCourse) ||
      Boolean(foundCategory) ||
      foundPct !== null ||
      foundIncome !== null ||
      hasDomainIntent;

    if (affirmative && !hasNewTopic) {
      state.pendingAction = null;
      const whatsapp = buildWhatsAppPayload(state.slots);
      return {
        nextState: state,
        topic: 'whatsapp',
        countAsEnquiry: false,
        aiResolved: true,
        openWhatsApp: whatsapp,
        spokenText: t(detectedLang, {
          hinglish: 'WhatsApp summary preview screen par khol diya hai. Ismein fees, documents aur deadlines hain. Aur kuch poochhna hai?',
          hindi: 'व्हाट्सएप समरी प्रीव्यू स्क्रीन पर खोल दिया गया है। इसमें फीस, दस्तावेज़ और तारीखें हैं। क्या कुछ और पूछना है?',
          marathi: 'व्हॉट्सअ‍ॅप समरी प्रीव्ह्यू स्क्रीनवर उघडला आहे. यात फी, कागदपत्रे आणि तारखा आहेत. अजून काही विचारायचे आहे का?',
          english: 'Your WhatsApp summary preview is open on screen with fees, documents, and deadlines. Would you like to ask anything else?'
        }),
        card: {
          title: 'WhatsApp Summary Ready',
          sourceTag: kb.institute.sourceTag,
          isDemoData: true,
          highlights: [
            { label: 'Branch', value: whatsapp.branch },
            { label: 'Tuition Fee', value: whatsapp.tuitionFee },
            { label: 'Total with Hostel', value: whatsapp.totalWithHostel },
            { label: 'Application Deadline', value: kb.deadlines.application }
          ]
        }
      };
    }

    if (negative && !hasNewTopic) {
      state.pendingAction = null;
      return {
        nextState: state,
        topic: 'closing',
        countAsEnquiry: false,
        aiResolved: true,
        spokenText: t(detectedLang, {
          hinglish: 'Theek hai! Aur koi sawal ho toh poochhiye, ya call end kar sakte hain.',
          hindi: 'ठीक है! कोई और सवाल हो तो पूछिए, या कॉल समाप्त कर सकते हैं।',
          marathi: 'ठीक आहे! अजून काही प्रश्न असल्यास विचारा, किंवा कॉल समाप्त करू शकता.',
          english: 'No problem! Ask anything else you need, or feel free to end the call.'
        })
      };
    }

    state.pendingAction = null;
  }

  // Update slots carefully (preserving already confirmed slots)
  let slotUpdated = false;
  let correctedOnlyMarksOrCat = false;

  if (foundCourse) {
    state.slots.course = foundCourse;
    slotUpdated = true;
  }
  if (foundCategory) {
    if (state.slots.category && state.slots.category !== foundCategory) {
      correctedOnlyMarksOrCat = true;
    }
    state.slots.category = foundCategory;
    slotUpdated = true;
  }
  if (foundPct !== null) {
    if (state.slots.percentage !== null && state.slots.percentage !== foundPct) {
      correctedOnlyMarksOrCat = true;
    }
    state.slots.percentage = foundPct;
    slotUpdated = true;
  }
  if (foundExam) {
    state.slots.examGiven = foundExam;
    slotUpdated = true;
  }
  if (foundIncome !== null) {
    state.slots.incomeLakhs = foundIncome;
    slotUpdated = true;
  }

  // 7. Handle marks & category read-back confirmation
  if (state.pendingAction === 'confirm_marks_category') {
    if (slotUpdated) {
      state.confirmedMarksCategory = true;
      state.pendingAction = null;
      return evaluateEligibility(state, true);
    }
    if (affirmative) {
      state.confirmedMarksCategory = true;
      state.pendingAction = null;
      return evaluateEligibility(state, false);
    }
    if (negative) {
      state.pendingAction = 'ask_percentage';
      return {
        nextState: state,
        topic: 'eligibility',
        countAsEnquiry: false,
        aiResolved: true,
        spokenText: t(detectedLang, {
          hinglish: 'Koi baat nahi, apna sahi 12th percentage aur category batayein.',
          hindi: 'कोई बात नहीं, अपना सही 12वीं का प्रतिशत और कैटेगरी बताइए।',
          marathi: 'काही हरकत नाही, तुमचे बरोबर 12वीचे टक्के आणि कॅटेगरी सांगा.',
          english: 'No problem, please tell me your correct 12th percentage and category.'
        })
      };
    }
  }

  // 8. Standalone correction AFTER eligibility was already computed ("Nahi, 78 percent hai")
  const nonEligibilityIntents = Array.from(intents).filter(
    (i) => i !== 'eligibility' && i !== 'whatsapp' && i !== 'greeting'
  );
  if (
    correctedOnlyMarksOrCat &&
    nonEligibilityIntents.length === 0 &&
    state.slots.percentage !== null &&
    state.slots.category
  ) {
    state.confirmedMarksCategory = true;
    state.pendingAction = null;
    return evaluateEligibility(state, true);
  }

  // 9. Explicit human request or out-of-scope topic -> immediate callback ticket (no phone prompt)
  if (intents.has('callback')) {
    return buildHandoffResponse(state, text, 'Caller asked for a human');
  }

  if (intents.has('out_of_scope') && !intents.has('placements')) {
    return buildHandoffResponse(state, text, 'Outside verified sheet');
  }

  // 10. Resume pending slot-filling flow cleanly
  if (state.pendingIntent && state.pendingAction) {
    const askedForExam = state.pendingAction === 'ask_exam';
    if (askedForExam) {
      if (foundExam) {
        state.slots.examGiven = foundExam;
        slotUpdated = true;
      } else if (affirmative) {
        state.slots.examGiven = 'MHT-CET';
        slotUpdated = true;
      } else if (negative) {
        state.slots.examGiven = false;
        slotUpdated = true;
      }
    }

    const pivoted =
      intents.has('placements') ||
      intents.has('academics') ||
      intents.has('refund_payment') ||
      intents.has('documents') ||
      intents.has('deadlines') ||
      intents.has('visit_contact') ||
      intents.has('compare_branches') ||
      intents.has('admission_process');

    if (slotUpdated && !pivoted) {
      const resume = state.pendingIntent;
      state.pendingAction = null;
      if (resume === 'fees') return handleFeesAndHostel(state, false);
      if (resume === 'fees_cutoff') return handleFeesAndCutoff(state);
      if (resume === 'cutoff') return handleCutoffOnly(state);
      if (resume === 'eligibility') return handleEligibilityFlow(state);
      if (resume === 'scholarship') return handleScholarshipFlow(state);
      if (resume === 'fees_scholarship') return handleFeesAndScholarship(state);
    }
  }

  // 11. Direct WhatsApp request
  if (intents.has('whatsapp') && !hasDomainIntent) {
    const whatsapp = buildWhatsAppPayload(state.slots);
    return {
      nextState: state,
      topic: 'whatsapp',
      countAsEnquiry: false,
      aiResolved: true,
      openWhatsApp: whatsapp,
      spokenText: t(detectedLang, {
        hinglish: 'WhatsApp summary preview screen par khol diya hai. Aur kuch poochhna hai?',
        hindi: 'व्हाट्सएप समरी प्रीव्यू स्क्रीन पर खोल दिया गया है। क्या कुछ और पूछना है?',
        marathi: 'व्हॉट्सअ‍ॅप समरी प्रीव्ह्यू स्क्रीनवर उघडला आहे. अजून काही विचारायचे आहे का?',
        english: 'I have opened your WhatsApp summary preview on screen. Anything else?'
      })
    };
  }

  // 12. Natural Human Interactions (Greetings, Introductions like "Mera naam Isha hai...", General Enquiry, Thanks/Bye)
  if (intents.has('thanks_bye') && !hasDomainIntent) {
    return handleThanksOrBye(state);
  }

  if ((intents.has('greeting') || intents.has('general_enquiry') || maybeName) && !hasDomainIntent) {
    return handleGreetingOrGeneralEnquiry(state);
  }

  // 13. Domain Intent Routing
  if (intents.has('compare_branches')) {
    return handleCompareBranches(state);
  }

  if (intents.has('placements')) {
    return handlePlacements(state, intents.has('placement_guarantee'), text);
  }

  if (intents.has('refund_payment')) {
    return handleRefundAndPayment(state);
  }

  if (intents.has('academics')) {
    return handleAcademics(state);
  }

  if (intents.has('visit_contact')) {
    return handleVisitAndContact(state);
  }

  if (intents.has('admission_process')) {
    return handleAdmissionProcess(state);
  }

  if (intents.has('documents') || intents.has('deadlines')) {
    return handleDocumentsAndDeadlines(state, intents.has('documents'), intents.has('deadlines'));
  }

  // Combined Fees + Scholarship (e.g. Marathi IT fees & scholarship)
  if (intents.has('fees') && intents.has('scholarship')) {
    state.pendingIntent = 'fees_scholarship';
    return handleFeesAndScholarship(state);
  }

  // Combined Fees + Cutoff (e.g. "कितनी फीस और कितना कटऑफ है?")
  if (intents.has('fees') && intents.has('cutoff')) {
    state.pendingIntent = 'fees_cutoff';
    return handleFeesAndCutoff(state);
  }

  // Standalone Cutoff query
  if (intents.has('cutoff') && !intents.has('eligibility')) {
    state.pendingIntent = 'cutoff';
    return handleCutoffOnly(state);
  }

  if (intents.has('scholarship')) {
    state.pendingIntent = 'scholarship';
    return handleScholarshipFlow(state);
  }

  if (intents.has('eligibility')) {
    state.pendingIntent = 'eligibility';
    return handleEligibilityFlow(state);
  }

  // Hostel-only (also catches ASR slip "स्टिल कैसा है?" -> hostel)
  if (intents.has('hostel') && !foundCourse) {
    const wasAsrSlip = hasAnyToken(tokens, new Set(['स्टिल', 'होटल', 'hostil', 'ostel']));
    return handleHostelOnly(state, wasAsrSlip);
  }

  if (intents.has('fees') || intents.has('hostel')) {
    state.pendingIntent = 'fees';
    return handleFeesAndHostel(state, intents.has('hostel'));
  }

  // If caller just named a branch without a verb (e.g. "Computer")
  if (foundCourse && !hasDomainIntent) {
    return handleFeesAndCutoff(state);
  }

  // Standalone marks given with no active question
  if (slotUpdated && state.slots.percentage !== null) {
    state.pendingIntent = 'eligibility';
    return handleEligibilityFlow(state);
  }

  // Short ambiguous/garbled utterance (<= 3 words) -> clarify politely instead of logging junk tickets
  if (tokens.length <= 3) {
    return {
      nextState: state,
      topic: 'clarification',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(detectedLang, {
        hinglish: 'Maaf kijiye, yeh clear samajh nahi aaya. Aap fees, hostel, cutoff, eligibility, scholarship, placement ya documents mein se kiske baare mein jaanna chahte hain?',
        hindi: 'माफ़ कीजिए, यह स्पष्ट समझ नहीं आया। आप फीस, हॉस्टल, कटऑफ, एलिजिबिलिटी, स्कॉलरशिप, प्लेसमेंट या डॉक्यूमेंट्स में से किसके बारे में जानना चाहते हैं?',
        marathi: 'माफ करा, हे स्पष्ट समजले नाही. तुम्हाला फी, हॉस्टेल, कटऑफ, पात्रता, स्कॉलरशिप, प्लेसमेंट किंवा कागदपत्रांपैकी कशाबद्दल माहिती हवी आहे?',
        english: 'Sorry, I did not catch that clearly. Would you like to ask about fees, hostel, cutoffs, eligibility, scholarships, placements, or documents?'
      }),
      card: {
        title: 'How Can I Help You?',
        sourceTag: kb.institute.sourceTag,
        isDemoData: true,
        highlights: [
          { label: 'Popular Topics', value: 'Fees & Hostel, Cutoffs, Eligibility, Scholarships' },
          { label: 'More Topics', value: 'Academics, Placements, Refund Policy, Documents & Deadlines' }
        ]
      }
    };
  }

  // Genuine unverified question outside sheet -> immediate counsellor handoff
  return buildHandoffResponse(state, text, 'Outside verified sheet');
}

function handleGreetingOrGeneralEnquiry(state) {
  const lang = state.language;
  const nameTag = formatNameGreeting(state.callerName, lang);

  return {
    nextState: state,
    topic: 'greeting',
    countAsEnquiry: false,
    aiResolved: true,
    spokenText: t(lang, {
      hinglish: `Namaste${nameTag}! Sunrise Institute of Technology mein aapka swagat hai. Hum B.Tech Computer, IT aur Mechanical offer karte hain. Aap fees, hostel, cutoff, eligibility, scholarship, placement ya documents mein se kya jaanna chahenge?`,
      hindi: `नमस्ते${nameTag}! सनराइज इंस्टीट्यूट ऑफ टेक्नोलॉजी में आपका स्वागत है। यहाँ B.Tech कंप्यूटर, आईटी और मैकेनिकल ब्रांच उपलब्ध हैं। आप फीस, हॉस्टल, कटऑफ, एलिजिबिलिटी, स्कॉलरशिप या प्लेसमेंट में से क्या जानना चाहेंगे?`,
      marathi: `नमस्कार${nameTag}! सनराईज इन्स्टिट्यूट ऑफ टेक्नॉलॉजीमध्ये आपले स्वागत आहे. येथे B.Tech कॉम्प्युटर, आयटी आणि मेकॅनिकल ब्रांच आहेत. तुम्हाला फी, हॉस्टेल, कटऑफ, पात्रता, स्कॉलरशिप किंवा प्लेसमेंटपैकी कशाबद्दल माहिती हवी आहे?`,
      english: `Welcome${nameTag}! I can help you with B.Tech Computer, IT, and Mechanical admissions at Sunrise Institute of Technology. Would you like to check fees, hostel, cutoffs, eligibility, scholarships, placements, or deadlines?`
    }),
    card: {
      title: state.callerName
        ? `Welcome, ${state.callerName} — SIT Admissions Desk`
        : 'Welcome to SIT Admissions Desk (2026-27)',
      sourceTag: kb.institute.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'B.Tech Programs', value: 'Computer (120 seats), IT (60 seats), Mechanical (60 seats)' },
        { label: 'Tuition Range', value: '₹95,000 – ₹1,20,000 / year • Hostel ₹60,000 / year' },
        { label: 'Accepted Exams', value: 'MHT-CET or JEE Main + 12th PCM criteria' },
        { label: 'Key Deadlines', value: `Apply by ${kb.deadlines.application} • Orientation ${kb.deadlines.orientation}` }
      ]
    }
  };
}

function handleThanksOrBye(state) {
  const lang = state.language;
  const nameTag = formatNameGreeting(state.callerName, lang);
  state.pendingAction = null;
  state.pendingIntent = null;

  return {
    nextState: state,
    topic: 'closing',
    countAsEnquiry: false,
    aiResolved: true,
    spokenText: t(lang, {
      hinglish: `Dhanyavaad${nameTag}! Admission ke liye all the best. Jab bhi koi sawal ho, dobara call kar sakte hain.`,
      hindi: `धन्यवाद${nameTag}! आपके एडमिशन के लिए शुभकामनाएँ। जब भी कोई और सवाल हो, आप कभी भी पूछ सकते हैं।`,
      marathi: `धन्यवाद${nameTag}! तुमच्या प्रवेशासाठी खूप शुभेच्छा. अजून काही शंका असल्यास कधीही विचारू शकता.`,
      english: `Thank you${nameTag}! Wishing you all the best for your admissions. Feel free to reach out anytime.`
    }),
    card: {
      title: 'Thank You for Calling SIT',
      sourceTag: kb.institute.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Helpline Availability', value: 'AI Voice Desk 24/7 • Counsellors Mon–Sat, 10 AM – 6 PM' },
        { label: 'Application Deadline', value: kb.deadlines.application }
      ]
    }
  };
}

function handleFeesAndCutoff(state) {
  const lang = state.language;
  if (!state.slots.course) {
    state.pendingAction = 'ask_course';
    return {
      nextState: state,
      topic: 'fees',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Kis branch ki fees aur cutoff jaanna chahte hain: Computer, IT, ya Mechanical?',
        hindi: 'किस ब्रांच की फीस और कटऑफ जानना चाहते हैं: कंप्यूटर, आईटी, या मैकेनिकल?',
        marathi: 'कोणत्या ब्रांचची फी आणि कटऑफ जाणून घ्यायचा आहे: कॉम्प्युटर, आयटी की मेकॅनिकल?',
        english: 'Which branch fees and cutoff would you like to know: Computer, IT, or Mechanical?'
      }),
      card: {
        title: 'Choose Branch for Fees & Cutoffs',
        sourceTag: kb.institute.sourceTag,
        isDemoData: true,
        highlights: [
          { label: 'B.Tech Computer', value: `₹1,20,000/yr • Open ${kb.courses.computer.cetCutoffOpen}%ile / OBC ${kb.courses.computer.cetCutoffObc}%ile` },
          { label: 'B.Tech IT', value: `₹1,10,000/yr • Open ${kb.courses.it.cetCutoffOpen}%ile / OBC ${kb.courses.it.cetCutoffObc}%ile` },
          { label: 'B.Tech Mechanical', value: `₹95,000/yr • Open ${kb.courses.mechanical.cetCutoffOpen}%ile / OBC ${kb.courses.mechanical.cetCutoffObc}%ile` },
          { label: 'Hostel + Mess', value: '₹60,000/yr (same for all branches)' }
        ]
      }
    };
  }

  const course = kb.courses[state.slots.course];
  const tuitionWords = formatRupeesSpoken(course.annualTuition, lang);
  const hostelWords = formatRupeesSpoken(kb.hostel.annualFee, lang);
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'fees',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: `${course.shortName} ki tuition fees ${tuitionWords} saal aur hostel ${hostelWords} saal hai. Pichle saal ka reference MHT-CET cutoff Open ${course.cetCutoffOpen}, OBC ${course.cetCutoffObc}, aur SC ST ${course.cetCutoffScSt} percentile raha. Kya WhatsApp par summary bhej doon?`,
      hindi: `${course.shortName} की ट्यूशन फीस ${tuitionWords} सालाना और हॉस्टल ${hostelWords} सालाना है। पिछले साल का MHT-CET कटऑफ ओपन ${course.cetCutoffOpen}, ओबीसी ${course.cetCutoffObc}, और एससी-एसटी ${course.cetCutoffScSt} परसेंटाइल रहा। क्या व्हाट्सएप पर समरी भेज दूँ?`,
      marathi: `${course.shortName} ची वार्षिक ट्यूशन फी ${tuitionWords} आणि हॉस्टेल ${hostelWords} आहे. मागील वर्षाचा MHT-CET कटऑफ ओपन ${course.cetCutoffOpen}, ओबीसी ${course.cetCutoffObc}, आणि एससी-एसटी ${course.cetCutoffScSt} पर्सेन्टाईल होता. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
      english: `${course.shortName} annual tuition is ${tuitionWords} and hostel is ${hostelWords}. Last year's reference MHT-CET cutoffs were ${course.cetCutoffOpen} percentile for Open, ${course.cetCutoffObc} for OBC, and ${course.cetCutoffScSt} for SC/ST. Shall I send a WhatsApp summary?`
    }),
    card: {
      title: `${course.displayName} — Fees & Reference Cutoffs`,
      sourceTag: course.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Annual Tuition Fee', value: formatINR(course.annualTuition) },
        { label: 'Hostel + Mess (Annual)', value: formatINR(kb.hostel.annualFee) },
        { label: 'MHT-CET Cutoffs (Last Year Ref)', value: `Open ${course.cetCutoffOpen}%ile · OBC ${course.cetCutoffObc}%ile · SC/ST ${course.cetCutoffScSt}%ile` },
        { label: 'Seat Intake & Note', value: `${course.intake} seats · Final admission depends on current merit & cutoff` }
      ]
    }
  };
}

function handleCutoffOnly(state) {
  const lang = state.language;
  if (!state.slots.course) {
    state.pendingAction = 'ask_course';
    return {
      nextState: state,
      topic: 'cutoff',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Kis branch ka cutoff jaanna chahte hain: Computer, IT, ya Mechanical?',
        hindi: 'किस ब्रांच का कटऑफ जानना चाहते हैं: कंप्यूटर, आईटी, या मैकेनिकल?',
        marathi: 'कोणत्या ब्रांचचा कटऑफ जाणून घ्यायचा आहे: कॉम्प्युटर, आयटी की मेकॅनिकल?',
        english: 'Which branch cutoff would you like to check: Computer, IT, or Mechanical?'
      })
    };
  }
  return handleFeesAndCutoff(state);
}

function handleHostelOnly(state, wasAsrSlip = false) {
  const lang = state.language;
  const hostelWords = formatRupeesSpoken(kb.hostel.annualFee, lang);
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  const slipPrefix = wasAsrSlip
    ? t(lang, {
        hinglish: 'Hostel ke baare mein jaankari: ',
        hindi: 'हॉस्टल के बारे में जानकारी: ',
        marathi: 'हॉस्टेलबद्दल माहिती: ',
        english: 'Regarding the hostel: '
      })
    : '';

  return {
    nextState: state,
    topic: 'hostel',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText:
      slipPrefix +
      t(lang, {
        hinglish: `Hostel fees sabhi branches ke liye same hai: ${hostelWords} saal, jismein mess shaamil hai. Boys aur girls ke liye alag hostels hain aur fees 2 instalments mein bhar sakte hain. Kya WhatsApp par summary bhej doon?`,
        hindi: `हॉस्टल की फीस सभी ब्रांच के लिए समान है: ${hostelWords} सालाना, जिसमें मेस शामिल है। लड़कों और लड़कियों के लिए अलग हॉस्टल हैं और फीस 2 किस्तों में भरी जा सकती है। क्या व्हाट्सएप पर समरी भेज दूँ?`,
        marathi: `हॉस्टेलची फी सर्व ब्रांचसाठी सारखीच आहे: ${hostelWords} वर्षाला, ज्यात मेस समाविष्ट आहे. मुले व मुलींसाठी स्वतंत्र हॉस्टेल आहेत आणि फी 2 हप्त्यांत भरता येते. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
        english: `Hostel fee is the same for all branches: ${hostelWords} per year including mess. Separate boys and girls hostels are available, payable in 2 instalments. Shall I send a WhatsApp summary?`
      }),
    card: {
      title: 'Hostel & Mess Facilities (All Branches)',
      sourceTag: kb.hostel.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Annual Hostel + Mess Fee', value: `${formatINR(kb.hostel.annualFee)} / year` },
        { label: 'Mess Facility', value: 'Included in annual hostel fee' },
        { label: 'Accommodation', value: 'Separate Boys & Girls hostels on campus' },
        { label: 'Payment Flexibility', value: 'Payable in 2 instalments' }
      ]
    }
  };
}

function handleFeesAndHostel(state, mentionedHostel) {
  const lang = state.language;
  if (!state.slots.course) {
    state.pendingAction = 'ask_course';
    return {
      nextState: state,
      topic: 'fees',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Kis branch ki fees jaanna chahte hain: Computer, IT, ya Mechanical?',
        hindi: 'किस ब्रांच की फीस जानना चाहते हैं: कंप्यूटर, आईटी, या मैकेनिकल?',
        marathi: 'कोणत्या ब्रांचची फी जाणून घ्यायची आहे: कॉम्प्युटर, आयटी की मेकॅनिकल?',
        english: 'Which branch fee would you like to know: Computer, IT, or Mechanical?'
      }),
      card: {
        title: 'Choose Engineering Branch',
        sourceTag: kb.institute.sourceTag,
        isDemoData: true,
        highlights: [
          { label: 'B.Tech Computer', value: `${formatINR(kb.courses.computer.annualTuition)} / yr` },
          { label: 'B.Tech IT', value: `${formatINR(kb.courses.it.annualTuition)} / yr` },
          { label: 'B.Tech Mechanical', value: `${formatINR(kb.courses.mechanical.annualTuition)} / yr` },
          { label: 'Hostel + Mess', value: `${formatINR(kb.hostel.annualFee)} / yr (all branches)` }
        ]
      }
    };
  }

  const course = kb.courses[state.slots.course];
  const tuitionWords = formatRupeesSpoken(course.annualTuition, lang);
  const hostelWords = formatRupeesSpoken(kb.hostel.annualFee, lang);
  const total = course.annualTuition + kb.hostel.annualFee;

  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'fees',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: `${course.shortName} branch ki tuition fees ${tuitionWords} saal hai. Hostel aur mess ${hostelWords} saal hai, boys aur girls ke liye alag hostel hai. Kya WhatsApp par summary bhej doon?`,
      hindi: `${course.shortName} ब्रांच की ट्यूशन फीस ${tuitionWords} सालाना है। हॉस्टल और मेस ${hostelWords} सालाना है। क्या व्हाट्सएप पर समरी भेज दूँ?`,
      marathi: `${course.shortName} ब्रांचची वार्षिक ट्यूशन फी ${tuitionWords} आहे. हॉस्टेल आणि मेस ${hostelWords} वर्षाला आहे. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
      english: `Annual tuition for ${course.shortName} is ${tuitionWords}. Hostel with mess is ${hostelWords} per year, with separate boys and girls hostels. Shall I send a WhatsApp summary?`
    }),
    card: {
      title: `${course.displayName} — Fees`,
      sourceTag: course.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Annual Tuition Fee', value: formatINR(course.annualTuition) },
        { label: 'Hostel + Mess (Annual)', value: formatINR(kb.hostel.annualFee) },
        { label: 'Combined Annual Total', value: formatINR(total) },
        { label: 'Hostel & Instalments', value: mentionedHostel ? 'Separate Boys & Girls hostels · 2 instalments' : 'Optional hostel · Tuition in 2 instalments (July, Dec)' }
      ]
    }
  };
}

function handleFeesAndScholarship(state) {
  const lang = state.language;
  const course = state.slots.course ? kb.courses[state.slots.course] : kb.courses.it;
  const income = state.slots.incomeLakhs;

  if (income === null) {
    state.pendingAction = 'ask_income';
    return {
      nextState: state,
      topic: 'scholarship',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: `${course.shortName} ki fees ${formatRupeesSpoken(course.annualTuition, lang)} saal hai. Scholarship check karne ke liye parivaar ki saalana income kitne lakh hai?`,
        hindi: `${course.shortName} की फीस ${formatRupeesSpoken(course.annualTuition, lang)} सालाना है। स्कॉलरशिप के लिए परिवार की सालाना आय कितने लाख है?`,
        marathi: `${course.shortName} ची वार्षिक फी ${formatRupeesSpoken(course.annualTuition, lang)} आहे. स्कॉलरशिप तपासण्यासाठी कुटुंबाचे वार्षिक उत्पन्न किती लाख आहे?`,
        english: `Annual tuition for ${course.shortName} is ${formatRupeesSpoken(course.annualTuition, lang)}. What is your annual family income in lakhs to check waiver eligibility?`
      })
    };
  }

  const getsHalfWaiver = income < 2.5;
  const waivedTuition = Math.round(course.annualTuition / 2);
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  const spokenText = getsHalfWaiver
    ? t(lang, {
        hinglish: `${course.shortName} ki standard tuition fees ${formatRupeesSpoken(course.annualTuition, lang)} saal hai. Income 2.5 lakh se kam hone par SIT ka 50 percent tuition waiver milta hai, yani tuition ${formatINR(waivedTuition)} ho jayegi. Government scholarship ke liye official government portal par apply aur verify karein. WhatsApp par summary bhej doon?`,
        hindi: `${course.shortName} की सामान्य ट्यूशन फीस ${formatRupeesSpoken(course.annualTuition, lang)} सालाना है। आय 2.5 लाख से कम होने पर 50 प्रतिशत ट्यूशन माफी मिलती है, यानी फीस ${formatINR(waivedTuition)} होगी। सरकारी स्कॉलरशिप के लिए आधिकारिक पोर्टल पर पात्रता जांचें। क्या व्हाट्सएप पर समरी भेज दूँ?`,
        marathi: `${course.shortName} ब्रांचची वार्षिक ट्यूशन फी ${formatRupeesSpoken(course.annualTuition, lang)} आहे. तुमचे उत्पन्न अडीच लाखापेक्षा कमी असल्याने SIT ची 50 टक्के ट्यूशन फी माफी मिळेल, म्हणजेच फी ${formatINR(waivedTuition)} होईल. शासकीय शिष्यवृत्तीसाठी अधिकृत सरकारी पोर्टलवर अर्ज करून पात्रता तपासा. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
        english: `Standard tuition for ${course.shortName} is ${formatRupeesSpoken(course.annualTuition, lang)} per year. With family income under 2.5 lakh, you qualify for SIT's verified 50 percent tuition waiver, reducing tuition to ${formatINR(waivedTuition)} per year. For government scholarships, apply through the official government scholarship portal and verify eligibility there. Shall I send a WhatsApp summary?`
      })
    : t(lang, {
        hinglish: `${course.shortName} ki tuition fees ${formatRupeesSpoken(course.annualTuition, lang)} saal hai. SIT ka 50 percent tuition waiver 2.5 lakh se kam income ke liye hai. Government scholarships ke liye official government scholarship portal par verify karein. WhatsApp par summary bhej doon?`,
        hindi: `${course.shortName} की फीस ${formatRupeesSpoken(course.annualTuition, lang)} सालाना है। 50 प्रतिशत छूट 2.5 लाख से कम आय के लिए है। सरकारी स्कॉलरशिप के लिए आधिकारिक पोर्टल पर जांचें।`,
        marathi: `${course.shortName} ची वार्षिक फी ${formatRupeesSpoken(course.annualTuition, lang)} आहे. SIT ची 50 टक्के फी माफी अडीच लाखापेक्षा कमी उत्पन्नासाठी आहे. शासकीय शिष्यवृत्तीसाठी अधिकृत सरकारी पोर्टलवर अर्ज करून पात्रता तपासा. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
        english: `${course.shortName} tuition is ${formatRupeesSpoken(course.annualTuition, lang)} per year. SIT's 50 percent waiver applies to family income under 2.5 lakh. For government scholarships, apply through the official government scholarship portal and verify eligibility there. Shall I send a WhatsApp summary?`
      });

  return {
    nextState: state,
    topic: 'scholarship',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText,
    card: {
      title: `${course.shortName} Fees & Scholarship Check`,
      sourceTag: kb.scholarships.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Standard Tuition', value: `${formatINR(course.annualTuition)} / year` },
        { label: 'Family Income', value: `₹${income} Lakh / year` },
        {
          label: 'SIT Institutional Waiver',
          value: getsHalfWaiver
            ? `Eligible for 50% waiver → ${formatINR(waivedTuition)} / year`
            : 'Requires family income under ₹2.5 lakh'
        },
        {
          label: 'Government Scholarships',
          value: 'Apply through the official government scholarship portal and verify eligibility there'
        }
      ]
    }
  };
}

function handleScholarshipFlow(state) {
  const lang = state.language;

  if (state.slots.incomeLakhs === null) {
    state.pendingAction = 'ask_income';
    return {
      nextState: state,
      topic: 'scholarship',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'SIT ka 50 percent tuition waiver check karne ke liye parivaar ki saalana income kitne lakh hai?',
        hindi: 'SIT की 50 प्रतिशत ट्यूशन माफी जांचने के लिए परिवार की सालाना आय कितने लाख है?',
        marathi: 'SIT ची 50 टक्के ट्यूशन फी माफी तपासण्यासाठी कुटुंबाचे वार्षिक उत्पन्न किती लाख आहे?',
        english: 'To check SIT institutional tuition waiver eligibility, what is your annual family income in lakhs?'
      }),
      card: {
        title: 'Scholarship & Waiver Criteria',
        sourceTag: kb.scholarships.sourceTag,
        isDemoData: true,
        highlights: [
          { label: 'SIT 50% Tuition Waiver', value: 'Verified for family income under ₹2.5 lakh' },
          { label: 'Government Scholarships', value: 'Apply through the official government scholarship portal and verify eligibility there' }
        ]
      }
    };
  }

  return handleFeesAndScholarship(state);
}

function handleEligibilityFlow(state) {
  const lang = state.language;

  if (!state.slots.course) {
    state.pendingAction = 'ask_course';
    return {
      nextState: state,
      topic: 'eligibility',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Kis branch ke liye eligibility check karni hai: Computer, IT, ya Mechanical?',
        hindi: 'किस ब्रांच के लिए पात्रता जांचनी है: कंप्यूटर, आईटी, या मैकेनिकल?',
        marathi: 'कोणत्या ब्रांचसाठी पात्रता तपासायची आहे: कॉम्प्युटर, आयटी की मेकॅनिकल?',
        english: 'Which branch should I check eligibility for: Computer, IT, or Mechanical?'
      })
    };
  }

  if (state.slots.percentage === null) {
    state.pendingAction = 'ask_percentage';
    return {
      nextState: state,
      topic: 'eligibility',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Aapko 12th PCM mein kitne percent aaye?',
        hindi: 'आपको 12वीं पीसीएम में कितने प्रतिशत आए?',
        marathi: 'तुम्हाला 12वी PCM मध्ये किती टक्के मिळाले?',
        english: 'What percentage did you score in 12th PCM?'
      })
    };
  }

  if (!state.slots.category) {
    state.pendingAction = 'ask_category';
    return {
      nextState: state,
      topic: 'eligibility',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Aapki category kya hai: Open, OBC, SC, ST, ya EWS?',
        hindi: 'आपकी कैटेगरी क्या है: ओपन, ओबीसी, एससी, एसटी, या ईडब्ल्यूएस?',
        marathi: 'तुमची कॅटेगरी कोणती आहे: Open, OBC, SC, ST की EWS?',
        english: 'What is your category: Open, OBC, SC, ST, or EWS?'
      })
    };
  }

  if (state.slots.examGiven === null) {
    state.pendingAction = 'ask_exam';
    return {
      nextState: state,
      topic: 'eligibility',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: 'Kya aapne MHT-CET ya JEE Main exam diya hai?',
        hindi: 'क्या आपने MHT-CET या JEE Main परीक्षा दी है?',
        marathi: 'तुम्ही MHT-CET किंवा JEE Main परीक्षा दिली आहे का?',
        english: 'Have you appeared for MHT-CET or JEE Main?'
      })
    };
  }

  if (!state.confirmedMarksCategory) {
    state.pendingAction = 'confirm_marks_category';
    return {
      nextState: state,
      topic: 'eligibility',
      countAsEnquiry: false,
      aiResolved: true,
      spokenText: t(lang, {
        hinglish: `${state.slots.percentage} percent, ${state.slots.category} category, sahi hai?`,
        hindi: `${state.slots.percentage} प्रतिशत, ${state.slots.category} कैटेगरी, सही है?`,
        marathi: `${state.slots.percentage} टक्के, ${state.slots.category} कॅटेगरी, बरोबर आहे का?`,
        english: `${state.slots.percentage} percent, ${state.slots.category} category — is that correct?`
      }),
      card: {
        title: 'Confirming Your Details',
        sourceTag: 'Accuracy Read-Back',
        isDemoData: true,
        highlights: [
          { label: 'Branch', value: kb.courses[state.slots.course].displayName },
          { label: '12th PCM Marks', value: `${state.slots.percentage}%` },
          { label: 'Category', value: state.slots.category },
          { label: 'Entrance Exam', value: state.slots.examGiven || 'Not yet taken' }
        ]
      }
    };
  }

  return evaluateEligibility(state, false);
}

function evaluateEligibility(state, wasCorrected = false) {
  const lang = state.language;
  const course = kb.courses[state.slots.course || 'computer'];
  const cat = state.slots.category || 'Open';
  const pct = state.slots.percentage;
  const minPct = kb.eligibility.minPcmPercentage[cat] || 50;
  const pcmPassed = pct >= minPct;
  const examPassed = state.slots.examGiven !== false && state.slots.examGiven !== null;
  const eligibleToApply = pcmPassed && examPassed;

  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  const prefix = wasCorrected
    ? t(lang, {
        hinglish: `Update kar diya: ${pct} percent, ${cat}. `,
        hindi: `अपडेट कर दिया गया: ${pct} प्रतिशत, ${cat}। `,
        marathi: `अपडेट केले: ${pct} टक्के, ${cat}. `,
        english: `Updated to ${pct} percent, ${cat}. `
      })
    : '';

  let spokenBody = '';
  if (eligibleToApply) {
    spokenBody = t(lang, {
      hinglish: `Aap ${course.shortName} ke liye apply karne ke liye eligible hain: aapke ${pct} percent ${cat} minimum ${minPct} percent se zyada hain aur ${state.slots.examGiven} score bhi hai. Dhyaan rahe, final admission merit aur cutoff par depend karta hai. Kya WhatsApp par summary bhej doon?`,
      hindi: `आप ${course.shortName} के लिए आवेदन करने के पात्र हैं: आपके ${pct} प्रतिशत ${cat} के न्यूनतम ${minPct} प्रतिशत से अधिक हैं और ${state.slots.examGiven} स्कोर भी है। अंतिम प्रवेश मेरिट और कटऑफ पर निर्भर करता है। क्या व्हाट्सएप पर समरी भेज दूँ?`,
      marathi: `तुम्ही ${course.shortName} साठी अर्ज करण्यास पात्र आहात: तुमचे ${pct} टक्के ${cat} च्या किमान ${minPct} टक्क्यांपेक्षा जास्त आहेत आणि ${state.slots.examGiven} परीक्षा दिली आहे. अंतिम प्रवेश मेरिट आणि कटऑफवर अवलंबून असतो. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
      english: `You are eligible to apply for ${course.shortName}: ${pct} percent passes the ${cat} minimum of ${minPct} percent and you have an ${state.slots.examGiven} score. Final admission depends on merit rank and cutoff. Shall I send a WhatsApp summary?`
    });
  } else {
    const failReasonHinglish = !pcmPassed && !examPassed
      ? `${pct} percent ${cat} minimum ${minPct} percent se kam hai aur MHT-CET ya JEE Main score bhi zaroori hai`
      : !pcmPassed
      ? `${pct} percent ${cat} minimum ${minPct} percent se kam hai (exam condition pass hai)`
      : `12th PCM ${pct} percent condition pass hai, lekin MHT-CET ya JEE Main score zaroori hai`;

    const failReasonMarathi = !pcmPassed && !examPassed
      ? `${pct} टक्के हे ${cat} च्या किमान ${minPct} टक्क्यांपेक्षा कमी आहेत आणि MHT-CET किंवा JEE Main आवश्यक आहे`
      : !pcmPassed
      ? `${pct} टक्के हे ${cat} च्या किमान ${minPct} टक्क्यांपेक्षा कमी आहेत`
      : `12वी PCM ${pct} टक्के अट पूर्ण आहे, पण MHT-CET किंवा JEE Main परीक्षा आवश्यक आहे`;

    const failReasonHindi = !pcmPassed && !examPassed
      ? `${pct} प्रतिशत ${cat} के न्यूनतम ${minPct} प्रतिशत से कम है और MHT-CET या JEE Main स्कोर भी ज़रूरी है`
      : !pcmPassed
      ? `${pct} प्रतिशत ${cat} के न्यूनतम ${minPct} प्रतिशत से कम है`
      : `12वीं पीसीएम ${pct} प्रतिशत की शर्त पूरी है, लेकिन MHT-CET या JEE Main स्कोर ज़रूरी है`;

    const failReasonEnglish = !pcmPassed && !examPassed
      ? `${pct} percent is below the ${cat} minimum of ${minPct} percent and an MHT-CET or JEE Main score is required`
      : !pcmPassed
      ? `${pct} percent is below the ${cat} minimum of ${minPct} percent`
      : `your ${pct} percent passes the ${cat} minimum of ${minPct} percent, but an MHT-CET or JEE Main score is required`;

    spokenBody = t(lang, {
      hinglish: `Abhi aap apply karne ke liye eligible nahi hain kyunki ${failReasonHinglish}. Final admission merit aur cutoff par depend karta hai. Kya WhatsApp par rules bhej doon?`,
      hindi: `अभी आप आवेदन के पात्र नहीं हैं क्योंकि ${failReasonHindi}। क्या व्हाट्सएप पर नियम भेज दूँ?`,
      marathi: `सध्या तुम्ही अर्जासाठी पात्र नाही कारण ${failReasonMarathi}. व्हॉट्सअ‍ॅपवर नियम पाठवू का?`,
      english: `You are not currently eligible to apply because ${failReasonEnglish}. Final admission always depends on merit and cutoff. Shall I send the checklist on WhatsApp?`
    });
  }

  return {
    nextState: state,
    topic: 'eligibility',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: prefix + spokenBody,
    card: {
      title: eligibleToApply
        ? `Eligible to Apply — ${course.shortName}`
        : `Not Yet Eligible — ${course.shortName}`,
      sourceTag: kb.eligibility.sourceTag,
      isDemoData: true,
      highlights: [
        {
          label: '12th PCM Condition',
          value: pcmPassed
            ? `PASSED (${pct}% >= ${minPct}% min for ${cat})`
            : `FAILED (${pct}% < ${minPct}% min for ${cat})`
        },
        {
          label: 'Entrance Exam Condition',
          value: examPassed
            ? `PASSED (${state.slots.examGiven} appeared)`
            : 'FAILED (MHT-CET or JEE Main required)'
        },
        {
          label: 'Merit & Cutoff Note',
          value: `Eligible to apply only · Last-year CET ref: Open ${course.cetCutoffOpen}%ile / OBC ${course.cetCutoffObc}%ile`
        },
        {
          label: 'Annual Tuition & Hostel',
          value: `${formatINR(course.annualTuition)} / yr + Hostel ${formatINR(kb.hostel.annualFee)}`
        }
      ]
    }
  };
}

function handleAcademics(state) {
  const lang = state.language;
  const course = state.slots.course ? kb.courses[state.slots.course] : null;
  const branchHighlight = course
    ? `${course.shortName}: ${course.highlights}`
    : 'Computer (DSA, DBMS, AI/ML), IT (web, cloud, cybersecurity), Mechanical (CAD/CAM, thermal, robotics)';

  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'academics',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: `SIT ka B.Tech program 4 saal aur 8 semesters ka hai, jismein pehla saal common aur semester 3 se branch electives hote hain. Student-faculty ratio 1:15 hai aur AI ML, IoT, CAD CAM, cyber-security labs hain. ${branchHighlight}. Kya WhatsApp par summary bhej doon?`,
      hindi: `SIT का B.Tech कोर्स 4 साल और 8 सेमेस्टर का है, जिसमें पहला साल कॉमन और सेमेस्टर 3 से ब्रांच इलेक्टिव्स होते हैं। छात्र-शिक्षक अनुपात 1:15 है और AI ML, IoT, CAD CAM व साइबर सिक्योरिटी लैब हैं। क्या व्हाट्सएप पर समरी भेज दूँ?`,
      marathi: `SIT चा B.Tech अभ्यासक्रम 4 वर्षे आणि 8 सेमिस्टरचा आहे, पहिले वर्ष कॉमन असून सेमिस्टर 3 पासून इलेक्टिव्ह्ज आहेत. विद्यार्थी-प्राध्यापक प्रमाण 1:15 आहे आणि AI ML, IoT, CAD CAM, सायबर सिक्युरिटी लॅब आहेत. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
      english: `The B.Tech program runs 4 years across 8 semesters with a common first year, branch electives from semester 3, a 1:15 student-faculty ratio, and AI & ML, IoT, CAD/CAM, and cyber-security labs. ${branchHighlight}. Shall I send a WhatsApp summary?`
    }),
    card: {
      title: course ? `Academics — ${course.displayName}` : 'Academics & Labs Overview',
      sourceTag: kb.academics.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Duration & Structure', value: `${kb.academics.duration} · ${kb.academics.structure}` },
        { label: 'Student–Faculty Ratio', value: kb.academics.studentFacultyRatio },
        { label: 'Dedicated Labs', value: kb.academics.labs.join(', ') },
        { label: 'Branch Focus', value: branchHighlight }
      ]
    }
  };
}

function handlePlacements(state, askedGuarantee, rawQuestion) {
  const lang = state.language;
  const p = kb.placements;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  const newCallback = askedGuarantee
    ? makeTicket(state, rawQuestion, 'Outside verified sheet')
    : null;

  const spokenText = askedGuarantee
    ? t(lang, {
        hinglish: `SIT koi placement guarantee nahi deta. ${p.batch} batch mein ${p.placedPercent} percent placement, median ${p.medianLpa} LPA, highest ${p.highestLpa} LPA aur ${p.recruitersCount} recruiters rahe. Detail charcha ke liye aapka sawal counsellor ke liye note kar liya hai. Aur kuch poochhna hai?`,
        hindi: `SIT कोई प्लेसमेंट गारंटी नहीं देता। ${p.batch} बैच में ${p.placedPercent} प्रतिशत प्लेसमेंट, मीडियन ${p.medianLpa} LPA, अधिकतम ${p.highestLpa} LPA और ${p.recruitersCount} रिक्रूटर्स रहे। अधिक जानकारी के लिए आपका सवाल काउंसलर के लिए नोट कर लिया गया है।`,
        marathi: `SIT कोणतीही प्लेसमेंट गॅरंटी देत नाही. ${p.batch} बॅचमध्ये ${p.placedPercent} टक्के प्लेसमेंट, सरासरी ${p.medianLpa} LPA, सर्वाधिक ${p.highestLpa} LPA आणि ${p.recruitersCount} कंपन्या होत्या. सविस्तर माहितीसाठी तुमचा प्रश्न काउंसलरकडे नोंदवला आहे.`,
        english: `SIT does not offer a placement guarantee. For the ${p.batch} batch, ${p.placedPercent} percent were placed with a median of ${p.medianLpa} LPA, highest ${p.highestLpa} LPA, and ${p.recruitersCount} recruiters. I have also noted a counsellor callback if you want to discuss further.`
      })
    : t(lang, {
        hinglish: `${p.batch} batch mein ${p.placedPercent} percent students place hue. Median package ${p.medianLpa} LPA, highest ${p.highestLpa} LPA aur ${p.recruitersCount} recruiters aaye. Kya WhatsApp par admission summary bhej doon?`,
        hindi: `${p.batch} बैच में ${p.placedPercent} प्रतिशत छात्र प्लेस हुए। मीडियन पैकेज ${p.medianLpa} LPA, अधिकतम ${p.highestLpa} LPA और ${p.recruitersCount} कंपनियां आईं। क्या व्हाट्सएप पर समरी भेज दूँ?`,
        marathi: `${p.batch} बॅचमध्ये ${p.placedPercent} टक्के विद्यार्थी प्लेस झाले. मीडियन पॅकेज ${p.medianLpa} LPA, सर्वाधिक ${p.highestLpa} LPA आणि ${p.recruitersCount} कंपन्या आल्या होत्या. व्हॉट्सअ‍ॅपवर समरी पाठवू का?`,
        english: `For the ${p.batch} batch, ${p.placedPercent} percent were placed with a median of ${p.medianLpa} LPA, highest ${p.highestLpa} LPA, and ${p.recruitersCount} recruiters. Shall I send a WhatsApp summary?`
      });

  return {
    nextState: state,
    topic: 'placements',
    countAsEnquiry: true,
    aiResolved: !askedGuarantee,
    newCallback,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText,
    card: {
      title: askedGuarantee
        ? 'Placements — No Guarantee Policy'
        : `Placements (${p.batch} Batch)`,
      sourceTag: p.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Placement Rate', value: `${p.placedPercent}% placed (${p.batch})` },
        { label: 'Median / Highest Package', value: `₹${p.medianLpa} LPA median · ₹${p.highestLpa} LPA highest` },
        { label: 'Recruiters', value: `${p.recruitersCount} visiting recruiters` },
        { label: 'Guarantee Policy', value: p.guaranteePolicy }
      ]
    }
  };
}

function handleRefundAndPayment(state) {
  const lang = state.language;
  const pr = kb.paymentAndRefund;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'refund_payment',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: '31 July se pehle cancel karne par 100 percent refund milta hai, sirf paanch hazaar rupaye processing fee katati hai. 15 August se pehle 50 percent refund aur uske baad koi refund nahi hai. Fees UPI, net banking ya DD se 2 instalments mein bhar sakte hain. WhatsApp par summary bhej doon?',
      hindi: '31 जुलाई से पहले रद्द करने पर 5,000 रुपये प्रोसेसिंग शुल्क काटकर 100 प्रतिशत रिफंड मिलता है। 15 अगस्त से पहले 50 प्रतिशत और उसके बाद कोई रिफंड नहीं है। फीस यूपीआई, नेट बैंकिंग या डीडी से 2 किस्तों में भरी जा सकती है। क्या व्हाट्सएप पर समरी भेज दूँ?',
      marathi: '31 जुलैपूर्वी प्रवेश रद्द केल्यास 5,000 रुपये प्रोसेसिंग शुल्क वजा करून 100 टक्के परतावा मिळतो. 15 ऑगस्टपूर्वी 50 टक्के आणि त्यानंतर परतावा नाही. फी यूपीआय, नेट बँकिंग किंवा डीडीद्वारे 2 हप्त्यांत भरता येते. व्हॉट्सअ‍ॅपवर समरी पाठवू का?',
      english: 'Cancelling before 31 July gives a 100 percent refund minus 5,000 rupees processing fee, 50 percent before 15 August, and none after 15 August. Tuition is payable via UPI, net banking, or DD in 2 instalments in July and December. Shall I send a WhatsApp summary?'
    }),
    card: {
      title: 'Payment Modes & Refund Policy',
      sourceTag: pr.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Before 31 July', value: pr.refundBefore31July },
        { label: 'Before 15 August / After', value: `${pr.refundBefore15Aug} · ${pr.refundAfter15Aug}` },
        { label: 'Payment Modes', value: pr.modes.join(', ') },
        { label: 'Instalments', value: pr.installments }
      ]
    }
  };
}

function handleAdmissionProcess(state) {
  const lang = state.language;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'admission_process',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: 'Admission ke 5 steps hain: pehla MHT-CET ya JEE Main dena, doosra 30 June tak apply karna, teesra 10 July ko document verification, chautha 20 July tak fee payment, aur 1 August ko orientation. Kya WhatsApp par summary bhej doon?',
      hindi: 'एडमिशन के 5 चरण हैं: MHT-CET या JEE Main परीक्षा, 30 जून तक आवेदन, 10 जुलाई को दस्तावेज़ सत्यापन, 20 जुलाई तक फीस जमा और 1 अगस्त को ओरिएंटेशन। क्या व्हाट्सएप पर समरी भेज दूँ?',
      marathi: 'प्रवेशाचे 5 टप्पे आहेत: MHT-CET किंवा JEE Main परीक्षा, 30 जूनपर्यंत अर्ज, 10 जुलै रोजी कागदपत्र पडताळणी, 20 जुलैपर्यंत फी भरणे आणि 1 ऑगस्टला ओरिएंटेशन. व्हॉट्सअ‍ॅपवर समरी पाठवू का?',
      english: 'There are 5 steps: appear for MHT-CET or JEE Main, apply by 30 June, verify documents on 10 July, pay fees by 20 July, and attend orientation on 1 August. Shall I send a WhatsApp summary?'
    }),
    card: {
      title: '5-Step Admission Process (2026-27)',
      sourceTag: kb.admissionProcess.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Step 1 & 2', value: 'Appear for MHT-CET / JEE Main → Apply by 30 June' },
        { label: 'Step 3 & 4', value: 'Document verification 10 July → Fee payment by 20 July' },
        { label: 'Step 5', value: 'Student orientation on 1 August 2026' },
        { label: 'Helpline Hours', value: kb.institute.helplineHours }
      ]
    }
  };
}

function handleVisitAndContact(state) {
  const lang = state.language;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'visit_contact',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: 'Admission office Monday se Saturday subah 10 se shaam 6 baje tak khula rehta hai. Campus visit prior callback appointment se hota hai, aur campus par strict anti-ragging policy hai. Kya WhatsApp par details bhej doon?',
      hindi: 'एडमिशन ऑफिस सोमवार से शनिवार सुबह 10 से शाम 6 बजे तक खुलता है। कैंपस विजिट पहले से कॉलबैक अपॉइंटमेंट लेकर की जा सकती है, और कैंपस में सख्त एंटी-रैगिंग नीति है।',
      marathi: 'अ‍ॅडमिशन ऑफिस सोमवार ते शनिवार सकाळी 10 ते संध्याकाळी 6 वाजेपर्यंत सुरू असते. कॅम्पस भेट आधीच्या कॉलबॅक अपॉइंटमेंटने होते आणि कॅम्पसमध्ये कठोर अँटी-रॅगिंग धोरण आहे.',
      english: 'The admission office is open Monday to Saturday, 10 AM to 6 PM. Campus visits are arranged by prior callback, and SIT enforces a strict anti-ragging policy. Shall I send a WhatsApp summary?'
    }),
    card: {
      title: 'Campus Visits, Hours & Safety',
      sourceTag: kb.institute.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'Office Hours', value: kb.institute.helplineHours },
        { label: 'Campus Visits', value: kb.institute.visitPolicy },
        { label: 'Campus Safety', value: kb.institute.antiRagging }
      ]
    }
  };
}

function handleCompareBranches(state) {
  const lang = state.language;
  const c = kb.courses;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  return {
    nextState: state,
    topic: 'compare',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText: t(lang, {
      hinglish: 'Computer ki fees ek lakh bees hazaar aur 120 seats hain, IT ki fees ek lakh das hazaar aur 60 seats, aur Mechanical ki fees panchaanbe hazaar aur 60 seats hain. Hostel sabhi branches ke liye saath hazaar rupaye saal hai. Kya WhatsApp par summary bhej doon?',
      hindi: 'कंप्यूटर की फीस 1,20,000 रुपये (120 सीट), आईटी की 1,10,000 रुपये (60 सीट) और मैकेनिकल की 95,000 रुपये (60 सीट) है। हॉस्टल सभी के लिए 60,000 रुपये सालाना है। क्या व्हाट्सएप पर समरी भेज दूँ?',
      marathi: 'कॉम्प्युटरची फी 1,20,000 रुपये (120 जागा), आयटीची 1,10,000 रुपये (60 जागा) आणि मेकॅनिकलची 95,000 रुपये (60 जागा) आहे. हॉस्टेल सर्व ब्रांचसाठी 60,000 रुपये वर्षाला आहे. व्हॉट्सअ‍ॅपवर समरी पाठवू का?',
      english: 'Computer tuition is 1,20,000 rupees with 120 intake, IT is 1,10,000 rupees with 60 intake, and Mechanical is 95,000 rupees with 60 intake. Hostel is 60,000 rupees per year for all branches. Shall I send a WhatsApp summary?'
    }),
    card: {
      title: 'Branch Comparison — Fees & Intake',
      sourceTag: kb.institute.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'B.Tech Computer', value: `${formatINR(c.computer.annualTuition)}/yr · ${c.computer.intake} seats · ${c.computer.highlights}` },
        { label: 'B.Tech IT', value: `${formatINR(c.it.annualTuition)}/yr · ${c.it.intake} seats · ${c.it.highlights}` },
        { label: 'B.Tech Mechanical', value: `${formatINR(c.mechanical.annualTuition)}/yr · ${c.mechanical.intake} seats · ${c.mechanical.highlights}` },
        { label: 'Hostel + Mess', value: `${formatINR(kb.hostel.annualFee)}/yr (same for all branches)` }
      ]
    }
  };
}

function handleDocumentsAndDeadlines(state, wantsDocs, wantsDeadlines) {
  const lang = state.language;
  state.pendingIntent = null;
  state.pendingAction = 'confirm_whatsapp';

  let spokenText = '';
  if (wantsDocs && wantsDeadlines) {
    spokenText = t(lang, {
      hinglish: 'Documents mein 10th aur 12th marksheet, leaving certificate, CET ya JEE scorecard, caste aur income certificate, Aadhaar copy aur chhe photos chahiye. Application 30 June, verification 10 July, aur fee payment 20 July tak hai. WhatsApp par checklist bhej doon?',
      hindi: 'दस्तावेज़ों में 10वीं और 12वीं की मार्कशीट, लीविंग सर्टिफिकेट, सीईटी या जेईई स्कोरकार्ड, जाति व आय प्रमाण पत्र, आधार कॉपी और छह फोटो चाहिए। आवेदन 30 जून और फीस जमा 20 जुलाई तक है। क्या व्हाट्सएप पर समरी भेज दूँ?',
      marathi: 'कागदपत्रांमध्ये 10वी व 12वी मार्कशीट, लिव्हिंग सर्टिफिकेट, CET किंवा JEE स्कोअरकार्ड, जात व उत्पन्न दाखला, आधार प्रत आणि सहा फोटो लागतात. अर्जाची अंतिम तारीख 30 जून आणि फी भरण्याची तारीख 20 जुलै आहे. व्हॉट्सअ‍ॅपवर यादी पाठवू का?',
      english: 'Bring 10th and 12th marksheets, leaving certificate, MHT-CET or JEE scorecard, caste and income certificates, Aadhaar copy, and six photos. Applications close 30 June, verification is 10 July, and fee payment is 20 July. Shall I send the WhatsApp checklist?'
    });
  } else if (wantsDocs) {
    spokenText = t(lang, {
      hinglish: 'Aapko 10th aur 12th marksheet, leaving certificate, CET ya JEE scorecard, caste aur income certificate, Aadhaar copy aur chhe photos laane honge. WhatsApp par poori list bhej doon?',
      hindi: 'आपको 10वीं और 12वीं की मार्कशीट, लीविंग सर्टिफिकेट, स्कोरकार्ड, जाति और आय प्रमाण पत्र, आधार कॉपी और छह फोटो लाने होंगे। क्या व्हाट्सएप पर सूची भेज दूँ?',
      marathi: 'तुम्हाला 10वी व 12वी मार्कशीट, लिव्हिंग सर्टिफिकेट, स्कोअरकार्ड, जात व उत्पन्न दाखला, आधार प्रत आणि सहा फोटो आणावे लागतील. व्हॉट्सअ‍ॅपवर यादी पाठवू का?',
      english: 'You need 10th and 12th marksheets, leaving certificate, entrance scorecard, caste and income certificates, Aadhaar copy, and six photos. Shall I send the checklist on WhatsApp?'
    });
  } else {
    spokenText = t(lang, {
      hinglish: 'Application ki last date 30 June, document verification 10 July, fee payment 20 July, aur orientation 1 August hai. WhatsApp par summary bhej doon?',
      hindi: 'आवेदन की अंतिम तारीख 30 जून, दस्तावेज़ सत्यापन 10 जुलाई, फीस जमा 20 जुलाई और ओरिएंटेशन 1 अगस्त को है। क्या व्हाट्सएप पर समरी भेज दूँ?',
      marathi: 'अर्जाची अंतिम तारीख 30 जून, कागदपत्र पडताळणी 10 जुलै, फी भरणे 20 जुलै आणि ओरिएंटेशन 1 ऑगस्ट रोजी आहे. व्हॉट्सअ‍ॅपवर समरी पाठवू का?',
      english: 'Application closes 30 June, verification is 10 July, fee payment is 20 July, and orientation is 1 August. Shall I send a WhatsApp summary?'
    });
  }

  return {
    nextState: state,
    topic: wantsDeadlines ? 'deadlines' : 'documents',
    countAsEnquiry: true,
    aiResolved: true,
    whatsappData: buildWhatsAppPayload(state.slots),
    spokenText,
    card: {
      title:
        wantsDocs && wantsDeadlines
          ? 'Required Documents & Deadlines'
          : wantsDocs
          ? 'Required Documents'
          : 'Admission Deadlines (2026-27)',
      sourceTag: wantsDeadlines ? kb.deadlines.sourceTag : kb.documentsSourceTag,
      isDemoData: true,
      highlights: [
        ...(wantsDeadlines
          ? [
              { label: 'Application Deadline', value: kb.deadlines.application },
              { label: 'Document Verification', value: kb.deadlines.documentVerification },
              { label: 'Fee Payment / Orientation', value: `${kb.deadlines.feePayment} · Orientation ${kb.deadlines.orientation}` }
            ]
          : []),
        ...(wantsDocs
          ? [
              { label: 'Academic Records', value: '10th & 12th Marksheets, Leaving Certificate, MHT-CET / JEE Scorecard' },
              { label: 'Category & ID', value: 'Caste & Income Certificates, Aadhaar Copy, 6 Photos (never share Aadhaar/OTP on call)' }
            ]
          : [])
      ]
    }
  };
}
