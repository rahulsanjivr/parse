# Technical Architecture

PARSE splits processing into two independent paths that share one strict client-side verification gate.

## 1. Pass 1: Local deterministic engine (default, offline)

Everything required to review a request, add custom dictionary terms, edit a brief, export WhatsApp/Markdown/JSON, and inspect `Diff` runs inside the browser with zero network calls.

1. **Sanitize & segment (`src/engine/sanitize.ts`):** Converts `\r\n` to `\n`, shields numeric comparators like `<5` and `< 200ms`, strips scripts/markup with `DOMPurify`, supports WhatsApp iOS/Android narrow no-break spaces (`\u202F`) and seconds, Slack single-line headers, and pipe-separated clauses (` | `), while preserving exact UTF-16 offsets.
2. **Domain router (`src/engine/domainRouter.ts`):** Scores keyword signals across 6 checklists (67 total fields: Website 12, Web/App 13, UI/UX & Brand 11, Automation 10, Content/Video 11, Backend/API 10), including typo-tolerant platform cues and stacks (`Next.js`, `Astro`, `Laravel`, `Django`, `Ghost`, `Magento`, `Bubble`). Flags mixed-domain signals and exposes a one-click top-bar override.
3. **Local extractor (`src/engine/extractLocal.ts`, `src/engine/fuzzyMatch.ts`, `src/engine/customGlossary.ts`):**
   - Eagerly warms `chrono-node` at module load; dynamically lazy-loads `wink-nlp` + `wink-eng-lite-web-model` on browser idle (`requestIdleCallback` with `600ms` timeout fallback via `ensurePosEngineLoaded()`), keeping initial JS download at `153.31 kB` gzip (`159.85 kB` total with CSS).
   - Applies 164 lexicon entries across English ambiguity cues (`a.s.a.p`, `tbd`/`tbc`, `idk`, `unlimited revisions`) plus Romanized **Indian** (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi) and **global** (Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay) urgency, effort, ownership, and deferral cues.
   - Runs a Damerau-Levenshtein typo-tolerant pass (`fuzzyMatch.ts`) catching fast-typing errors (`modren`, `quikly`, `assap`, `simpel`, `urjent`, `woocomerse`, `shopfy`, `budjet`) with benign stop-word guards and corporate proper-noun suppression (`Modern Tech LLC`, `Clean Energy Corp`, `Simple Foods Pvt Ltd`, `ASAP Logistics`).
   - Masks prompt-injection directive clauses and fenced JSON directive blocks (when injection phrases appear) into equal-length `scanText` preserving UTF-16 offsets and newlines, deduplicates repeated `security_injection` cards (`×N`) and repeated vague-term cards (`×N`), and rejects zero/negative budgets (`₹0`, `$0`).
   - Uses a `wink-nlp` POS check (once loaded) plus a synchronous lexical fallback regex to avoid flagging noun uses of `"support"` as open scope.
   - **Multi-format dates & times:** Runs ISO / `YYYY/MM/DD` before numeric `/`, `-`, and `.` dates (catching `10/01` and `10-01-2027` clashes, unambiguous `25/03/2027`, `15.02.2027`), preserves explicit times & timezones (`15th Jan 5 PM IST`), flags approximate horizons (`EOM`, `EOW`, `mid-March`, `Q2 2027`) and festival anchors (`Diwali`, `Pongal`, `Onam`, etc.) as `Unclear`, handles relative durations (`within 10 working days`, `4 weeks from kickoff`), and emits cross-clause launch-vs-asset conflicts across all 6 domains.
   - **Multi-format budgets, pages & revisions:** Parses INR (`₹`, `Rs.`, `INR`, `lakh`/`lac`/`lacs`/`L`/`Cr`/`k`), USD (`$`, `USD`, `bucks`, `thousand`), EUR (`€`, `EUR`), GBP (`£`, `GBP`), budget ranges (`₹15k-20k`, `between X and Y` marked `Unclear`), word-number pages (`five pages`), shorthand (`5pg`), explicit page lists (`Home, About, Services, Contact` -> 4 pages), approximate/range/plus pages (`5-7 pages`, `5+ pages`, `~6 pages`, `multi-page` marked `Unclear`), and word/digit revision rounds.
   - **Formal RFP coverage:** Recognizes managed cloud sub-services (`AWS Lightsail hosting`, `GCP`/`Azure`), client ownership clauses, and formal maintenance SLA durations (`6-month maintenance SLA covered by agency`).
   - **Custom local dictionary (`customGlossary.ts`):** Users click `+ Term` inside the right-side `Audit` toolbar (pre-filling highlighted source text) to add single entries or bulk-paste `term = meaning` lines (`unclear`, `deadline`, `confirmed:<field>`, `exclude`) into `localStorage` (`parse.glossary.v1`). Saved `exclude` terms act directly as negations inside the verification gate; confirmed/unclear/deadline terms re-run live and carry `· Custom` metadata.
   - Tracks mid-thread decision overrides (`DST`): later client turns replace earlier platform, deadline, or budget values and record the superseded value in `auditLog.supersededOverrides`.
