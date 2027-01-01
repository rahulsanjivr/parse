# MeetAndHack Round 2 Submission Packet — Team DREAM

Use the text below to fill the official submission form: https://forms.gle/NdJy2MovRvF1x1t78  
Team leader submits **once** for the whole team: **Rahul Sanjiv R** (`rahulsanjivr@gmail.com`, Amrita Vishwa Vidyapeetham, Coimbatore).

---

## 1. Final working project link
https://parse.rahulsanjivr.me

## 2. Final source-code repository
https://github.com/rahulsanjivr/parse (Apache-2.0 License)

## 3. Final product PDF
`docs/pdf/Parse_Project.pdf` (12-page monochrome 16:9 final report; also copied to `/home/sanjiv/Documents/MEETandHACK/Parse_Project.pdf`).
Round 1 proposed plan PDF: `docs/pdf/Proposed_Plan.pdf`.

## 4. Complete list of features
- Single-paste intake for raw WhatsApp (including iOS `\u202F` timestamps), email, Slack, and pipe-separated briefs (up to 24,000 characters), with direct click-to-edit inside `Source` and plain-text XSS sanitization (`DOMPurify`, shielding `<5` and `< 200ms`).
- Auto-routing across 6 project types (67 total checklist fields): Website (12), Web/Mobile App (13), UI/UX & Brand (11), Automation/Bot (10), Content/Video (11), and Backend/API (10), with 1-click manual override and expanded web stacks (`Next.js`, `Astro`, `Laravel`, `Django`, `Ghost`, `Magento`, `Bubble`).
- 164-entry lexicon covering English ambiguity cues (`a.s.a.p`, `tbd`/`tbc`, `idk`, `unlimited revisions`) plus Romanized Indian (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi) and global (Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay) cues, Damerau-Levenshtein typo tolerance (`modren`, `quikly`, `assap`, `simpel`, `urjent`, `woocomerse`, `shopfy`, `budjet`), vague-term deduplication (`×N`), and corporate proper-noun guards.
- Inline **`+ Term`** custom local dictionary in the right-side `Audit` toolbar (`localStorage`, `0` network egress): add single words or bulk-paste `term = meaning` entries (`unclear`, `deadline`, `confirmed:<field>`, `exclude`) and press **Enter** to re-review live with exact quotes and `· Custom` metadata.
- Multi-format dates & times (`10/01` and `10-01-2027` clashes, unambiguous `25/03/2027` / `15.02.2027`, `2027/03/15`, `15th Jan 5 PM IST`, `within 10 working days`, `EOM` and festival anchors marked `Unclear`, global launch-vs-asset conflicts), budgets (`₹`, `Rs.`, `INR`, `lakh`/`lac`/`L`/`Cr`/`k`, `$`/`USD`/`bucks`, `€`/`EUR`, `£`/`GBP`, ranges marked `Unclear`, zero/negative rejected), page counts, word/digit revisions, and formal RFP hosting/SLA clauses.
- Strict UTF-16 verification gate enforcing exact substring equality, surrogate-pair safety, emoji/whitespace/smart-quote lossless remap, prompt-injection clause masking, and bidirectional clause-bounded negation (leading + trailing SOV + custom `exclude` terms), marking explicit exclusions as `Confirmed · Out of scope (explicitly excluded)`.
- Flat 3-tier monochrome split-pane workspace (`#F9F8F6` base, `#FFFFFF` elevated, `#EFECE6` depressed; pure CSS custom properties, no Tailwind) locked to `100vh` on desktop (`>= 961px`): `Source` (3 text-only examples: `WhatsApp`, `Hinglish`, `Tanglish` that only populate the editor, plus the accessible `Languages 16` modal) on the left; `Audit` (**Box** default | `List`, zero sublines, inline icon overrides, right-side inline editing with live `Audit` ↔ `Brief` `EDITED` sync, white-outlined `CLOUD` cards for cloud-verified additions), borderless `Brief` (`To be confirmed` Backspace/Delete guard + `Set`) + `Tasks`, and `Queries` (≤7 grounded, capitalized editable questions, zero sublines, WhatsApp / Markdown / JSON copy) on the right.
- **Upgrade 1:** Two-way click highlight sync (CSS Custom Highlight API + React fallback).
- **Upgrade 2:** 0–100 Scope Readiness Index with plain-English `Formula` disclosure (`Local X.X ms` telemetry).
- **Upgrade 3:** `Review` | `Diff` top-bar toggle (`Baseline` vs. `Verified` + Verification Gate Audit Log).
- Optional Pass 2 cloud verification (`Verify` / `PrivacyDialog.tsx`) redacting 9 PII types locally (email, phone with serial boundary, GSTIN, PAN, IFSC, bank account, Aadhaar, UPI ID, tokenized URL), calling **Adaption AI (`adaption:gemma-4-26b-a4b-it`, `store: false`)** via same-origin Node.js `/api/review` (`api/review.ts`), with automatic fallback to the stateless zero-log Cloudflare Worker (`worker/src/index.ts`, Llama 3.1 8B / Mistral Small) and local-only results.

