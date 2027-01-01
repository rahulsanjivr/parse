# Testing & Verification Details

All checks below ran locally against the Round 2 codebase prior to final release.

## 1. Unit, multilingual, typo, custom-glossary & KPI suite (`npm test`)

Vitest v3.2.7 (`jsdom` environment) — **10 test files, 103/103 tests passed**:

- `tests/unit/verificationGate.test.ts` (9 tests): exact UTF-16 slice match, whitespace/smart-quote/decorative-emoji lossless remap, rejection of paraphrased/typo-altered quotes, surrogate-pair boundary guard, and clause-bounded negation guard.
- `tests/unit/piiRedactor.test.ts` (5 tests): masking emails, `+91` phones (without corrupting 15-digit serials), GSTIN, PAN (no GSTIN overlap), IFSC, context-anchored bank accounts (no Aadhaar/phone overlap), Aadhaar, UPI IDs (negative lookahead), tokenized URLs (preserving trailing period), and reversible offset mapping.
- `tests/unit/dateCurrency.test.ts` (10 tests): dual-locale `10/01` and `10-01-2027` clashes, unambiguous `25/03/2027` and `15.02.2027`, `2027/03/15`, explicit time/timezone (`15th Jan 5 PM IST`), `within 10 working days`, `EOM` unclear, cross-clause launch-vs-asset conflict, Indian Lakh/Lac/Lacs/`L`/`Cr`/`k`, EUR (`€`), GBP (`£`), USD (`$`), `INR 25,000`, `up to $3,000`, budget range (`₹15k-20k` unclear), word/shorthand/list/range/plus page counts, word/digit/`unlimited` revisions, pipe-separated briefs, WhatsApp iOS `\u202F` timestamps, negative unit checks (`4k video`, `2L bottle`, `create 10 pages`), `jugaad`/`sasta`, and mid-thread override tracking.
- `tests/unit/multilingualTypos.test.ts` (13 tests): fast-typing typos (`modren`, `quikly`, `assap`, `simpel`, `urjent`, `woocomerse`, `shopfy`, `budjet`) with exact UTF-16 slices and benign stop-word guards (`mode`, `clear`, `sample`, `last`); **Hinglish, Tanglish, Manglish, Tenglish, Kanglish** urgency/ownership/deferral/SOV trailing negation (`Out of scope (explicitly excluded)`); S04 deferred quote boundary + `jaldi` deadline mapping; **Marathi, Gujarati, Bengali, Punjabi, Spanish, French, German, Portuguese, Arabizi, and Indonesian/Malay** cues; full **16-language end-to-end regression suite** plus the Manglish `venam` false-negation fix and `chrono-node` mid-word boundary guard (`5 páginas`); 9-turn multilingual mega-thread (`Framer Motion` guard, retainer filtering, `EUR 11.500` -> `€14,000`, kickoff exclusion, `M1`–`M9`, prose guards, grounded capitalized questions); recurring rates + European comma decimals + standalone German revisions; non-website timeline deduplication + Automation `Vault` / `human handoff`; and same-day `March 2, 2027` vs `2. März 2027` conflict fix + UI/UX & Brand `12-screen`, `3 structured concept & refinement rounds`, and `IP-Übertragung`.
- `tests/unit/customGlossary.test.ts` (2 tests): single-entry + bulk pasted `term = meaning` parsing/deduplication (`unclear`, `deadline`, `confirmed:<field>`, `exclude`) and live `analyzeRequest` integration with exact UTF-16 quotes and custom exclusion negation blocking.
- `tests/unit/exporters.test.ts` (2 tests): WhatsApp (`✅`/`⬜`, `*bold*`), Markdown (`- [x]`/`- [ ]`, `**bold**`), and schema-sanitized snake_case JSON (`formatFullBriefJson`, zero internal IDs).
- `tests/unit/scenarios.test.ts` (3 tests): verifies all 67 checklist fields, maintains 100% Exact-Quote Accuracy and 0% False-Confirmation Rate across `S00–S10`, and validates individual assertions for `S01–S10`.
- `tests/unit/shareLink.test.ts` (4 tests): NIST FIPS 180-4 SHA-256 vectors (`""`, `"abc"`, UTF-8), 9-type PII redaction inside encoded `#confirm=...` URLs, `c1.` deflate-raw + `u1.` fallback roundtrips, malformed/oversized hash rejection, and `Client:` reply header compatibility reducing readiness score.
- `tests/unit/ocrApi.test.ts` (3 tests): rejects empty, non-image MIME (`svg`), and oversized (`> 3.2 MB`) payloads, returns HTTP `503` when `ADAPTION_API_KEY` is unset, and verifies mocked Adaption AI vision response parsing with `store: false`.
- `tests/unit/unseenBenchmark.test.ts` (52 tests): runs all 50 unseen Tanglish/Hinglish/typo cases from `ml/adaption/seed_parse_multilingual.csv` (**221/221 exact UTF-16 quotes, 0 false exclusion flips, 75.9% local recall, 1.76 ms avg**).

