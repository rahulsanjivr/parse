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
Round 1 → Round 2 diff: `docs/CHANGES_FROM_ROUND_1.md`. Evaluation report: `docs/EVALUATION.md`.

## 4. Complete list of features
- Single-paste intake for raw WhatsApp (including iOS `\u202F` timestamps), email, Slack, and pipe-separated briefs (up to 24,000 characters), with direct click-to-edit inside `Source` and plain-text XSS sanitization (`DOMPurify`, shielding `<5` and `< 200ms`).
- **Local PDF / text import + consent-gated Vision OCR:** Drag, paste, or select `.txt`/`.md`/`.eml`/`.csv` and text-based `.pdf` files for 100% local extraction (`pdfjs-dist` lazy-loaded in a separate chunk, `worker-src 'self'`). Scanned PDFs and PNG/JPEG/WebP screenshots open `ImportOcrDialog` before calling `/api/ocr` (`Adaption AI gemma-4-26b-a4b-it`, `store: false`, zero storage).
- Auto-routing across 6 project types (67 total checklist fields): Website (12), Web/Mobile App (13), UI/UX & Brand (11), Automation/Bot (10), Content/Video (11), and Backend/API (10), with 1-click manual override and expanded web stacks (`Next.js`, `Astro`, `Laravel`, `Django`, `Ghost`, `Magento`, `Bubble`).
- 164-entry lexicon covering English ambiguity cues plus Romanized Indian (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi) and global (Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay) cues, Damerau-Levenshtein typo tolerance, vague-term deduplication (`×N`), and corporate proper-noun guards.
- Inline **`+ Term`** custom local dictionary in the right-side `Audit` toolbar (`localStorage`, `0` network egress): add single words or bulk-paste `term = meaning` entries (`unclear`, `deadline`, `confirmed:<field>`, `exclude`) and press **Enter** to re-review live with exact quotes and `· Custom` metadata.
- Strict UTF-16 verification gate enforcing exact substring equality, surrogate-pair safety, emoji/whitespace/smart-quote lossless remap, prompt-injection clause masking, and bidirectional clause-bounded negation, marking explicit exclusions as `Confirmed · Out of scope (explicitly excluded)`.
- Flat 3-tier monochrome split-pane workspace (`#F9F8F6` base, `#FFFFFF` elevated, `#EFECE6` depressed; pure CSS custom properties, no Tailwind) locked to `100vh` on desktop (`>= 961px`): `Source` (3 text-only examples + `Import` + `Languages 16` modal) on the left; `Audit` (**Box** default | `List`, inline editing synced to `Brief`, white-outlined `Cloud` cards), `Brief` (`To be confirmed` lock + `Share` + `Print`) + `Tasks`, and `Queries` (≤7 editable questions, WA / MD / JSON / `Share`) on the right.
- **Zero-server client confirmation link (`#confirm=...`):** `Share` redacts all 9 PII types, attaches a synchronous SHA-256 Scope Fingerprint, and compresses the snapshot via native `CompressionStream('deflate-raw')` (`u1.` fallback). Opening the link renders `ClientConfirmView` with agreed scope, explicit exclusions, open answer inputs, and a `Copy Reply` generator that formats a valid `Client:` turn.
- **`+ Reply` append with live score delta:** Appending a client reply inside `SourcePane` re-runs deterministic extraction and shows a monochrome delta chip (`prev → next (-Δ · N resolved)`) in `ReadinessBar`.
- **Zero-dependency `@media print` Scope Verification Record:** `Print` outputs a clean monochrome A4 verification record containing confirmed quotes (`M# [start..end]`), framed Out-of-Scope Exclusions, locked `To be confirmed` fields, deliverables, questions, and full 64-char `sha256:` hash (0 bytes of PDF-generator JS bloat).
- **Two-way click highlight sync**, **0–100 Scope Readiness Index** with `Formula` disclosure, **`Review` | `Diff` baseline comparison**, and **optional Pass 2 cloud check** (`Verify` / `PrivacyDialog.tsx`) with 9-type local PII redaction calling **Adaption AI (`adaption:gemma-4-26b-a4b-it`, `store: false`)** via Node.js `/api/review` (`api/review.ts`), falling back automatically to stateless zero-log Cloudflare Workers AI (`worker/src/index.ts`).

## 5. Technical architecture and implementation summary
Frontend is React 18 + TypeScript 5 + Vite 6 with zero UI framework dependencies and strict CSP headers on Vercel (`script-src 'self'`, `worker-src 'self'`, `frame-ancestors 'none'`, `connect-src 'self' https://*.workers.dev`). Pass 1 runs offline with `DOMPurify` and `chrono-node` eagerly (**153.31 kB gzip initial JS**, **159.85 kB** total with CSS); `pdfjs-dist` (`135.42 kB` gzip + same-origin worker) lazy-loads only on PDF import, and `wink-nlp` + lite model (1,037.19 kB gzip) idle-loads asynchronously after first paint. Every extracted, typo-matched, custom-glossary, or cloud-suggested quote passes `verifyCandidateSpan()` in `src/engine/verificationGate.ts`. Pass 2 and Vision OCR route via Vercel Node.js serverless functions `api/review.ts` and `api/ocr.ts` with server-side `ADAPTION_API_KEY`, falling back to `worker/src/index.ts` for scope review.

