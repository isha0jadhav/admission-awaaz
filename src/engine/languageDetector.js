// Sticky multilingual detector for Hindi, Marathi, Hinglish, and English.
// Rules:
// - Never switch on utterances of 3 words or fewer, or without a strong cue.
// - Switch only on 2+ cues of another language (or 1+ cue when Devanagari script is present).

import { tokenize, countMatchingTokens } from './textUtils';

const MARATHI_ROMAN_CUES = new Set([
  'mala', 'majha', 'majhi', 'aahe', 'kiti', 'pahije', 'sathi',
  'sanga', 'milel', 'hoy', 'dili', 'takke', 'kay', 'ani', 'barobar', 'naav'
]);

const MARATHI_DEVANAGARI_CUES = new Set([
  'आहे', 'किती', 'पाहिजे', 'मला', 'माझे', 'माझं', 'माझी', 'साठी', 'सांगा',
  'होय', 'बरोबर', 'टक्के', 'आणि', 'काय', 'नाव', 'प्रवेश'
]);

const HINDI_DEVANAGARI_CUES = new Set([
  'है', 'हूँ', 'हूं', 'क्या', 'कितनी', 'कितना', 'मेरा', 'मेरी',
  'चाहिए', 'बताइए', 'हाँ', 'हां', 'की', 'में', 'को', 'और', 'मैं', 'हैं', 'कैसा', 'कैसी'
]);

const HINGLISH_ROMAN_CUES = new Set([
  'hai', 'hain', 'kitni', 'kitna', 'milega', 'milegi', 'chahiye',
  'kya', 'mera', 'meri', 'mein', 'batao', 'bataiye', 'kaunse',
  'kaise', 'kab', 'ki', 'ke', 'hoon', 'hun', 'aaye', 'diya',
  'hoga', 'wali', 'wala', 'aur', 'par', 'bhej', 'karun', 'toh',
  'kaisa', 'kaisi', 'hoti', 'nahi', 'haan', 'main', 'naam', 'baat', 'rahi', 'raha'
]);

const ENGLISH_STRONG_CUES = new Set([
  'what', 'which', 'where', 'when', 'how', 'much', 'many', 'tell',
  'about', 'please', 'need', 'want', 'know', 'check', 'can', 'could',
  'would', 'will', 'are', 'is', 'the', 'for', 'my', 'with', 'do', 'does',
  'explain', 'details', 'structure', 'process', 'policy', 'compare',
  'hello', 'hi', 'am', 'name', 'calling', 'talking', 'regarding', 'enquiry',
  'inquiry', 'thank', 'thanks', 'help', 'branches', 'available'
]);

export const LANGUAGE_META = {
  hinglish: {
    id: 'hinglish',
    label: 'Hinglish',
    speechLang: 'hi-IN',
    ttsLang: 'hi-IN'
  },
  hindi: {
    id: 'hindi',
    label: 'हिन्दी',
    speechLang: 'hi-IN',
    ttsLang: 'hi-IN'
  },
  marathi: {
    id: 'marathi',
    label: 'मराठी',
    speechLang: 'mr-IN',
    ttsLang: 'mr-IN'
  },
  english: {
    id: 'english',
    label: 'English',
    speechLang: 'en-IN',
    ttsLang: 'en-IN'
  }
};

export function detectLanguage(text, currentLang = 'hinglish') {
  if (!text || !text.trim()) return currentLang;

  const tokens = tokenize(text);
  // Sticky rule: never flip language on short replies (3 words or fewer)
  if (tokens.length <= 3) {
    return currentLang;
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(text);

  if (hasDevanagari) {
    const marathiDev = countMatchingTokens(tokens, MARATHI_DEVANAGARI_CUES);
    const hindiDev = countMatchingTokens(tokens, HINDI_DEVANAGARI_CUES);

    if (marathiDev >= 1 && marathiDev >= hindiDev) {
      return 'marathi';
    }
    if (hindiDev >= 1 && hindiDev > marathiDev) {
      return 'hindi';
    }
    return currentLang;
  }

  const marathiRoman = countMatchingTokens(tokens, MARATHI_ROMAN_CUES);
  const hinglishRoman = countMatchingTokens(tokens, HINGLISH_ROMAN_CUES);
  const englishHits = countMatchingTokens(tokens, ENGLISH_STRONG_CUES);

  if (marathiRoman >= 2 && marathiRoman >= hinglishRoman) {
    return 'marathi';
  }
  if (hinglishRoman >= 2) {
    return 'hinglish';
  }
  if (englishHits >= 2 && hinglishRoman === 0 && marathiRoman === 0) {
    return 'english';
  }

  return currentLang;
}
