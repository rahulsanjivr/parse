# MeetAndHack Round 2 Submission Packet — Team DREAM

Use the text below to fill the official submission form: https://forms.gle/NdJy2MovRvF1x1t78  
Team leader submits **once** for the whole team: **Rahul Sanjiv R** (`rahulsanjivr@gmail.com`, Amrita Vishwa Vidyapeetham, Coimbatore).

---

## 1. Final working project link
https://parse.rahulsanjivr.me

## 2. Final source-code repository
https://github.com/rahulsanjivr/parse

## 3. Final product PDF
`docs/pdf/PARSE_Final_Product.pdf` (12-page 16:9 report compiled with `pdflatex` + TikZ + PGFPlots; also copied to `/home/sanjiv/Documents/MEETandHACK/PARSE_Final_Product.pdf`).

## 4. Complete list of features
- Single-paste intake for raw WhatsApp chats, emails, and Slack threads (up to 24,000 characters), preserving timestamps alongside the review.
- Plain-text XSS sanitization (`DOMPurify`) shielding numeric comparators like `<5`.
- Auto-routing across 6 project types (67 total checklist fields): Website (12), Web/Mobile App (13), UI/UX & Brand (11), Automation/Bot (10), Content/Video (11), and Backend/API (10), with 1-click manual override.
- Deterministic local extraction engine with ~60 English ambiguity terms (6 Smella/Wiegers classes), 11 Roman Hinglish/deferred cues, `wink-nlp` POS guard for `"support"`, and numeric proximity suppression.
- Dual-locale date clash detection (`10/01`: 10 January vs October 1), global launch-vs-asset timeline conflict check, INR Lakh/Crore/`k`/`Rs.` and USD budget parsing, and mid-thread override tracking (`DST`).
- Strict UTF-16 verification gate enforcing exact substring equality, surrogate-pair safety, and negation checks before admitting any `Confirmed` or `Unclear` item.
- Editable Brief table populated strictly with confirmed values; unresolved rows stay locked as backspace-guarded `To be confirmed` chips.
- Deliverables Checklist with toggle, add, and remove controls for user-added items.
- Prioritized, editable Client Questions (capped at 7 option-framed blockers) with WhatsApp and Markdown copy exports for both questions and full briefs.
- Manual status override (`Confirmed` / `Unclear` / `Missing`) on every card that recalculates the brief, checklist, Risk Meter, and questions live.
- **Upgrade 1:** Two-way click highlight sync using the CSS Custom Highlight API with non-mutating React slice fallback.
- **Upgrade 2:** 0–100 Scope Risk Meter (`Ready to quote`, `Clarify first`, `High scope risk`) with expandable Formula disclosure.
- **Upgrade 3:** Typical AI vs. PARSE Strict Mode diff view with Verification Gate Audit Log.
- Optional Pass 2 Cloud Check with local PII redaction preview (email, `+91`/global phone, GSTIN, UPI ID, tokenized URL), explicit consent dialog, zero-log Cloudflare Workers AI proxy, and graceful offline fallback.
- Light/dark theme switcher, `localStorage` draft persistence, Guide modal, and responsive layout down to `390x844`.

## 5. Technical architecture and implementation summary
Frontend is React 18 + TypeScript 5 + Vite 6 with zero external UI framework dependencies and strict CSP headers on Vercel (`script-src 'self'`, `frame-ancestors 'none'`, `connect-src 'self' https://*.workers.dev`). Pass 1 runs offline in the browser using `DOMPurify`, `wink-nlp` (`wink-eng-lite-web-model`, 1.03 MB gzip chunk), and `chrono-node`. Every extracted or cloud-suggested quote must pass `verifyCandidateSpan()` in `src/engine/verificationGate.ts` (exact UTF-16 slice equality, surrogate-pair boundary check, polarity guard) before entering the workspace. Pass 2 is an opt-in stateless Cloudflare Worker (`worker/src/index.ts`, `[observability] enabled = false`) calling `@cf/meta/llama-3.1-8b-instruct-fast` with fallback `@cf/mistralai/mistral-small-3.1-24b-instruct` inside `<client_message_literal>` delimiters, protected by CORS allowlist, 12,000-character limit, and per-IP sliding rate limit. Local drafts and consent timestamps stay in browser `localStorage` only.