4. **Strict UTF-16 verification gate (`src/engine/verificationGate.ts`):**
   - Every `Confirmed` and `Unclear` item must carry `[startOffset, endOffset]` where `normalizedInput.slice(startOffset, endOffset) === verbatimQuote`.
   - Rejects mid-surrogate-pair splits and skips only whitespace, smart quotes, and decorative pictographs/emojis (`\p{Extended_Pictographic}`, ZWJ, variation selectors) during lossless remap; zero Levenshtein fuzzy edits can pass as `Confirmed`.
   - Enforces **bidirectional clause-bounded polarity checks** (150-char lookback, 45-char SOV lookahead across English, Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi, Spanish, French, German, Portuguese, Arabizi, Indonesian, plus user-defined `exclude` terms). Explicit feature/maintenance exclusions (`NO payment gateway`, `login vendam`, `SEO vaddu`) become **`Confirmed · Out of scope (explicitly excluded)`** instead of `Missing` so excluded items never generate false deliverables or redundant client questions.
5. **Derived workspace state:**
   - `riskMeter.ts`: `score = clamp(0, 100, round((weightedGaps / maxWeight) * 100))`, with Blocker = 5, High = 3, Medium = 1; Missing = 1.0, Unclear = 0.5, Confirmed = 0.0, plus 0.5 per extra `smell_*` phrase (capped at 4.0). Any missing or unclear blocker keeps the band at least `Clarify first`.
   - `questionBuilder.ts`: Orders date clashes and timeline conflicts before blocker gaps, clusters related questions, grounds vague wording with clause context, and caps output at 7 option-framed questions.
   - `baselineDiff.ts`: Generates a deterministic baseline showing typical unverified defaults when no cloud pass has run.
   - `exporters.ts`: Serializes questions and full briefs to WhatsApp (`*bold*`, `✅`/`⬜` deliverables), Markdown (`**bold**`, `- [x]`/`- [ ]` checkboxes), and schema-sanitized snake_case JSON (`formatFullBriefJson`, zero internal IDs).

## 2. Pass 2: Optional cloud check (opt-in, zero-log)

Pass 2 never runs unless the user clicks **Verify**, reads the redaction preview dialog (`PrivacyDialog.tsx`), and clicks **Send Redacted**.

- **Local PII redaction (`src/engine/piiRedactor.ts`):** Detects and replaces 9 identifier types with `[REDACTED_*]` placeholders in non-overlapping order: tokenized URLs (trimming trailing sentence punctuation), GSTINs, PANs, IFSC codes (`\b[A-Z]{4}0[A-Z0-9]{6}\b`), context-anchored bank account numbers (9–18 digits after `A/C`, `Account`, `Acct`, redacting only the digit span), Aadhaar numbers, emails, UPI IDs (negative lookahead `(?!\.[a-zA-Z0-9])`), and phone numbers (`+91` and international with leading `(?<![\d+])` boundary so 15-digit serial numbers are never corrupted).
- **Primary provider — Adaption AI via Node.js serverless function (`api/review.ts`):** Same-origin `POST /api/review` (Vercel Node.js serverless function in production; Vite dev middleware locally) reads `ADAPTION_API_KEY` from server environment variables (`.env.local` locally or Vercel encrypted secret in production; never bundled into client JS). Calls Adaption AI **`adaption:gemma-4-26b-a4b-it`** (`store: false`, 14s upstream timeout, 12,000-character limit, 15 req / 10 min per-IP rate limit, `<client_message_literal>` escaping). Calls run in Node.js rather than Cloudflare Workers because Adaption's endpoint rejects requests carrying a `CF-Worker` header.
- **Fallback — stateless Cloudflare Worker (`worker/src/index.ts`):** `[observability] enabled = false`, zero KV/D1/R2 storage, strict CORS allowlist, primary `@cf/meta/llama-3.1-8b-instruct-fast`, fallback `@cf/mistralai/mistral-small-3.1-24b-instruct`. Used automatically if `ADAPTION_API_KEY` is absent or Adaption fails.
- **Re-verification & timeout on client (`src/engine/cloudPass.ts`):** 20-second timeout (`AbortSignal.timeout(20000)` + `AbortSignal.any` + fallback `AbortController`). Every returned item re-passes `verifyCandidateSpan()` before entering workspace state; overlapping spans are deduplicated and verified cloud findings upgrade local `Missing` rows cleanly.

