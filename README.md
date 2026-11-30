# Admission Awaaz

**Ask in your language. Get verified answers. 24/7.**

Admission Awaaz is a voice-first, multilingual college admission counselling prototype built for Class 12 students and first-generation college families in small towns and Tier 2/3 India. Using fictional demo data for **Sunrise Institute of Technology (SIT)**, callers speak naturally in **Hindi, Marathi, Hinglish, or English** to get verified answers on fees, hostels, cutoffs, eligibility, scholarships, academics, placements, admission steps, payment/refund rules, documents, and deadlines — without reading dense English prospectus PDFs.

## One-Command Start (No `.env` or API Keys Needed)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge**.

For local development without Docker:

```bash
npm install
npm run dev
```

## Browser Note

- **Best experience:** Google Chrome or Microsoft Edge on desktop/Android with microphone permission allowed (live Web Speech `SpeechRecognition` + `speechSynthesis` + hands-free **Start call** mode).
- **Other browsers / no mic:** All 8 quick demo prompts, typing fallback, WhatsApp summary preview, and Counsellor View work in every modern browser with zero setup.

## 2-Minute Demo Script

1. **0:00–0:25 (Natural Human Intro + Hands-Free Call):** Click **Start call (Hands-free)** and introduce yourself naturally (e.g., `"मेरा नाम ईशा है और मैं एडमिशन इन्क्वायरी के लिए बात कर रही हूँ"`). Admission Awaaz greets you warmly by name and presents B.Tech programs without logging false callbacks.
2. **0:25–0:50 (Fees, Cutoffs, Hostel & WhatsApp):** Ask `"B.Tech Computer ki fees kitni hai, hostel milega kya?"` or `"कितनी फीस और कितना कटऑफ है?"`. Show the verified `Demo data` Answer Card (`₹1,20,000` tuition + `₹60,000` hostel + last-year CET cutoffs). Say `"haan"` / `"हाँ"` to open the simulated WhatsApp checklist.
3. **0:50–1:15 (Spoken Numbers + Single-Slot Correction):** Trigger `"Mera 12th mein bahattar percent hai, OBC category aur MHT-CET diya hai, Computer ke liye eligible hoon kya?"`. It reads back `72 percent, OBC`. Reply `"Nahi, 78 percent hai."` to show instant single-slot correction and condition-by-condition eligibility with the merit/cutoff note.
4. **1:15–1:35 (Sticky Marathi Flow + Scholarship):** Trigger the Marathi IT fees & scholarship prompt (`income दोन लाख` → 50% SIT waiver + official govt portal note, stays Marathi throughout).
5. **1:35–2:00 (Privacy Guard + Zero-Guessing Handoff):** Type `"mera aadhaar 123412341234 hai"` to show instant zero-storage privacy blocking. Ask `"Kya Shirpur se college bus chalegi?"` to show gender-neutral no-guessing handoff, then open **Counsellor View** to inspect the logged ticket, analytics stats, filters, and **Export CSV**.

## Architecture

- **`src/voice/speechProvider.js`:** Pluggable speech abstraction defaulting to `BrowserSpeechProvider` (free browser Web Speech API, locale retry ladder `hi-IN → en-IN → mr-IN`, speech normalization for `₹`, `%`, `B.Tech`, `LPA`, and Marathi-to-`hi-IN` TTS fallback). Reads `VITE_CLOUD_STT_API_KEY` only for status display; never makes external network calls.
- **`src/hooks/useVoiceEngine.js`:** Manages `Ready / Listening / Checking sheet / Speaking` states, hands-free **Start call** auto-listen loop, barge-in speech cancellation, and 5-second silence detection.
- **`src/engine/languageDetector.js` & `src/engine/textUtils.js`:** Sticky language detector using Unicode-safe tokenization (zero `\b` regex on user text) so short replies (`OBC`, `ओबीसी`, `होय CET दिली`, `हाँ`) never flip languages.
- **`src/engine/numberNormalizer.js`:** Full 0–100 Hindi & Marathi word parser (Roman + Devanagari), Devanagari digit normalization (`०–९`), fractional lakhs (`dhai`/`adich`/`अडीच` = `2.5`), last-match percentage extraction, and Aadhaar/OTP privacy guard.
- **`src/engine/counsellorEngine.js` & `src/data/knowledgeBase.json`:** Deterministic conversational engine handling natural introductions, combined fees+cutoff queries, common Chrome `hi-IN` ASR slips (e.g., `"स्टिल कैसा है?"` → hostel), slot filling, strict JSON grounding, and immediate counsellor handoff with masked demo caller IDs.
- **`src/utils/storage.js` & `src/components/CounsellorView.jsx`:** Safe `localStorage` persistence wrapped in `try/catch`, realistic enquiry analytics, ticket filters, CSV export, and demo reset.

