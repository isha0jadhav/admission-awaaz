import React, { useState, useMemo } from 'react';
import {
  PhoneCall,
  Clock,
  Globe,
  CheckCircle2,
  Circle,
  Download,
  RotateCcw,
  BarChart3,
  Activity,
  Languages,
  AlertTriangle
} from 'lucide-react';
import { LANGUAGE_META } from '../engine/languageDetector';
import { exportTicketsToCsv } from '../utils/storage';

const REASON_STYLE = {
  'Outside verified sheet': 'bg-[#C6A66A]/25 text-[#15283B]',
  'Caller asked for a human': 'bg-[#2E6F6D]/15 text-[#2E6F6D]',
  'Audio unclear': 'bg-amber-100 text-amber-900'
};

export default function CounsellorView({
  callbacks,
  analytics,
  onToggleResolved,
  onResetDemo
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'resolved'

  const pendingCount = useMemo(
    () => callbacks.filter((c) => !c.resolved).length,
    [callbacks]
  );

  const filteredTickets = useMemo(() => {
    if (filter === 'pending') return callbacks.filter((c) => !c.resolved);
    if (filter === 'resolved') return callbacks.filter((c) => c.resolved);
    return callbacks;
  }, [callbacks, filter]);

  const resolvedPct =
    analytics.totalCalls > 0
      ? Math.round((analytics.aiResolvedCalls / analytics.totalCalls) * 100)
      : 0;

  const topTopic = useMemo(() => {
    const entries = Object.entries(analytics.topicCounts || {});
    if (entries.length === 0) return 'Fees';
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0].replace(/_/g, ' ');
  }, [analytics.topicCounts]);

  const languageMixSummary = useMemo(() => {
    const counts = analytics.languageCounts || {};
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0) || 1;
    return Object.entries(counts)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, n]) => `${LANGUAGE_META[k]?.label || k} ${Math.round((n / total) * 100)}%`)
      .join(' · ');
  }, [analytics.languageCounts]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#15283B]/15 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#15283B]">Counsellor Dashboard & Callback Queue</h2>
          <p className="text-sm text-[#15283B]/70 mt-1">
            Escalations logged automatically whenever a question is outside the verified sheet, audio is unclear, or a family requests a human counsellor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportTicketsToCsv(callbacks)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#2E6F6D] text-white hover:bg-[#2E6F6D]/90 transition"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10 transition"
          >
            <RotateCcw className="w-4 h-4" />
            Reset demo data
          </button>
        </div>
      </div>

      {/* Analytics Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#15283B]/15 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#15283B]/60 uppercase">
            <Activity className="w-3.5 h-3.5 text-[#2E6F6D]" />
            Calls Handled
          </div>
          <div className="text-2xl font-extrabold text-[#15283B] mt-1">{analytics.totalCalls}</div>
        </div>

        <div className="bg-white border border-[#15283B]/15 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#15283B]/60 uppercase">
            <BarChart3 className="w-3.5 h-3.5 text-[#2E6F6D]" />
            Resolved by AI
          </div>
          <div className="text-2xl font-extrabold text-[#2E6F6D] mt-1">{resolvedPct}%</div>
        </div>

        <div className="bg-white border border-[#15283B]/15 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#15283B]/60 uppercase">
            <AlertTriangle className="w-3.5 h-3.5 text-[#C6A66A]" />
            Callbacks Pending
          </div>
          <div className="text-2xl font-extrabold text-[#15283B] mt-1">{pendingCount}</div>
        </div>

        <div className="bg-white border border-[#15283B]/15 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#15283B]/60 uppercase">
            <PhoneCall className="w-3.5 h-3.5 text-[#2E6F6D]" />
            Top Topic
          </div>
          <div className="text-lg font-extrabold text-[#15283B] mt-1 capitalize truncate">
            {topTopic}
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white border border-[#15283B]/15 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#15283B]/60 uppercase">
            <Languages className="w-3.5 h-3.5 text-[#2E6F6D]" />
            Language Mix
          </div>
          <div className="text-xs sm:text-sm font-bold text-[#15283B] mt-1.5 leading-snug">
            {languageMixSummary || 'Hinglish 100%'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All (${callbacks.length})` },
          { id: 'pending', label: `Pending (${pendingCount})` },
          { id: 'resolved', label: `Called back (${callbacks.length - pendingCount})` }
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition ${
              filter === item.id
                ? 'bg-[#15283B] text-white'
                : 'bg-white border border-[#15283B]/15 text-[#15283B] hover:bg-[#15283B]/5'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Ticket List */}
      {filteredTickets.length === 0 ? (
        <div className="bg-white border border-[#15283B]/15 rounded-2xl p-8 text-center text-[#15283B]/65">
          No tickets in this filter. Ask an out-of-scope question like bus routes to test automatic counsellor handoff.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTickets.map((cb) => {
            const langLabel = LANGUAGE_META[cb.language]?.label || cb.language;
            const reasonClass = REASON_STYLE[cb.reason] || 'bg-[#F5F3ED] text-[#15283B]';
            return (
              <article
                key={cb.id}
                className={`bg-white border rounded-2xl p-4 shadow-sm transition ${
                  cb.resolved ? 'border-[#2E6F6D]/30 opacity-80' : 'border-[#15283B]/15'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#15283B] text-white">
                      {cb.id}
                    </span>
                    {cb.isDemo && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#C6A66A]/30 text-[#15283B]">
                        Demo
                      </span>
                    )}
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${reasonClass}`}>
                      {cb.reason}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[#15283B]/65 font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
                      {langLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {cb.time}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm mb-2.5">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#15283B]">
                    <PhoneCall className="w-4 h-4 text-[#2E6F6D]" />
                    {cb.callerId}
                  </span>
                  <span className="text-xs text-[#15283B]/60">
                    ({cb.callerLabel || 'demo caller ID; in production this comes from the phone call itself'})
                  </span>
                </div>

                <div className="bg-[#F5F3ED] rounded-xl p-3 text-sm text-[#15283B] font-medium mb-3">
                  "{cb.question}"
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {cb.slots?.course && (
                      <span className="px-2.5 py-1 rounded-md bg-[#2E6F6D]/10 text-[#2E6F6D] font-semibold">
                        Branch: {cb.slots.course.toUpperCase()}
                      </span>
                    )}
                    {cb.slots?.percentage !== null && cb.slots?.percentage !== undefined && (
                      <span className="px-2.5 py-1 rounded-md bg-[#15283B]/10 text-[#15283B] font-semibold">
                        12th: {cb.slots.percentage}%
                      </span>
                    )}
                    {cb.slots?.category && (
                      <span className="px-2.5 py-1 rounded-md bg-[#C6A66A]/25 text-[#15283B] font-semibold">
                        Category: {cb.slots.category}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleResolved(cb.id)}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                      cb.resolved
                        ? 'bg-[#2E6F6D]/15 text-[#2E6F6D]'
                        : 'bg-[#15283B] text-white hover:bg-[#15283B]/90'
                    }`}
                  >
                    {cb.resolved ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Called back
                      </>
                    ) : (
                      <>
                        <Circle className="w-4 h-4" />
                        Mark called back
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
