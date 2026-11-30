import React, { useState } from 'react';
import { X, Copy, Check, MessageCircle } from 'lucide-react';

export default function WhatsAppPreviewModal({ data, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!data) return null;

  const plainText = [
    `*${data.institute} — Admission Summary (Demo data)*`,
    `Branch: ${data.branch}`,
    `Tuition Fee: ${data.tuitionFee}`,
    `Hostel + Mess: ${data.hostelFee}`,
    `Total (with Hostel): ${data.totalWithHostel}`,
    `Category: ${data.category}`,
    `Scholarship: ${data.scholarship}`,
    '',
    '*Documents to Carry:*',
    ...data.documents.map((d) => `- ${d}`),
    '',
    '*Important Deadlines:*',
    ...data.deadlines.map((d) => `- ${d}`),
    '',
    `Source: ${data.sourceTag}`
  ].join('\n');

  const handleCopy = () => {
    navigator.clipboard?.writeText(plainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="WhatsApp admission summary preview"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-xl border border-[#15283B]/15">
        <div className="bg-[#15283B] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#C6A66A]" />
            <div>
              <div className="font-bold text-sm">Admission Awaaz — WhatsApp Summary</div>
              <div className="text-xs text-white/75">Post-Call Checklist Preview · Demo data</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl hover:bg-white/15"
            aria-label="Close WhatsApp preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-[#F5F3ED] max-h-[65vh] overflow-y-auto">
          <div className="bg-white border border-[#2E6F6D]/30 text-[#15283B] rounded-xl p-3.5 text-sm shadow-sm space-y-2">
            <div className="font-bold text-base">{data.institute}</div>
            <div className="space-y-1">
              <div><strong>Branch:</strong> {data.branch}</div>
              <div><strong>Tuition Fee:</strong> {data.tuitionFee}</div>
              <div><strong>Hostel + Mess:</strong> {data.hostelFee}</div>
              <div><strong>Combined Total:</strong> {data.totalWithHostel}</div>
              <div><strong>Scholarship:</strong> {data.scholarship}</div>
            </div>
            <div className="pt-2 border-t border-[#15283B]/10">
              <div className="font-semibold mb-1">Documents Required:</div>
              <ul className="list-disc pl-5 space-y-0.5 text-xs">
                {data.documents.map((doc, idx) => (
                  <li key={idx}>{doc}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[#15283B]/10">
              <div className="font-semibold mb-1">Deadlines:</div>
              <ul className="list-disc pl-5 space-y-0.5 text-xs">
                {data.deadlines.map((dl, idx) => (
                  <li key={idx}>{dl}</li>
                ))}
              </ul>
            </div>
            <div className="text-[11px] text-[#15283B]/60 pt-1">
              Verified from: {data.sourceTag} (Demo data)
            </div>
          </div>
        </div>

        <div className="p-3 bg-white flex items-center justify-end gap-2 border-t border-[#15283B]/10">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[#2E6F6D] text-white hover:bg-[#2E6F6D]/90"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied Checklist' : 'Copy Summary'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#F5F3ED] text-[#15283B] hover:bg-[#15283B]/10"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