## 5. Technical architecture and implementation summary
Frontend is React 18 + TypeScript 5 + Vite 6 with zero UI framework dependencies and strict CSP headers on Vercel (`script-src 'self'`, `frame-ancestors 'none'`, `connect-src 'self' https://*.workers.dev`). Pass 1 runs offline with `DOMPurify` and `chrono-node` eagerly (**143.71 kB gzip initial JS**, **149.35 kB** total with CSS), while `wink-nlp` + lite model (1,037.19 kB gzip) idle-loads asynchronously after first paint. Every extracted, typo-matched, custom-glossary, or cloud-suggested quote passes `verifyCandidateSpan()` in `src/engine/verificationGate.ts`. Pass 2 routes via Vercel Node.js serverless function `api/review.ts` (avoiding Cloudflare's `CF-Worker` header rejected by Adaption) with server-side `ADAPTION_API_KEY`, falling back to `worker/src/index.ts`.

## 6. Anything changed from the original Round 1 proposal
- **Optional Pass 2 AI provider:** Implemented **Adaption AI (`adaption:gemma-4-26b-a4b-it`)** via `api/review.ts` as primary Pass 2 (with zero-log **Cloudflare Workers AI** `Llama 3.1 8B` / `Mistral Small` as fallback) so keys stay strictly server-side and the local engine keeps running offline.
- **License:** Licensed under **Apache-2.0**.
- **Team delivery:** Built solo by Rahul Sanjiv R (Team DREAM).
- **Scope held out:** External integrations (Notion, Slack, email bots) and browser PDF brief export kept out of scope as permitted ("No integrations are required"); client-side PDF brief export is Roadmap Item 3.
- **Iterative upgrades from testing (`v1.0.1`):** 3-tier monochrome workspace, `Box` default view, right-side inline editing with live `EDITED` sync, 3 text-only examples + `Languages 16` modal, cloud-verified white box outline + `CLOUD` badge, click-to-edit `Source`, `Review | Diff` labels, idle-loaded `wink-nlp`, 9-type PII redaction, typo tolerance, 164-entry multilingual lexicon, explicit out-of-scope exclusions, inline `+ Term` glossary, 5 fixes from the 20×10k Chrome stress test, plus `v1.0.1` edge-case fixes (`Framer Motion` guard, retainer/monthly rate filter, European dot-thousands, `Rs` word-boundary guard, calendar-day `March 2` vs `2. März 2027` conflict fix, multi-turn `[DD/MM/YYYY, HH:MM]` splitting, Automation `Vault`/`human handoff`, and Brand `IP-Übertragung`).

## 7. Testing details
- **Vitest (`npm test`):** **7/7 files, 44/44 tests passing** (`0` TS errors), including full end-to-end checks across all **16 supported languages**, native-word exclusions, 9-turn multilingual edge cases, and same-day `März` date-conflict regression. Measured KPIs: **58/58 exact UTF-16 quotes (100.0%)**, **0% False-Confirmation Rate**, **6.3 ms** warm P50, **32.4 ms** warm P95.
- **Playwright E2E (`npm run test:e2e`, `tests/e2e/workspace.spec.ts`):** **2/2 incognito tests passing** (**46 automated tests total**), including `Languages 16` modal and mocked cloud-change white box outline checks.
- **20 × ~10,000-char live Chrome stress test:** **204,076 chars**, **618/618 exact quotes (100.0%)**, `11.7–57.6 ms` local latency, `0` console/page errors, `0` XSS, `38` PII entities masked with `0` leaks, and `3/3` live Adaption AI `HTTP 200` calls (`5.2–8.1 s`).
- **Live incognito checks on `https://parse.rahulsanjivr.me`:** `HTTP 200`, `0` console/page/CORS errors, clean PII redacted preview (`[REDACTED_EMAIL]`, `[REDACTED_PHONE]`), `POST /api/review` -> `HTTP 200` (`x-provider-path: adaption`, `adaption:gemma-4-26b-a4b-it`, `6 quotes verified, 0 rejected`), white-outlined `CLOUD` card synced to `Brief`, and all 3 exports (WhatsApp, Markdown, JSON) verified; plus Cloudflare Worker fallback checks (HTTP 200 `/health`, HTTP 204 CORS preflight, HTTP 403 bad origin, HTTP 200 review JSON, `S07` prompt-injection resistance).
- **PDF QA (`cd docs/pdf && make qa`):** Exact 12 pages (`960 x 540 pts`), 0 overfull/missing warnings, clean `qpdf --check`, synced to `/home/sanjiv/Documents/MEETandHACK/Parse_Project.pdf` alongside `docs/pdf/Proposed_Plan.pdf`.

## 8. Product roadmap and future development plan
1. **Shareable read-only brief link (weeks 1–3):** Encode reviewed briefs and open questions into a compressed URL fragment (`#brief=...`) so clients confirm each `To be confirmed` field without creating accounts.
2. **50-sample real-world corpus & timed user study (months 1–2):** Grow `S01–S10` to 50 anonymized briefs (including Hinglish and Tanglish) and run timed reviews with 10–15 student freelancers.
3. **One-click client sign-off PDF & scope-change diff (months 2–4):** Export a formatted sign-off PDF in the browser and diff revised client threads against the original scope freeze.
