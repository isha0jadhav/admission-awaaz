import React from 'react';
import {
  Volume2,
  Gauge,
  PhoneCall,
  MessageCircle,
  ShieldCheck,
  BadgeCheck
} from 'lucide-react';

export default function AnswerCard({
  card,
  speakSlower,
  onRepeat,
  onToggleSlower,
  onRequestCounsellor,
  onOpenWhatsApp,
  hasWhatsApp
}) {
  if (!card) return null;

  return (
    <section
      aria-label="Verified answer card"
      className="bg-white border border-[#15283B]/15 rounded-2xl p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#2E6F6D] shrink-0" />
          <h2 className="font-bold text-lg text-[#15283B] leading-snug">{card.title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#C6A66A]/25 text-[#15283B]">
            <BadgeCheck className="w-3.5 h-3.5 text-[#15283B]" />
            Demo data
          </span>
          {card.sourceTag && (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#2E6F6D]/10 text-[#2E6F6D]">
              {card.sourceTag}
            </span>
          )}
        </div>
      </div>

      {card.highlights && card.highlights.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
          {card.highlights.map((item, idx) => (
            <div
              key={idx}
              className="bg-[#F5F3ED] rounded-xl px-3.5 py-2.5 border border-[#15283B]/10"
            >
              <div className="text-[11px] uppercase tracking-wide text-[#15283B]/60 font-bold">
                {item.label}
              </div>
              <div className="text-sm sm:text-base font-semibold text-[#15283B] mt-0.5 leading-snug">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-3 border-t border-[#15283B]/10">
        <button
          type="button"
          onClick={onRepeat}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10 transition"
        >
          <Volume2 className="w-4 h-4" />
          Repeat
        </button>

        <button
          type="button"
          onClick={onToggleSlower}
          className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
            speakSlower
              ? 'bg-[#2E6F6D] text-white'
              : 'bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10'
          }`}
        >
          <Gauge className="w-4 h-4" />
          {speakSlower ? 'Speak Slower: ON' : 'Speak Slower'}
        </button>

        <button
          type="button"
          onClick={onRequestCounsellor}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#15283B] text-white hover:bg-[#15283B]/90 transition"
        >
          <PhoneCall className="w-4 h-4" />
          Talk to a Counsellor
        </button>

        {hasWhatsApp && (
          <button
            type="button"
            onClick={onOpenWhatsApp}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#2E6F6D]/15 text-[#15283B] hover:bg-[#2E6F6D]/25 transition"
          >
            <MessageCircle className="w-4 h-4 text-[#2E6F6D]" />
            WhatsApp Summary
          </button>
        )}
      </div>
    </section>
  );
}