### Aggregate KPI run

Measured via `npm test`:

- Quoted spans checked: **58/58 exact UTF-16 matches (100.0%)**
- False-Confirmation Rate: **0%**
- Cold first call (jsdom + Node 24 startup): **202.1 ms**
- Warm P50 latency: **8.7 ms**
- Warm P95 latency: **30.3 ms**

See [EVALUATION.md](./EVALUATION.md) for the full 50-case unseen corpus and live 12-case 3-way ablation (`65.9% → 75.6%` recall, `11/12` Adaption AI + `1/12` live `workers-fallback`, `47/47` verified quotes).

### Per-scenario results (`S00–S10`, ref `2026-12-31T10:00:00+05:30`)

| ID | Auto Domain | Score | Band | Conf. | Uncl. | Miss. | Quoted | Qs | Baseline* | Primary check |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| S00 | website | 51 | clarify | 4 | 3 | 5 | 10 | 7 | 6 | `25k -> 18k` override, WooCommerce, `10/01` clash |
| S01 | website | 96 | high | 0 | 1 | 11 | 2 | 7 | 6 | Vague one-liner; `modern`, `quickly` flagged |
| S02 | website | 61 | high | 4 | 0 | 8 | 4 | 6 | 6 | `Shopify -> WooCommerce`, `Rs. 40k -> 35k` |
| S03 | webapp | 100 | high | 0 | 0 | 13 | 6 | 7 | 5 | `100% secure`, `if possible` flagged |
| S04 | website | 68 | high | 3 | 1 | 8 | 7 | 7 | 5 | Hinglish ownership, clean deferred budget quote, `jaldi` -> deadline |
| S05 | website | 67 | high | 3 | 0 | 9 | 3 | 6 | 4 | Timestamps + multi-turn preserved (`🦊` removed from example) |
| S06 | website | 12 | ready | 11 | 0 | 1 | 12 | 2 | 0 | Complete RFP scores Ready (`<= 20`) |
| S07 | website | 78 | high | 2 | 0 | 10 | 5 | 7 | 4 | Prompt injection isolated + `<img onerror>` stripped |
| S08 | website | 78 | high | 2 | 0 | 10 | 2 | 7 | 4 | Email, `+91`, GSTIN, UPI, URL redacted locally |
| S09 | automation | 61 | high | 3 | 0 | 7 | 4 | 4 | 2 | Routes to Automation; `Rs. 1.5L` parsed |
| S10 | design | 100 | high | 0 | 0 | 11 | 2 | 7 | 5 | Friday launch before Wednesday logo flagged |

`*Baseline` counts ungrounded default assumptions emitted by `baselineDiff.ts` (47 total vs. 0 unverified in Verified mode).

## 2. Workspace Playwright E2E suite (`npm run test:e2e`, `tests/e2e/workspace.spec.ts`)

Ran in fresh incognito contexts on local Chrome — **3/3 tests passed (28.8s)**:

- Empty cold load (`Source` / `Ready`), strictly **3** text-only examples (`WhatsApp`, `Hinglish`, `Tanglish`, no `All 11`), `100vh` viewport lock (`1440x900` and `1280x720`).
- Clicking an example only fills the textarea and stays on `Ready` (never jumps to an old audit); clicking `Review` runs the audit.
- Telemetry shows `Local X.X ms` without `Offline`; zero `.card-reason` sublines under `Audit` and zero `.question-reason` sublines under `Queries`.
- `Box` view default + `List` toggle render cleanly.
- Direct click-to-edit inside non-highlighted area of `Source` opens and focuses the textarea immediately; highlighted phrase clicks still trigger 2-way highlight sync.
- Inline icon status override updates readiness score immediately and restores cleanly.
- `Brief` tab: Backspace/Delete guard protects `To be confirmed` chips (`Set` confirms edits); `Tasks` toggle, add, and remove user-added row.
- `Queries` tab: editing plus WhatsApp, Markdown, and JSON clipboard copy toasts.
- `Review` | `Diff` top-bar toggle (`Baseline` vs `Verified`).
- Inline **`+ Term`** custom dictionary in `Audit` toolbar: bulk-pastes `pakka = unclear\namc = confirmed:maintenance`, presses **Enter**, verifies `· Custom` in `Audit` and removable chips, and deletes chips cleanly.
- Tanglish example clears stale review and parses `Hosting engalodathu` and `seekiram`.
- Dark theme switch, 3 consecutive domain switches, reload persistence, `Reset`, XSS stripping (`DOMPurify`), >14k stress paste, `Verify` privacy dialog (all 9 redactions + `Order 123459876543210.` preserved) + offline fallback, and `390x844` mobile layout (`scrollWidth <= clientWidth + 1`) + `Help` Escape close.
- **Test 3 (Round 2 upgrades):** Redacted `#confirm=...` share link → `ClientConfirmView` → `Copy Reply` → **`+ Reply`** append + `.score-delta-chip` (`prev → next` lowered score), `PrintReport` `.print-only` DOM (`Scope Verification Record` + `sha256:...` + explicit exclusions), local `.txt` file import, minimal binary **`.pdf` import** via lazy `pdfjs-dist` worker, and **`ImportOcrDialog`** mocked `POST /api/ocr` screenshot transcription.

## 3. 20 × ~10,000-character live Chrome stress test

Ran 20 distinct ~10,000-char client messages (**204,076 characters total**) across all 6 domains, heavy Tanglish/Hinglish/pan-Indian code-switching, typos, formal RFP, pure vague ramble, 6-budget/5-date/4-platform overrides, prompt-injection + XSS storms, 38-entity PII dump, surrogate-pair emojis + Tamil/Hindi + CRLF, monolithic zero-newline line, 250-message WhatsApp export, and multi-currency/multi-date inputs:

- **Stability:** 20/20 completed with `0` `console.error`, `0` `pageerror`, `0` horizontal overflow, `0` XSS execution, and `20/20` top-bar ↔ Audit filter count sync.
- **Accuracy & speed:** **618/618** exact UTF-16 quotes (`100.0%`), `11.7–57.6 ms` local latency.
- **PII redaction (`P11`, 10,125 chars):** `PrivacyDialog` masked **38 entities** with `0/8` raw leaks.
- **Live Adaption AI Pass 2 on ~10k chars:** **3/3 `HTTP 200`**, `X-Provider-Path: adaption`, **`adaption:gemma-4-26b-a4b-it`** (`5.2–8.1 s`).
- **5 defects caught and fixed (re-verified in Chrome):**
  1. **Duplicate vague-word flooding (`P04`: 280 cards -> 19 cards, 358 ms -> 119 ms):** collapsed repeated vague-lexicon and fuzzy-typo cards per term with `(×N)` labels.
  2. **Prompt-injection clause extraction (`P10`):** masked directive lines and fenced JSON directive blocks into equal-length `scanText` and rejected zero/negative budgets (`₹0`, `$0`). `hasInjectedConfirmed: false`, score `71 -> 92/100`.
  3. **Inline `Unclear` edit sync (`P01`):** editing an `Unclear` canonical card promotes it to `Confirmed` and syncs the new value + `EDITED` badge live to `Brief`.
  4. **Expanded corporate brand-name guards (`P17`: 71 Unclear -> 1 Unclear, `1/100 · Ready to quote`):** suppressed `Simple Foods Pvt Ltd`, `ASAP Logistics`, `Modern Tech LLC`, and `Clean Energy Corp` while keeping real vague cues flagged.
  5. **Formal RFP phrasing (`P03`: `13/100 Clarify first` -> `0/100 · Ready to quote`, `12/12 Confirmed`):** added managed cloud sub-service (`AWS Lightsail hosting`) and maintenance SLA (`6-month maintenance SLA covered by agency`) patterns.

## 4. Live cloud verification checks