## Dependencies, Risks & Fallbacks

| Dependency | Role | Cost / Availability Risk | Built-In Fallback & Mitigation |
| :--- | :--- | :--- | :--- |
| Browser Web Speech API (`SpeechRecognition`) | Free real-time voice input (`hi-IN`, `mr-IN`, `en-IN`) | Unsupported in Firefox/Safari; accuracy drops in noisy homes or rural dialects | Clear Chrome/Edge banner; locale retry ladder; ASR phonetic slip recovery; `<0.7` confidence read-back; 2-miss escalation to typing + instant callback |
| Browser `speechSynthesis` Voices | Free spoken replies | Many Windows/Linux systems lack a pre-installed Marathi (`mr-IN`) TTS voice | Waits for `voiceschanged`, automatically falls back to `hi-IN` voice for Marathi with a visible notice, plus full visual transcript and Answer Card |
| Cloud STT / Telephony (Production) | Real PSTN calls & noisy rural audio at scale | Per-minute voice API / telecom costs or provider outages | `BrowserSpeechProvider` abstraction lets institutes swap providers without rewriting engine logic; deterministic JSON engine needs zero LLM tokens |
| WhatsApp Business API (Production) | Sending post-call fee & document checklists | Meta template fees or delivery failures | Prototype shows an offline simulated WhatsApp preview with one-tap Copy; in production falls back to SMS summary |

## Privacy & Trust

- **Zero sensitive data collection:** Admission Awaaz never asks for phone numbers, Aadhaar numbers, or OTPs.
- **Active privacy guard:** Any 12-digit run (with or without separators) or `OTP` / `ओटीपी` + 4–8 digits is blocked before transcript, ticket, or analytics storage.
- **Masked caller IDs:** Callback tickets store a session-generated masked demo caller ID (e.g., `+91 98••• ••209`), representing carrier caller ID in live telephony.
- **Strict grounding:** Every answer card is badged `Demo data` with its source circular; out-of-scope questions trigger immediate human handoff.

## Environment Variables

See `.env.example`. Both variables are optional; the app starts cleanly without a `.env` file:
- `VITE_INSTITUTE_NAME` — display name of the institute
- `VITE_CLOUD_STT_API_KEY` — optional cloud STT placeholder (when unset, UI displays `"Cloud speech: key not set. Using free browser speech."`)

## Manual Test Checklist

1. `"मेरा नाम ईशा है और मैं एडमिशन इन्क्वायरी के लिए बात कर रही हूँ।"` → Warm Hindi welcome addressing ईशा, no false callback.
2. `"कितनी फीस और कितना कटऑफ है?"` → `"कंप्यूटर के लिए"` → Returns Computer tuition (`₹1,20,000`), hostel (`₹60,000`), and last-year MHT-CET cutoffs (`Open 91%ile / OBC 86%ile / SC/ST 74%ile`).
3. `"B.Tech Computer ki fees kitni hai, hostel milega kya?"` → ₹1,20,000 + ₹60,000, offers WhatsApp → `"haan"` opens WhatsApp preview.
4. Chip 2 (`72% OBC eligibility`) then Chip 5 (`Nahi, 78 percent hai.`) → reads back `72 percent, OBC`, updates only `%` to `78`, computes eligibility with merit/cutoff note.
5. Marathi IT fees + scholarship (`income दोन लाख`) → 50% SIT waiver + official govt portal note, Marathi throughout.
6. `"कॉम्प्युटर साठी eligibility सांगा"` → `"७२ टक्के"` → `"ओबीसी"` → `"होय CET दिली"` → `"बरोबर"` → stays Marathi throughout, returns eligibility, no callback.
7. `"कंप्यूटर की फीस कितनी है"` → `"हाँ"` → stays Hindi, opens WhatsApp preview, no callback.
8. `"hostel fees kitni hai"` or `"स्टिल कैसा है?"` → direct hostel answer (`₹60,000`, mess included, separate boys/girls, 2 instalments), no false callback.
9. `"mera aadhaar 123412341234 hai"` → privacy message spoken, nothing stored.
10. `"Kya Shirpur se college bus chalegi?"` or `"बस रूट कैसा है?"` → gender-neutral handoff, ticket appears immediately in Counsellor View, zero phone prompts.
11. `"placement kaisa hai?"`, `"computer mein kya padhai hoti hai?"`, `"refund milega?"` → answered directly from the verified sheet.
12. Simulate noisy audio twice → stops auto-listen, shows typing fallback + Request callback.
13. `docker compose up --build` serves the full app at `http://localhost:3000`.
