import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  PhoneCall,
  Volume2,
  VolumeX,
  Send,
  RotateCcw,
  Users,
  Headphones,
  Sparkles,
  Keyboard,
  ShieldCheck,
  Lock,
  Info,
  AlertTriangle,
  Timer,
  Languages,
  MessageCircle,
  BadgeCheck,
  GraduationCap,
  IndianRupee,
  CalendarDays,
  ClipboardList,
  Building2
} from 'lucide-react';
import kb from './data/knowledgeBase.json';
import { LANGUAGE_META } from './engine/languageDetector';
import {
  INITIAL_GREETING,
  createInitialSessionState,
  processCallerTurn,
  createAudioUnclearCallback
} from './engine/counsellorEngine';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import {
  generateDemoCallerId,
  loadTickets,
  saveTickets,
  loadAnalytics,
  saveAnalytics,
  resetDemoStorage
} from './utils/storage';
import AnswerCard from './components/AnswerCard';
import WhatsAppPreviewModal from './components/WhatsAppPreviewModal';
import CounsellorView from './components/CounsellorView';

const INSTITUTE_NAME =
  (import.meta.env.VITE_INSTITUTE_NAME || '').trim() ||
  `${kb.institute.name} (${kb.institute.shortName})`;

function formatTimer(totalSec) {
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('caller'); // 'caller' | 'counsellor'
  const [demoCallerId] = useState(() => generateDemoCallerId());
  const [session, setSession] = useState(() =>
    createInitialSessionState('hinglish', demoCallerId)
  );
  const [messages, setMessages] = useState(() => [
    {
      role: 'assistant',
      text: INITIAL_GREETING.hinglish,
      lang: 'hinglish',
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [latestCard, setLatestCard] = useState({
    title: `${kb.institute.shortName} Verified Admission Desk (2026–27)`,
    sourceTag: kb.institute.sourceTag,
    isDemoData: true,
    highlights: [
      { label: 'B.Tech Programs', value: 'Computer (120), IT (60), Mechanical (60)' },
      { label: 'Verified Topics', value: 'Fees, Hostel, Cutoffs, Eligibility, Scholarships, Placements, Refund & Deadlines' }
    ]
  });

  const [simulateNoise, setSimulateNoise] = useState(false);
  const [showTextBox, setShowTextBox] = useState(false);
  const [showCallbackShortcut, setShowCallbackShortcut] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [whatsappModal, setWhatsappModal] = useState(null);
  const [lastWhatsAppData, setLastWhatsAppData] = useState(null);
  const [callbacks, setCallbacks] = useState(() => loadTickets());
  const [analytics, setAnalytics] = useState(() => loadAnalytics());
  const [announcement, setAnnouncement] = useState('Voice admission helpline ready.');

  const chatEndRef = useRef(null);
  const sessionRef = useRef(session);
  const noiseRef = useRef(simulateNoise);
  const speakRef = useRef(null);
  const pauseAutoListenRef = useRef(null);
  const voiceRef = useRef(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    noiseRef.current = simulateNoise;
  }, [simulateNoise]);

  useEffect(() => {
    saveTickets(callbacks);
  }, [callbacks]);

  useEffect(() => {
    saveAnalytics(analytics);
  }, [analytics]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const recordAnalytics = useCallback((topic, countAsEnquiry, aiResolved, lang) => {
    if (!countAsEnquiry || !topic || topic === 'privacy') return;
    setAnalytics((prev) => {
      const nextTopics = { ...(prev.topicCounts || {}) };
      if (topic !== 'noise' && topic !== 'clarification' && topic !== 'closing' && topic !== 'greeting') {
        nextTopics[topic] = (nextTopics[topic] || 0) + 1;
      }
      const nextLangs = { ...(prev.languageCounts || {}) };
      if (lang) {
        nextLangs[lang] = (nextLangs[lang] || 0) + 1;
      }
      return {
        totalCalls: prev.totalCalls + 1,
        aiResolvedCalls: prev.aiResolvedCalls + (aiResolved ? 1 : 0),
        topicCounts: nextTopics,
        languageCounts: nextLangs
      };
    });
  }, []);

  const appendUniqueCallback = useCallback((ticket) => {
    if (!ticket) return;
    setCallbacks((prev) => {
      const latest = prev[0];
      if (
        latest &&
        !latest.isDemo &&
        latest.question === ticket.question &&
        latest.reason === ticket.reason &&
        latest.time === ticket.time
      ) {
        return prev;
      }
      return [ticket, ...prev];
    });
  }, []);

  const handleTurn = useCallback(
    (utterance, confidence = 0.95, forceNoise = false) => {
      const now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const isNoisy = forceNoise || noiseRef.current;

      const result = processCallerTurn(utterance, sessionRef.current, {
        confidence: isNoisy ? 0.45 : confidence,
        simulatedNoise: isNoisy
      });

      // Privacy guard: NEVER store raw Aadhaar/OTP digits anywhere
      if (result.blockedSensitive) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'system',
            text: 'Privacy protection blocked sensitive ID or OTP digits. Nothing was saved.',
            time: now
          },
          {
            role: 'assistant',
            text: result.spokenText,
            lang: result.nextState.language,
            time: now
          }
        ]);
        if (result.card) setLatestCard(result.card);
        setAnnouncement('Privacy guard active. Nothing was stored.');
        if (speakRef.current) {
          speakRef.current(result.spokenText, result.nextState.language, { autoReopenMic: true });
        }
        return;
      }

      if (utterance) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'user',
            text: isNoisy ? `${utterance} [noisy audio]` : utterance,
            time: now
          }
        ]);
      }

      setSession(result.nextState);
      sessionRef.current = result.nextState;

      if (result.card) setLatestCard(result.card);
      if (result.showTextFallback) setShowTextBox(true);
      if (result.offerCallback) setShowCallbackShortcut(true);
      if (result.whatsappData) setLastWhatsAppData(result.whatsappData);
      if (result.openWhatsApp) setWhatsappModal(result.openWhatsApp);
      if (result.newCallback) {
        appendUniqueCallback(result.newCallback);
      }

      if (result.stopAutoListen && pauseAutoListenRef.current) {
        pauseAutoListenRef.current();
      }

      recordAnalytics(
        result.topic,
        Boolean(result.countAsEnquiry),
        Boolean(result.aiResolved),
        result.nextState.language
      );

      if (result.spokenText) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: result.spokenText,
            lang: result.nextState.language,
            time: now
          }
        ]);
        setAnnouncement(result.spokenText);
        if (speakRef.current) {
          speakRef.current(result.spokenText, result.nextState.language, {
            autoReopenMic: !result.stopAutoListen
          });
        }
      }
    },
    [appendUniqueCallback, recordAnalytics]
  );

  const handleNoSpeech = useCallback(() => {
    handleTurn('', 0.2, true);
  }, [handleTurn]);

  const voice = useVoiceEngine({
    language: session.language,
    onFinalTranscript: (text, confidence) => handleTurn(text, confidence, false),
    onNoSpeech: handleNoSpeech
  });

  useEffect(() => {
    speakRef.current = voice.speak;
    pauseAutoListenRef.current = voice.pauseAutoListen;
    voiceRef.current = voice;
  }, [voice]);

  // Global keyboard shortcuts: Space toggles mic (unless typing); Esc stops listening / closes modal
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const isTyping =
        tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

      if (e.key === 'Escape') {
        if (whatsappModal) {
          setWhatsappModal(null);
          return;
        }
        voiceRef.current?.stopListening();
        setAnnouncement('Stopped listening.');
        return;
      }

      if (e.code === 'Space' && !isTyping && activeTab === 'caller' && !whatsappModal) {
        e.preventDefault();
        if (voiceRef.current?.status === 'listening') {
          voiceRef.current.stopListening();
        } else {
          voiceRef.current?.startListening();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, whatsappModal]);

  const handleMicClick = () => {
    if (voice.status === 'listening') {
      voice.stopListening();
    } else {
      voice.startListening();
    }
  };

  const handleStartOrEndCall = () => {
    if (voice.callActive) {
      voice.endCall();
      setAnnouncement('Call ended.');
    } else {
      setShowCallbackShortcut(false);
      const greeting = INITIAL_GREETING[session.language] || INITIAL_GREETING.hinglish;
      setAnnouncement('Hands-free call started.');
      voice.startCall(greeting, session.language);
    }
  };

  const handleLanguageOverride = (langId) => {
    const updated = { ...sessionRef.current, language: langId };
    setSession(updated);
    sessionRef.current = updated;
    const greeting = INITIAL_GREETING[langId] || INITIAL_GREETING.hinglish;
    setAnnouncement(`Language switched to ${LANGUAGE_META[langId]?.label || langId}.`);
    voice.speak(greeting, langId, { autoReopenMic: voice.callActive });
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    if (!typedInput.trim()) return;
    handleTurn(typedInput.trim(), 0.99, false);
    setTypedInput('');
  };

  const handleAudioUnclearCallback = () => {
    const now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const res = createAudioUnclearCallback(sessionRef.current);
    appendUniqueCallback(res.newCallback);
    setLatestCard(res.card);
    setShowCallbackShortcut(false);
    setMessages((prev) => [
      ...prev,
      {
        role: 'assistant',
        text: res.spokenText,
        lang: res.nextState.language,
        time: now
      }
    ]);
    recordAnalytics('handoff', true, false, res.nextState.language);
    voice.speak(res.spokenText, res.nextState.language, { autoReopenMic: false });
  };

  const handleRequestCounsellorButton = () => {
    handleTurn('Talk to a counsellor', 0.99, false);
  };

  const handleResetSession = () => {
    voice.endCall();
    const fresh = createInitialSessionState(session.language, demoCallerId);
    setSession(fresh);
    sessionRef.current = fresh;
    setShowCallbackShortcut(false);
    setLastWhatsAppData(null);
    setMessages([
      {
        role: 'assistant',
        text: INITIAL_GREETING[session.language] || INITIAL_GREETING.hinglish,
        lang: session.language,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setLatestCard({
      title: `${kb.institute.shortName} Verified Admission Desk (2026–27)`,
      sourceTag: kb.institute.sourceTag,
      isDemoData: true,
      highlights: [
        { label: 'B.Tech Programs', value: 'Computer (120), IT (60), Mechanical (60)' },
        { label: 'Verified Topics', value: 'Fees, Hostel, Cutoffs, Eligibility, Scholarships, Placements, Refund & Deadlines' }
      ]
    });
  };

  const handleResetDemoData = () => {
    const { tickets, analytics: freshAnalytics } = resetDemoStorage();
    setCallbacks(tickets);
    setAnalytics(freshAnalytics);
  };

  const pendingCallbacksCount = callbacks.filter((c) => !c.resolved).length;
  const activeLangMeta = LANGUAGE_META[session.language] || LANGUAGE_META.hinglish;

  const statusLabel = {
    idle: 'Ready',
    listening: 'Listening',
    thinking: 'Checking sheet',
    speaking: 'Speaking'
  }[voice.status] || 'Ready';

  const hasProfileDetails = Boolean(
    session.callerName ||
      session.slots.course ||
      session.slots.percentage !== null ||
      session.slots.category ||
      session.slots.examGiven ||
      session.slots.incomeLakhs !== null
  );

  return (
    <div className="min-h-screen bg-[#F5F3ED] text-[#15283B] flex flex-col">
      {/* Screen-reader live status announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`${statusLabel}. ${announcement}`}
      </div>

      {/* Institutional Header */}
      <header className="bg-[#15283B] text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#2E6F6D] flex items-center justify-center shadow shrink-0">
              <Headphones className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight tracking-tight">
                Admission Awaaz
              </h1>
              <p className="text-xs text-white/80">
                {INSTITUTE_NAME} · 24/7 Admissions Voice Helpline
              </p>
            </div>
          </div>

          <nav aria-label="Primary view switcher" className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('caller')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                activeTab === 'caller' ? 'bg-white text-[#15283B]' : 'text-white/90 hover:text-white'
              }`}
            >
              Caller View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('counsellor')}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                activeTab === 'counsellor' ? 'bg-white text-[#15283B]' : 'text-white/90 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              Counsellor View
              {pendingCallbacksCount > 0 && (
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-[#C6A66A] text-[#15283B] font-extrabold">
                  {pendingCallbacksCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-5 pb-10 space-y-4">
        {/* Hero Banner + Trust Badges */}
        <section className="bg-white border border-[#15283B]/15 rounded-2xl px-4 sm:px-6 py-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <p className="text-lg sm:text-2xl font-extrabold text-[#15283B] tracking-tight">
              Ask in your language. Get verified answers. 24/7.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-[#2E6F6D]/10 text-[#2E6F6D]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified sheet only
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-[#15283B]/10 text-[#15283B]">
                <Lock className="w-3.5 h-3.5" />
                No Aadhaar or OTP
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-[#C6A66A]/25 text-[#15283B]">
                <PhoneCall className="w-3.5 h-3.5" />
                Human handoff
              </span>
            </div>
          </div>

          <div className="flex items-center md:justify-end">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15283B]/70 bg-[#F5F3ED] px-3 py-1.5 rounded-xl border border-[#15283B]/10">
              <Info className="w-3.5 h-3.5 text-[#2E6F6D] shrink-0" />
              {voice.providerNotice}
            </span>
          </div>
        </section>

        {/* Unsupported SpeechRecognition Banner */}
        {!voice.speechSupported && (
          <div
            role="status"
            className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-sm font-semibold"
          >
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
            <span>
              Use Chrome or Edge for live voice. Quick demo prompts and typing below work in every browser.
            </span>
          </div>
        )}

        {/* Marathi TTS Fallback Notice */}
        {voice.marathiFallbackNotice && session.language === 'marathi' && (
          <div className="bg-[#C6A66A]/20 border border-[#C6A66A]/50 text-[#15283B] rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-semibold">
            <Info className="w-4 h-4 shrink-0" />
            <span>Marathi voice is not installed on this device; speaking Marathi with the Hindi voice.</span>
          </div>
        )}

        {activeTab === 'counsellor' ? (
          <CounsellorView
            callbacks={callbacks}
            analytics={analytics}
            onToggleResolved={(id) =>
              setCallbacks((prev) =>
                prev.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c))
              )
            }
            onResetDemo={handleResetDemoData}
          />
        ) : (
          /* Two-Column Desktop Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Established Voice Helpline Console + Live Transcript */}
            <div className="lg:col-span-6 space-y-4">
              <section
                aria-label="Voice helpline console"
                className="bg-white border border-[#15283B]/15 rounded-3xl p-5 shadow-sm"
              >
                {/* Language Bar + New Call */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#15283B]/10">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15283B]/65 mr-0.5">
                      <Languages className="w-3.5 h-3.5 text-[#2E6F6D]" />
                      Language:
                    </span>
                    {Object.values(LANGUAGE_META).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => handleLanguageOverride(lang.id)}
                        className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold transition ${
                          session.language === lang.id
                            ? 'bg-[#2E6F6D] text-white shadow-sm'
                            : 'bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetSession}
                    title="Start fresh call"
                    className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F3ED] hover:bg-[#15283B]/10 text-xs font-bold text-[#15283B] transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    New Call
                  </button>
                </div>

                {/* Hands-Free Start/End Call + Clean Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <button
                    type="button"
                    onClick={handleStartOrEndCall}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition shadow-sm ${
                      voice.callActive
                        ? 'bg-[#C0392B] text-white hover:bg-[#A93226]'
                        : 'bg-[#2E6F6D] text-white hover:bg-[#255B59]'
                    }`}
                  >
                    {voice.callActive ? (
                      <>
                        <PhoneOff className="w-4 h-4" />
                        End call
                      </>
                    ) : (
                      <>
                        <Phone className="w-4 h-4" />
                        Start call (Hands-free)
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    {voice.callActive && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full bg-[#15283B] text-white">
                        <Timer className="w-3.5 h-3.5 text-[#C6A66A]" />
                        {formatTimer(voice.callSeconds)}
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full ${
                        voice.status === 'listening'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : voice.status === 'speaking'
                          ? 'bg-[#2E6F6D]/15 text-[#2E6F6D]'
                          : voice.status === 'thinking'
                          ? 'bg-[#C6A66A]/25 text-[#15283B]'
                          : 'bg-[#F5F3ED] text-[#15283B]'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>

                {/* Central Mic + Waveform */}
                <div className="flex flex-col items-center justify-center py-3 text-center">
                  <button
                    type="button"
                    onClick={handleMicClick}
                    className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center text-white shadow-lg transition transform active:scale-95 ${
                      voice.status === 'listening'
                        ? 'bg-[#C0392B] mic-listening'
                        : voice.status === 'speaking'
                        ? 'bg-[#2E6F6D]'
                        : 'bg-[#15283B] hover:bg-[#2E6F6D]'
                    }`}
                    aria-label={voice.status === 'listening' ? 'Stop listening' : 'Tap to speak'}
                  >
                    {voice.status === 'listening' ? (
                      <MicOff className="w-10 h-10 sm:w-12 sm:h-12" />
                    ) : (
                      <Mic className="w-10 h-10 sm:w-12 sm:h-12" />
                    )}
                  </button>

                  {voice.status === 'listening' && (
                    <div aria-hidden="true" className="flex items-center justify-center gap-1.5 h-7 mt-3">
                      <span className="wave-bar" />
                      <span className="wave-bar" />
                      <span className="wave-bar" />
                      <span className="wave-bar" />
                      <span className="wave-bar" />
                    </div>
                  )}

                  <p className="mt-3 text-base font-bold text-[#15283B]">
                    {voice.status === 'listening'
                      ? `Listening in ${activeLangMeta.label}... speak naturally`
                      : voice.status === 'speaking'
                      ? 'Speaking... tap mic anytime to interrupt'
                      : voice.status === 'thinking'
                      ? 'Checking verified admission sheet...'
                      : 'Tap the mic and ask your admission question'}
                  </p>

                  {voice.interimTranscript && (
                    <div className="mt-2.5 px-4 py-2 rounded-xl bg-[#F5F3ED] text-sm font-semibold text-[#15283B] max-w-md border border-[#15283B]/10">
                      "{voice.interimTranscript}..."
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2 mt-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        voice.speak(INITIAL_GREETING[session.language], session.language, {
                          autoReopenMic: false
                        })
                      }
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10"
                    >
                      <Volume2 className="w-4 h-4" />
                      Play Greeting
                    </button>

                    {voice.status === 'speaking' && (
                      <button
                        type="button"
                        onClick={voice.stopSpeaking}
                        className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-red-50 text-red-700"
                      >
                        <VolumeX className="w-4 h-4" />
                        Stop Audio
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowTextBox((s) => !s)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10"
                    >
                      <Keyboard className="w-4 h-4" />
                      {showTextBox ? 'Hide Typing' : 'Type Question'}
                    </button>
                  </div>
                </div>

                {/* Caller Profile Strip (shows only when details are shared) */}
                {hasProfileDetails && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-3 mt-2 border-t border-[#15283B]/10 text-xs">
                    <span className="text-[#15283B]/65 font-bold">Caller Profile:</span>
                    {session.callerName && (
                      <span className="px-2.5 py-1 rounded-full bg-[#15283B] text-white font-bold">
                        {session.callerName}
                      </span>
                    )}
                    {session.slots.course && (
                      <span className="px-2.5 py-1 rounded-full bg-[#2E6F6D]/10 text-[#2E6F6D] font-bold">
                        {kb.courses[session.slots.course].shortName}
                      </span>
                    )}
                    {session.slots.percentage !== null && (
                      <span className="px-2.5 py-1 rounded-full bg-[#15283B]/10 text-[#15283B] font-bold">
                        12th: {session.slots.percentage}%
                      </span>
                    )}
                    {session.slots.category && (
                      <span className="px-2.5 py-1 rounded-full bg-[#C6A66A]/25 text-[#15283B] font-bold">
                        {session.slots.category}
                      </span>
                    )}
                    {session.slots.examGiven && (
                      <span className="px-2.5 py-1 rounded-full bg-[#2E6F6D]/10 text-[#2E6F6D] font-bold">
                        {session.slots.examGiven}
                      </span>
                    )}
                    {session.slots.incomeLakhs !== null && (
                      <span className="px-2.5 py-1 rounded-full bg-[#15283B]/10 text-[#15283B] font-bold">
                        Income: ₹{session.slots.incomeLakhs}L
                      </span>
                    )}
                  </div>
                )}

                {/* Request Callback Banner after 2 unclear listens */}
                {showCallbackShortcut && (
                  <div className="mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-amber-950">
                      Background noise detected. Type your question below or request a human callback.
                    </span>
                    <button
                      type="button"
                      onClick={handleAudioUnclearCallback}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15283B] text-white text-xs sm:text-sm font-bold hover:bg-[#15283B]/90"
                    >
                      <PhoneCall className="w-4 h-4" />
                      Request callback
                    </button>
                  </div>
                )}
              </section>

              {/* Live Call Transcript + Typing Input */}
              <section
                aria-label="Live call transcript"
                className="bg-white border border-[#15283B]/15 rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#15283B]/65">
                    Live Call Transcript
                  </h2>
                  <span className="text-[11px] font-medium text-[#15283B]/55">
                    Space: mic · Esc: stop
                  </span>
                </div>

                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex ${
                        m.role === 'user'
                          ? 'justify-end'
                          : m.role === 'system'
                          ? 'justify-center'
                          : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm sm:text-base leading-snug ${
                          m.role === 'user'
                            ? 'bg-[#15283B] text-white rounded-br-sm'
                            : m.role === 'system'
                            ? 'bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold'
                            : 'bg-[#F5F3ED] text-[#15283B] rounded-bl-sm border border-[#15283B]/10'
                        }`}
                      >
                        <div>{m.text}</div>
                        {m.role !== 'system' && (
                          <div
                            className={`text-[10px] mt-1 ${
                              m.role === 'user' ? 'text-white/65 text-right' : 'text-[#15283B]/55'
                            }`}
                          >
                            {m.role === 'user'
                              ? session.callerName || 'Caller'
                              : 'Admission Awaaz'}{' '}
                            · {m.time}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {showTextBox && (
                  <form
                    onSubmit={handleTypedSubmit}
                    className="mt-3 pt-3 border-t border-[#15283B]/10 flex gap-2"
                  >
                    <input
                      type="text"
                      value={typedInput}
                      onChange={(e) => setTypedInput(e.target.value)}
                      placeholder="Type in Hindi, Marathi, Hinglish, or English..."
                      aria-label="Type your admission question"
                      className="flex-1 min-h-[44px] rounded-xl border border-[#15283B]/20 px-3.5 py-2 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-[#2E6F6D]"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E6F6D] text-white font-bold text-sm hover:bg-[#2E6F6D]/90"
                    >
                      <Send className="w-4 h-4" />
                      Send
                    </button>
                  </form>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Verified Information Desk */}
            <div className="lg:col-span-6 space-y-4">
              {/* Verified Answer Card */}
              <AnswerCard
                card={latestCard}
                speakSlower={voice.speakSlower}
                onRepeat={voice.repeatLast}
                onToggleSlower={() => voice.setSpeakSlower((s) => !s)}
                onRequestCounsellor={handleRequestCounsellorButton}
                onOpenWhatsApp={() => setWhatsappModal(lastWhatsAppData)}
                hasWhatsApp={Boolean(lastWhatsAppData)}
              />

              {/* 8 Quick Demo Prompts + Discreet Noisy Audio Test Toggle */}
              <section
                aria-label="Quick voice demo prompts"
                className="bg-white border border-[#15283B]/15 rounded-2xl p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#15283B]/70">
                    <Sparkles className="w-4 h-4 text-[#C6A66A]" />
                    Quick Demo Prompts
                  </div>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-[#15283B]/80">
                    <input
                      type="checkbox"
                      checked={simulateNoise}
                      onChange={(e) => setSimulateNoise(e.target.checked)}
                      className="rounded accent-[#2E6F6D] w-4 h-4"
                    />
                    Simulate noisy audio
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {kb.sampleQuestions.map((sq, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleTurn(sq.text, 0.96, false)}
                      className="min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#F5F3ED] hover:bg-[#2E6F6D] hover:text-white text-[#15283B] transition border border-[#15283B]/10"
                    >
                      {sq.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* How-It-Works Strip */}
              <section
                aria-label="How Admission Awaaz works"
                className="bg-white border border-[#15283B]/15 rounded-2xl p-4 shadow-sm"
              >
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#15283B]/65 mb-3">
                  How It Works
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-[#F5F3ED] rounded-xl p-3 border border-[#15283B]/10">
                    <Mic className="w-5 h-5 text-[#2E6F6D] mb-1.5" />
                    <div className="font-bold text-sm text-[#15283B]">1. Ask</div>
                    <p className="text-xs text-[#15283B]/70 mt-0.5">
                      Speak naturally in Hindi, Marathi, Hinglish or English
                    </p>
                  </div>
                  <div className="bg-[#F5F3ED] rounded-xl p-3 border border-[#15283B]/10">
                    <BadgeCheck className="w-5 h-5 text-[#2E6F6D] mb-1.5" />
                    <div className="font-bold text-sm text-[#15283B]">2. Verify</div>
                    <p className="text-xs text-[#15283B]/70 mt-0.5">
                      Confirms marks & category; never guesses
                    </p>
                  </div>
                  <div className="bg-[#F5F3ED] rounded-xl p-3 border border-[#15283B]/10">
                    <ClipboardList className="w-5 h-5 text-[#2E6F6D] mb-1.5" />
                    <div className="font-bold text-sm text-[#15283B]">3. Answer</div>
                    <p className="text-xs text-[#15283B]/70 mt-0.5">
                      Grounded strictly in SIT admission sheet
                    </p>
                  </div>
                  <div className="bg-[#F5F3ED] rounded-xl p-3 border border-[#15283B]/10">
                    <MessageCircle className="w-5 h-5 text-[#2E6F6D] mb-1.5" />
                    <div className="font-bold text-sm text-[#15283B]">4. WhatsApp</div>
                    <p className="text-xs text-[#15283B]/70 mt-0.5">
                      One-tap summary of fees, docs & dates
                    </p>
                  </div>
                </div>
              </section>

              {/* Verified Sheet Quick Reference Topics */}
              <section
                aria-label="Verified sheet quick topics"
                className="bg-white border border-[#15283B]/15 rounded-2xl p-4 shadow-sm"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold text-[#15283B]/85">
                  <button
                    type="button"
                    onClick={() => handleTurn('Compare all branches', 0.99, false)}
                    className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F5F3ED] hover:bg-[#15283B]/10 text-left transition"
                  >
                    <IndianRupee className="w-4 h-4 text-[#2E6F6D] shrink-0" />
                    Compare Fees
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTurn('Computer mein kya padhai hoti hai?', 0.99, false)}
                    className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F5F3ED] hover:bg-[#15283B]/10 text-left transition"
                  >
                    <GraduationCap className="w-4 h-4 text-[#2E6F6D] shrink-0" />
                    Academics
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTurn('Admission process steps kya hain?', 0.99, false)}
                    className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F5F3ED] hover:bg-[#15283B]/10 text-left transition"
                  >
                    <CalendarDays className="w-4 h-4 text-[#2E6F6D] shrink-0" />
                    5-Step Process
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTurn('Campus visit timing kya hai?', 0.99, false)}
                    className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F5F3ED] hover:bg-[#15283B]/10 text-left transition"
                  >
                    <Building2 className="w-4 h-4 text-[#2E6F6D] shrink-0" />
                    Campus Visit
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Exact 3-Line Footer */}
      <footer className="bg-white border-t border-[#15283B]/15 py-5 px-4 text-center text-xs text-[#15283B]/75 space-y-1">
        <p className="font-bold text-[#15283B]">
          Admission Awaaz — voice-first admission counselling for every family
        </p>
        <p>
          Demo data for a fictional institute (Sunrise Institute of Technology). Answers come only from the verified admission sheet. We never ask for Aadhaar numbers, OTPs or phone numbers.
        </p>
        <p>
          Built by Isha Jadhav for the Scaler × Wispr Hackathon 2026 · Best in Chrome or Edge with the microphone allowed
        </p>
      </footer>

      <WhatsAppPreviewModal data={whatsappModal} onClose={() => setWhatsappModal(null)} />
    </div>
  );
}