## 3. Two-sided sign-off, file/OCR import & security headers

- **Shareable client confirmation link (`src/engine/hash.ts`, `src/engine/shareLink.ts`, `src/components/ClientConfirmView.tsx`):** Computes a synchronous FIPS 180-4 SHA-256 scope fingerprint (`12-hex` short ID, full `64-hex` in print), redacts all 9 PII types before packing confirmed/excluded/open items into a `c1.` deflate-raw compressed URL fragment (`u1.` fallback, max 12,000-char token / 32 KB decompressed anti-zip-bomb limit). Opening `#confirm=...` renders `ClientConfirmView`, where clients answer open items and copy a `Client: Confirmed scope #<id>...` reply straight back into `+ Reply` (`ReadinessBar` renders `.score-delta-chip`).
- **Zero-dependency print PDF (`src/components/PrintReport.tsx`):** Pure `@media print` A4 Scope Verification Record displaying confirmed quotes (`M# [start..end]`), framed Out-of-Scope Exclusions box, locked `To be confirmed` fields, deliverables, questions, and full `sha256:` source hash with 0 bytes of PDF-generator JS bloat.
- **Local PDF & consent-gated Vision OCR (`src/engine/fileImport.ts`, `src/components/ImportOcrDialog.tsx`, `api/ocr.ts`):** Reads `.txt`/`.md`/`.eml`/`.csv` and text-based `.pdf` files locally via dynamically imported `pdfjs-dist` + same-origin `pdf.worker.min.mjs` (`0 bytes` initial load). Dropped/pasted/selected PNG/JPEG/WebP images and scanned PDFs (`< 20` extracted chars) resize to `<= 1600px` JPEG and open `ImportOcrDialog` before posting to `POST /api/ocr` (`Adaption AI gemma-4-26b-a4b-it`, `store: false`, `10 req / 10 min` per-IP limit, `3.2 MB` cap).
- **Flat monochrome split-pane shell (`src/styles/tokens.css`, `src/styles/workspace.css`, `src/App.tsx`):** Base `#F9F8F6` / `#131312`, Elevated `#FFFFFF` / `#1C1C1A`, Depressed `#EFECE6` / `#0C0C0B`; WCAG 2.1 AA `--ink-muted` (`#66635B` light / `#9A958B` dark); pure CSS custom properties (no Tailwind). Desktop (`>= 961px`) locks `.app-shell` to `100vh`; clicking directly inside `Source` opens edit mode, 3 text-only examples fill the editor without running stale audits, `Audit` defaults to `Box` view (`Box` | `List`, zero sublines, right-side inline editing with live `Audit` ↔ `Brief` `EDITED` sync and `+ Term` glossary), and top-bar `Review` | `Diff` toggles between workspace and baseline comparison.
- **CSS Custom Highlight API (`src/hooks/useHighlightSync.ts`):** Single registry owner over one immutable text node with non-mutating React fallback.
- **Security headers (`vercel.json`):** `script-src 'self'`, `worker-src 'self'`, `frame-ancestors 'none'`, `form-action 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `connect-src 'self' https://*.workers.dev`. Rewrite `/((?!api/).*)` routes `/api/review` and `/api/ocr` to Vercel Node.js serverless functions.
- **Persistence (`src/hooks/usePersistedWorkspace.ts`):** Browser-only `localStorage` for draft text, domain override, theme, consent timestamps, and custom glossary (`parse.glossary.v1`).

## 4. Production bundle footprint

Measured from `npm run build` (`wink-*.js` and `pdf-*.js` are **not** loaded on initial page load):

| Asset | Load | Raw | Gzip |
| --- | --- | ---: | ---: |
| `dist/index.html` | Initial | 1.47 kB | 0.64 kB |
| `dist/assets/index-*.css` | Initial | 36.48 kB | 6.54 kB |
| `dist/assets/chrono-*.js` | Initial | 52.34 kB | 15.03 kB |
| `dist/assets/react-*.js` | Initial | 141.61 kB | 45.44 kB |
| `dist/assets/index-*.js` | Initial | 296.18 kB | 92.86 kB |
| `dist/assets/pdf-*.js` (`pdfjs-dist`) | Lazy on PDF import | 450.87 kB | 135.42 kB |
| `dist/assets/pdf.worker.min-*.mjs` | Same-origin worker | 1,271.92 kB | — |
| `dist/assets/wink-*.js` (`wink-nlp` + lite model) | Idle async | 3,844.47 kB | 1,037.19 kB |

Initial JS download total: **153.31 kB gzip** (**159.85 kB** total with CSS; `pdfjs-dist` loads only when importing a `.pdf` file, and `wink-nlp` loads asynchronously on idle via `requestIdleCallback`).
