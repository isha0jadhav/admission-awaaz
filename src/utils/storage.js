// Safe localStorage persistence (works cleanly even if storage is blocked),
// masked demo caller ID generator, analytics aggregation, and CSV export.

const TICKETS_KEY = 'admission_awaaz_tickets_v3';
const ANALYTICS_KEY = 'admission_awaaz_analytics_v3';

export const DEMO_CALLER_LABEL =
  'demo caller ID; in production this comes from the phone call itself';

export function generateDemoCallerId() {
  const prefixes = ['98', '97', '94', '91', '88', '77'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const tail = String(Math.floor(100 + Math.random() * 900));
  return `+91 ${prefix}••• ••${tail}`;
}

export function getSeededDemoTickets() {
  return [
    {
      id: 'CB-1042',
      callerId: '+91 98••• ••209',
      callerLabel: DEMO_CALLER_LABEL,
      question: 'Kya Shirpur se subah college bus aati hai?',
      reason: 'Outside verified sheet',
      language: 'hinglish',
      time: '07:45 PM',
      slots: { course: 'computer', category: 'OBC', percentage: 76 },
      resolved: false,
      isDemo: true
    },
    {
      id: 'CB-1039',
      callerId: '+91 94••• ••514',
      callerLabel: DEMO_CALLER_LABEL,
      question: 'मला कॉलेज कॅम्पस व्हिजिटसाठी काउंसलरशी बोलायचे आहे.',
      reason: 'Caller asked for a human',
      language: 'marathi',
      time: '06:20 PM',
      slots: { course: 'it', category: 'Open', percentage: 81 },
      resolved: false,
      isDemo: true
    },
    {
      id: 'CB-1034',
      callerId: '+91 88••• ••803',
      callerLabel: DEMO_CALLER_LABEL,
      question: 'Audio unclear after 2 attempts during evening enquiry.',
      reason: 'Audio unclear',
      language: 'hindi',
      time: '05:10 PM',
      slots: { course: 'mechanical', category: 'EWS', percentage: 68 },
      resolved: true,
      isDemo: true
    }
  ];
}

export function getSeededAnalytics() {
  return {
    totalCalls: 14,
    aiResolvedCalls: 11,
    topicCounts: {
      fees: 5,
      eligibility: 4,
      scholarship: 2,
      placements: 2,
      hostel: 1
    },
    languageCounts: {
      hinglish: 7,
      marathi: 4,
      hindi: 2,
      english: 1
    }
  };
}

export function loadTickets() {
  try {
    const raw = window.localStorage.getItem(TICKETS_KEY);
    if (!raw) return getSeededDemoTickets();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getSeededDemoTickets();
  } catch {
    return getSeededDemoTickets();
  }
}

export function saveTickets(tickets) {
  try {
    window.localStorage.setItem(TICKETS_KEY, JSON.stringify(tickets));
  } catch {
    // Storage blocked or quota exceeded; continue smoothly in memory
  }
}

export function loadAnalytics() {
  try {
    const raw = window.localStorage.getItem(ANALYTICS_KEY);
    if (!raw) return getSeededAnalytics();
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.totalCalls === 'number'
      ? parsed
      : getSeededAnalytics();
  } catch {
    return getSeededAnalytics();
  }
}

export function saveAnalytics(analytics) {
  try {
    window.localStorage.setItem(ANALYTICS_KEY, JSON.stringify(analytics));
  } catch {
    // Storage blocked; continue smoothly in memory
  }
}

export function resetDemoStorage() {
  const tickets = getSeededDemoTickets();
  const analytics = getSeededAnalytics();
  saveTickets(tickets);
  saveAnalytics(analytics);
  return { tickets, analytics };
}

export function exportTicketsToCsv(tickets) {
  const headers = [
    'Ticket ID',
    'Caller ID (Demo)',
    'Reason',
    'Status',
    'Language',
    'Branch',
    '12th %',
    'Category',
    'Time',
    'Question',
    'Demo Seed'
  ];

  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = tickets.map((t) => [
    t.id,
    t.callerId,
    t.reason,
    t.resolved ? 'Called back' : 'Pending',
    t.language,
    t.slots?.course || '',
    t.slots?.percentage ?? '',
    t.slots?.category || '',
    t.time,
    t.question,
    t.isDemo ? 'Demo' : 'Live'
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCell).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'admission-awaaz-callbacks.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