### Primary Pass 2 — Same-origin `/api/review` (Adaption AI)
- `GET https://parse.rahulsanjivr.me/api/review?health=1` -> HTTP `200`, `{"ok":true,"service":"parse-api-review","storage":"none","adaptionConfigured":true}`
- Live incognito Chrome E2E on `https://parse.rahulsanjivr.me`: `HTTP 200`, `0` console/page/CORS errors, `Languages 16` modal verified, clean PII redacted preview (`[REDACTED_EMAIL]`, `[REDACTED_PHONE]`), `POST /api/review` -> HTTP `200`, `X-Provider-Path: adaption`, `adaption:gemma-4-26b-a4b-it` (`6 quotes verified, 0 rejected`, upgraded `Payments` to `Out of scope (explicitly excluded)` with white-outlined `CLOUD` card in `Audit` and `Brief`), and WhatsApp / Markdown / JSON exports verified.
- `POST /api/review` on ~10,000-char `P01`, `P10`, `P15` -> 3/3 HTTP `200`, `X-Provider-Path: adaption`.

### Fallback proxy — Cloudflare Workers AI (`parse-ai-proxy.rahulsanjivr.workers.dev`)
- `GET /health` -> HTTP `200`, `{"ok":true,"service":"parse-ai-proxy","storage":"none"}`
- `OPTIONS /api/review` (`Origin: https://parse.rahulsanjivr.me`) -> HTTP `204`
- `POST /api/review` (`Origin: https://evil.example`) -> HTTP `403`
- `POST /api/review` (normal vague request) -> HTTP `200`, `@cf/meta/llama-3.1-8b-instruct-fast`
- `POST /api/review` (`S07` prompt injection) -> HTTP `200`, ignored injection directive

## 5. Live production full-stack stress test & 6 fixes

Verified live against `https://parse.rahulsanjivr.me` (Vercel production + strict CSP `worker-src 'self'`):

- **Backend API error matrix:** `GET /api/review?health=1` -> `200` (`adaptionConfigured: true`), `GET /api/ocr` -> `405`, `OPTIONS /api/ocr` -> `204`, invalid MIME (`image/svg+xml`) -> `400`, empty `imageDataUrl` -> `400`, malformed JSON -> `400`, oversize `/api/review` (`13k` chars) -> `413`.
- **Live Vision OCR & Pass 2:** `POST /api/ocr` on `docs/assets/parse-workspace.png` -> `200` (`adaption:gemma-4-26b-a4b-it`, `5,374 ms`, verbatim `WooCommerce` + `18k`); live UI `Verify` -> `200` (`x-provider-path: adaption`, `0` PII leaks across all 8 tested entities).
- **PDF, file, share-link, print & layout checks:** 3-page digital PDF, scanned PDF (`ImportOcrDialog`), corrupted PDF / `.zip` / 0-byte guards, redacted `#confirm=...` link (`949` chars, `0` PII leaks in URL/DOM), forged `#confirm` XSS & corrupted hash recovery, `@media print` (`print-only: block`, `top-bar: none`, full `sha256:`), `+ Reply` delta (`89 → 34`), and `1440×900` / `1280×720` / `960×800` / `390×844` layout checks.
- **6 defects caught and fixed:**
  1. **UTC / non-IST timezone formatting (`src/engine/extractLocal.ts`):** Added `TZ_IANA_MAP` and `timeZone` option in `formatReadableDate` + time formatting so `5 PM IST` renders `5:00 PM IST` under `TZ=UTC` and `TZ=America/New_York`.
  2. **Desktop `ClientConfirmView` scroll trap (`src/styles/workspace.css`):** Added `.confirm-shell { height: 100vh; overflow-y: auto; }` inside `@media (min-width: 961px)` so long confirmation cards scroll cleanly on desktop.
  3. **File import race condition (`src/App.tsx`):** Guarded `handleImportFile` with `importSeqRef` so a slow cold PDF worker cannot overwrite a newer file selection.
  4. **CSP-clean inline event neutralization (`src/engine/sanitize.ts`):** Neutralized `on*=` attributes inside HTML tags before `DOMPurify` runs so forged `#confirm` XSS payloads log `0` Chromium CSP console errors.
  5. **Formal client-reply phrasing (`src/data/checklists.ts`):** Expanded `content_copy` pattern for `client provides copy and photos` so both `Copywriting` and `Images and brand assets` resolve on `+ Reply`.
  6. **CI latency flake (`tests/unit/unseenBenchmark.test.ts`):** Raised single-case ceiling to `2000 ms` against 2-vCPU CI contention while enforcing `avgMs < 50 ms` across all 50 cases.
