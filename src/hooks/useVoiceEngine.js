import { useState, useRef, useEffect, useCallback } from 'react';
import { LANGUAGE_META } from '../engine/languageDetector';
import {
  defaultSpeechProvider,
  getNextLadderLocale,
  normalizeTextForSpeech
} from '../voice/speechProvider';

export function useVoiceEngine({ language, onFinalTranscript, onNoSpeech }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'thinking' | 'speaking'
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechSupported] = useState(() => defaultSpeechProvider.isRecognitionSupported());
  const [speakSlower, setSpeakSlower] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [marathiFallbackNotice, setMarathiFallbackNotice] = useState(false);

  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const callTimerRef = useRef(null);
  const lastSpokenRef = useRef('');
  const lastSpokenLangRef = useRef(language);
  const callActiveRef = useRef(false);
  const languageRef = useRef(language);
  const onFinalRef = useRef(onFinalTranscript);
  const onNoSpeechRef = useRef(onNoSpeech);
  const startListeningRef = useRef(null);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
    onNoSpeechRef.current = onNoSpeech;
  }, [onFinalTranscript, onNoSpeech]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    callActiveRef.current = callActive;
    if (callActive) {
      setCallSeconds(0);
      callTimerRef.current = setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
    } else if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    return () => {
      if (callTimerRef.current) {
        clearInterval(callTimerRef.current);
        callTimerRef.current = null;
      }
    };
  }, [callActive]);

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (callTimerRef.current) clearInterval(callTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors
        }
      }
      if (defaultSpeechProvider.isSynthesisSupported()) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (defaultSpeechProvider.isSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
    setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const stopListening = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setInterimTranscript('');
    setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  const beginRecognitionAttempt = useCallback((locale, isRetry) => {
    if (!defaultSpeechProvider.isRecognitionSupported()) return;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = defaultSpeechProvider.createRecognition(locale);
    if (!recognition) return;

    setInterimTranscript('');
    setStatus('listening');

    let gotResult = false;
    let handledEnd = false;

    const triggerRetryOrSilence = () => {
      if (handledEnd) return;
      handledEnd = true;
      if (!isRetry) {
        const nextLocale = getNextLadderLocale(locale);
        beginRecognitionAttempt(nextLocale, true);
        return;
      }
      setStatus('idle');
      if (onNoSpeechRef.current) onNoSpeechRef.current();
    };

    // 5-second silence prompt guard
    silenceTimerRef.current = setTimeout(() => {
      if (!gotResult) {
        try {
          recognition.abort();
        } catch {
          // ignore
        }
        triggerRetryOrSilence();
      }
    }, 5200);

    recognition.onresult = (event) => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      let interim = '';
      let finalStr = '';
      let confidence = 0.92;

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) {
          gotResult = true;
          finalStr += res[0].transcript;
          if (typeof res[0].confidence === 'number' && res[0].confidence > 0) {
            confidence = res[0].confidence;
          }
        } else {
          interim += res[0].transcript;
        }
      }

      if (interim) setInterimTranscript(interim);

      if (finalStr.trim()) {
        handledEnd = true;
        setInterimTranscript('');

        // Language ladder: retry once with next locale if confidence < 0.7 on first attempt
        if (confidence < 0.7 && !isRetry) {
          const nextLocale = getNextLadderLocale(locale);
          beginRecognitionAttempt(nextLocale, true);
          return;
        }

        setStatus('thinking');
        if (onFinalRef.current) {
          onFinalRef.current(finalStr.trim(), confidence);
        }
      }
    };

    recognition.onerror = (event) => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (event.error === 'aborted') return;
      if (event.error === 'no-speech' || event.error === 'audio-capture') {
        triggerRetryOrSilence();
        return;
      }
      setStatus('idle');
    };

    recognition.onend = () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (!gotResult && !handledEnd) {
        setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setStatus('idle');
    }
  }, []);

  const startListening = useCallback(() => {
    // Immediate barge-in: cancel assistant speech
    stopSpeaking();
    const meta = LANGUAGE_META[languageRef.current] || LANGUAGE_META.hinglish;
    beginRecognitionAttempt(meta.speechLang, false);
  }, [beginRecognitionAttempt, stopSpeaking]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const speak = useCallback(
    (text, langId = languageRef.current, options = {}) => {
      if (!text) return;
      const { autoReopenMic = true, overrideSlow = null } = options;

      lastSpokenRef.current = text;
      lastSpokenLangRef.current = langId;

      if (!defaultSpeechProvider.isSynthesisSupported()) {
        setStatus('idle');
        if (callActiveRef.current && autoReopenMic && speechSupported) {
          startListeningRef.current?.();
        }
        return;
      }

      window.speechSynthesis.cancel();
      const spokenNormalized = normalizeTextForSpeech(text);
      const utterance = new SpeechSynthesisUtterance(spokenNormalized);
      const meta = LANGUAGE_META[langId] || LANGUAGE_META.hinglish;
      const { voice, usedMarathiFallback } =
        defaultSpeechProvider.selectVoiceForLanguage(langId);

      setMarathiFallbackNotice(langId === 'marathi' && usedMarathiFallback);
      utterance.lang = usedMarathiFallback ? 'hi-IN' : meta.ttsLang;
      if (voice) utterance.voice = voice;

      const isSlow = overrideSlow !== null ? overrideSlow : speakSlower;
      utterance.rate = isSlow ? 0.78 : 0.96;

      utterance.onstart = () => setStatus('speaking');
      utterance.onend = () => {
        setStatus('idle');
        if (callActiveRef.current && autoReopenMic && speechSupported) {
          setTimeout(() => {
            if (callActiveRef.current) {
              startListeningRef.current?.();
            }
          }, 260);
        }
      };
      utterance.onerror = () => {
        setStatus('idle');
      };

      window.speechSynthesis.speak(utterance);
    },
    [speakSlower, speechSupported]
  );

  const repeatLast = useCallback(() => {
    if (lastSpokenRef.current) {
      speak(lastSpokenRef.current, lastSpokenLangRef.current, { autoReopenMic: false });
    }
  }, [speak]);

  const startCall = useCallback(
    (greetingText, langId) => {
      setCallActive(true);
      callActiveRef.current = true;
      speak(greetingText, langId, { autoReopenMic: true });
    },
    [speak]
  );

  const endCall = useCallback(() => {
    setCallActive(false);
    callActiveRef.current = false;
    stopListening();
    stopSpeaking();
    setStatus('idle');
  }, [stopListening, stopSpeaking]);

  const pauseAutoListen = useCallback(() => {
    setCallActive(false);
    callActiveRef.current = false;
    stopListening();
  }, [stopListening]);

  return {
    status,
    interimTranscript,
    speechSupported,
    speakSlower,
    setSpeakSlower,
    callActive,
    callSeconds,
    marathiFallbackNotice,
    providerNotice: defaultSpeechProvider.statusNotice,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    repeatLast,
    startCall,
    endCall,
    pauseAutoListen
  };
}