## 6. Anything changed from the original Round 1 proposal
- **Optional Pass 2 AI provider:** Round 1 proposed an optional cloud helper conceptually as a Gemini/OpenAI proxy. Round 2 implements it as a stateless zero-log **Cloudflare Workers AI** proxy (`Llama 3.1 8B` + `Mistral Small` fallback) so deployment stays free of browser-exposed or paid API keys and works zero-config locally without one.
- **Team delivery:** Round 1 outlined hypothetical multi-role tasks. Round 2 was built solo by Rahul Sanjiv R (Team DREAM), focusing on core reliability, all three named upgrades, and cold-judge hardening rather than accounts or databases.
- **Scope held out:** External integrations (Notion, Slack, email bots) and browser PDF brief export were kept out of scope as stated in the problem statement ("No integrations are required"); client-side PDF brief export is scheduled as Roadmap Item 3.
- **Engine & UX polish from testing:** Added cross-domain timeline conflict and global budget extraction (so `S09`/`S10` trigger cleanly regardless of routed checklist), fixed `"simple"` category mapping (`Constraint` instead of `Date`), clarified Risk Meter wording (`Unclear fields` + extra vague-phrase formula note), removed redundant `role="listitem"` on sample buttons, and tightened mobile `390px` header wrapping.

## 7. Testing details
- **Vitest (`npm test`):** 4/4 files, 16/16 tests passing covering verification gate invariants, PII redaction & offset remapping, dual-locale dates / Indian currency / mid-thread overrides, all 67 checklist fields, and `S00–S10` benchmark assertions. Measured across all 11 scenarios: **56/56 exact UTF-16 quotes (100.0%)**, **0% False-Confirmation Rate**, **110.6 ms** cold first call, **2.4 ms** warm P50, **24.0 ms** warm P95.
- **Playwright E2E (`npm run test:e2e`):** 2/2 cold-judge incognito tests passing on Chrome 158 covering empty state, bad/empty submit, flagship `S00` flow, 2-way highlight click sync, manual override Risk Meter recalculation, TBC Backspace/Delete guard, deliverables add/toggle/remove, question editing + WA/MD clipboard copy, Typical AI Diff mode, dark theme, 3x domain switching, reload persistence, XSS stripping (`DOMPurify`), >14,000-char emoji stress paste, PII consent modal + offline fallback, and `390x844` mobile layout with zero horizontal overflow and zero console/page errors.
- **Live Cloudflare Worker checks (`curl`):** Verified HTTP 200 `/health`, HTTP 204 CORS preflight for `https://parse.rahulsanjivr.me`, HTTP 403 for disallowed origin, HTTP 200 normal review JSON, and HTTP 200 `S07` prompt-injection resistance.
- **PDF QA (`cd docs/pdf && make qa`):** Exact 12 pages (`960 x 540 pts`), 0 overfull hbox warnings > 1pt, 0 missing characters, 100% embedded/subsetted Type 1 fonts (0 Type 3), 0 unintended raster images, clean `qpdf --check`, and visual check of all 12 rendered pages.

## 8. Product roadmap and future development plan
1. **Shareable read-only brief link (weeks 1–3):** Encode reviewed briefs and open questions into a compressed URL fragment (`#brief=...`) so clients can confirm each `To be confirmed` field without creating accounts. Exit check: lossless round-trip, warning above 10 KB, replies import back as Confirmed.
2. **50-sample real-world corpus & timed user study (months 1–2):** Grow `S01–S10` to 50 anonymized briefs across WhatsApp, email, and Slack (including Hinglish and Tanglish) and run timed pilot reviews with 10–15 student freelancers. Exit check: hold 100% Exact-Quote Accuracy and 0% False Confirmations while publishing recall/F1.
3. **One-click client sign-off PDF & scope-change diff (months 2–4):** Export a formatted sign-off PDF in the browser and diff revised client threads against the original scope freeze to flag newly added or altered work. Exit check: zero server uploads and export under 200 ms.