## 6. Anything changed from the original Round 1 proposal
- **Optional Pass 2 AI provider:** Implemented **Adaption AI (`adaption:gemma-4-26b-a4b-it`)** via `api/review.ts` as primary Pass 2 (with zero-log **Cloudflare Workers AI** fallback) so keys stay strictly server-side and the local engine keeps running offline.
- **License:** Licensed under **Apache-2.0**.
- **Team delivery:** Built solo by Rahul Sanjiv R (Team DREAM).
- **Beyond Round 1 plan:** Added `#confirm=...` shareable client confirmation links + SHA-256 scope fingerprints, `+ Reply` score delta, zero-dependency `@media print` Scope Verification Record, lazy `pdfjs-dist` local PDF import + consent-gated Vision OCR (`/api/ocr`), GitHub Actions CI, and 50-case unseen evaluation + live 3-way ablation (`docs/CHANGES_FROM_ROUND_1.md`).
- **Scope held out:** External CRM/Slack/email OAuth integrations kept out of scope as permitted ("No integrations are required").

## 7. Testing details
- **Vitest (`npm test`):** **10/10 files, 103/103 tests passing** (`0` TS errors), including 16 supported languages, **50 unseen Tanglish/Hinglish/typo cases** (`221/221` exact UTF-16 quotes, `0` false exclusion flips, `75.9%` local recall, `1.76 ms` avg), NIST SHA-256 vectors + `#confirm=...` PII redaction, and `/api/ocr` validation. Measured `S00–S10` KPIs: **58/58 exact UTF-16 quotes (100.0%)**, **0% False-Confirmation Rate**, **8.7 ms** warm P50, **30.3 ms** warm P95.
- **Live 12-case 3-way ablation (`docs/EVALUATION.md`):** Unverified baseline `51/62` invented (`82.3%`) · Pass 1 local `65.9%` recall (`24.5 ms`) · Pass 1 + Pass 2 hybrid **`75.6%` recall (`+9.7 pp`, `47/47` verified quotes, `11/12` Adaption AI + `1/12` live `workers-fallback`)**.
- **Playwright E2E (`npm run test:e2e`, `tests/e2e/workspace.spec.ts`):** **3/3 incognito tests passing** (**106 automated tests total**), including `#confirm=...` roundtrip, `+ Reply` delta, `PrintReport` DOM, local `.txt`/`.pdf` import, and `ImportOcrDialog` mocked `/api/ocr`.
- **20 × ~10,000-char live Chrome stress test:** **204,076 chars**, **618/618 exact quotes (100.0%)**, `11.7–57.6 ms` local latency, `0` console/page errors, `0` XSS, `38` PII entities masked with `0` leaks, and `3/3` live Adaption AI `HTTP 200` calls (`5.2–8.1 s`).
- **Live Vision OCR & production stress test (`https://parse.rahulsanjivr.me`):** Backend error matrix (`405`/`204`/`400`/`413`), live `/api/ocr` (`HTTP 200`, `5,374 ms`, verbatim `WooCommerce` + `18k`), live `/api/review` (`HTTP 200`, `x-provider-path: adaption`), 3-page + scanned + broken/empty PDF guards, redacted `#confirm=...` link (`0` PII leaks), forged XSS hash guard, `@media print`, and 6 real fixes (UTC timezone formatting, desktop `ClientConfirmView` scroll, import race guard, CSP-clean HTML event stripping, `client provides copy`, CI latency flake) verified under `TZ=UTC` & `TZ=America/New_York`.
- **PDF QA (`cd docs/pdf && make qa`):** Exact 12 pages (`960 x 540 pts`), 0 overfull/missing warnings, clean `qpdf --check`, synced to `/home/sanjiv/Documents/MEETandHACK/Parse_Project.pdf` alongside `docs/pdf/Proposed_Plan.pdf`.

## 8. Product roadmap and future development plan
1. **Timed freelancer user study:** Run controlled timing trials with 10–15 student freelancers on anonymized briefs (50-case multilingual corpus already runs in `npm test`).
2. **Multi-page scanned PDF OCR queue:** Extend consent-gated `/api/ocr` beyond page 1 of scanned PDFs with per-page selection and progress.
3. **Fine-tuned Adaption model & scope-change diff:** Evaluate a LoRA/fine-tuned Tanglish+Hinglish adapter from `ml/adaption/seed_parse_multilingual.csv` and diff revised client threads side by side.
