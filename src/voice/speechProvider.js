// Speech provider abstraction.
// Default: BrowserSpeechProvider (100% free, zero API keys, runs locally in Chrome/Edge).
// Checks VITE_CLOUD_STT_API_KEY only for status display — never makes any external network call.

import { LANGUAGE_META } from '../engine/languageDetector';

const LOCALE_LADDER = ['hi-IN', 'en-IN', 'mr-IN'];

export function getNextLadderLocale(currentLocale) {
  const idx = LOCALE_LADDER.indexOf(currentLocale);
  if (idx === -1) return LOCALE_LADDER[0];
  return LOCALE_LADDER[(idx + 1) % LOCALE_LADDER.length];
}

export function normalizeTextForSpeech(text) {
  if (!text) return '';
  return text
    .replace(/₹\s*/g, 'rupees ')
    .replace(/%/g, ' percent')
    .replace(/B\.?\s*Tech/gi, 'B Tech')
    .replace(/LPA/g, 'lakh per annum')
    .replace(/\s+/g, ' ')
    .trim();
}

export class BrowserSpeechProvider {
  constructor() {
    const rawKey = (import.meta.env.VITE_CLOUD_STT_API_KEY || '').trim();
    const isPlaceholder =
      !rawKey || rawKey === 'your_cloud_stt_api_key_here';
    this.cloudKeyConfigured = !isPlaceholder;
    this.statusNotice = this.cloudKeyConfigured
      ? 'Cloud speech key configured (offline browser speech active).'
      : 'Cloud speech: key not set. Using free browser speech.';
    this.voices = [];
    this.voicesLoaded = false;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this._loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this._loadVoices();
      });
    }
  }

  _loadVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices() || [];
    if (list.length > 0) {
      this.voices = list;
      this.voicesLoaded = true;
    }
  }

  isRecognitionSupported() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  isSynthesisSupported() {
    if (typeof window === 'undefined') return false;
    return 'speechSynthesis' in window;
  }

  createRecognition(locale) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return null;
    const rec = new SpeechRec();
    rec.lang = locale;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    return rec;
  }

  selectVoiceForLanguage(langId) {
    this._loadVoices();
    const meta = LANGUAGE_META[langId] || LANGUAGE_META.hinglish;
    const target = meta.ttsLang.toLowerCase();
    const prefix = target.slice(0, 2);

    const exact = this.voices.find((v) => v.lang.toLowerCase() === target);
    if (exact) return { voice: exact, usedMarathiFallback: false };

    const sameLang = this.voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (sameLang) return { voice: sameLang, usedMarathiFallback: false };

    if (langId === 'marathi') {
      const hiVoice =
        this.voices.find((v) => v.lang.toLowerCase() === 'hi-in') ||
        this.voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
      return { voice: hiVoice || null, usedMarathiFallback: true };
    }

    const indianFallback = this.voices.find((v) => v.lang.toLowerCase().includes('-in'));
    return { voice: indianFallback || null, usedMarathiFallback: false };
  }
}

export const defaultSpeechProvider = new BrowserSpeechProvider();
