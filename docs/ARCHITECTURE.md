# Technical Architecture

PARSE splits processing into two independent paths that share one strict client-side verification gate.

## 1. Pass 1: Local deterministic engine (default, offline)

Everything required to review a request, edit a brief, export questions, and inspect Typical AI Diff runs inside the browser with zero network calls.

1. **Sanitize & segment (`src/engine/sanitize.ts`):** Converts `\r\n` to `\n`, shields numeric comparators like `<5` so they are not treated as HTML tags, strips scripts/markup with `DOMPurify`, and segments WhatsApp/email turns while keeping original timestamps inside `normalizedInput` so UTF-16 offsets stay accurate.
2. **Domain router (`src/engine/domainRouter.ts`):** Scores keyword signals across 6 checklists (67 total fields: Website 12, Web/App 13, UI/UX & Brand 11, Automation 10, Content/Video 11, Backend/API 10). Flags mixed-domain signals and exposes a one-click top-bar override.
3. **Local extractor (`src/engine/extractLocal.ts`):**
   - Module-load warm-up initializes `wink-nlp` and `chrono-node` before user interaction.
   - Applies a ~60-term Smella/Wiegers ambiguity lexicon across 6 classes (`subjective`, `effort_time`, `open_scope`, `absolute`, `unquantified`, `deferred_decision`).
   - Uses a `wink-nlp` POS check to avoid flagging verb uses of `"support"` as maintenance scope, and suppresses effort-word false flags when paired with explicit numeric counts.
   - Recognizes 11 Roman Hinglish and deferred cues (`simple sa`, `jaldi`, `baad mein dekhenge`, `flexible hai`, `humara hoga`, `kal bhej dunga`, and variants).
   - Runs dual-locale date parsing (`chrono.en.strict` vs `chrono.en.GB`) to catch ambiguous dates like `10/01` (10 January vs October 1).
   - Emits cross-clause timeline conflicts globally across all 6 domains (for example, Friday launch before Wednesday logo delivery in `S10`).
   - Parses INR Lakh/Crore/`k`/`Rs.` and USD formats globally across domains.
   - Tracks mid-thread decision overrides (`DST`): later client turns replace earlier platform or budget values and record the superseded value in `auditLog.supersededOverrides`.
4. **Strict UTF-16 verification gate (`src/engine/verificationGate.ts`):**
   - Every `Confirmed` and `Unclear` item must carry `[startOffset, endOffset]` where `normalizedInput.slice(startOffset, endOffset) === verbatimQuote`.
   - Rejects mid-surrogate-pair splits (important for emoji-heavy WhatsApp exports like `S05`).
   - Permits only lossless whitespace or smart-quote offset remapping; zero Levenshtein fuzzy edits can pass as `Confirmed`.
   - Enforces polarity checks so negated phrases (`"no online payments"`) cannot populate positive Confirmed features.
5. **Derived workspace state:**
   - `riskMeter.ts`: `score = clamp(0, 100, round((weightedGaps / maxWeight) * 100))`, with Blocker = 5, High = 3, Medium = 1; Missing = 1.0, Unclear = 0.5, Confirmed = 0.0, plus 0.5 per extra `smell_*` phrase (capped at 4.0).
   - `questionBuilder.ts`: Orders date clashes and timeline conflicts before blocker gaps, clusters related questions, and caps output at 7 option-framed questions.
   - `naiveBaseline.ts`: Generates a deterministic baseline showing typical unverified defaults when no cloud pass has run.
   - `exporters.ts`: Serializes questions and full briefs to WhatsApp (`*bold*`) and Markdown (`**bold**`).

## 2. Pass 2: Optional edge AI proxy (opt-in, zero-log)

Pass 2 never runs unless the user clicks **Cloud Check**, reads the redaction preview dialog, and clicks **Send Redacted Copy**.

- **Local PII redaction (`src/engine/piiRedactor.ts`):** Detects and replaces emails, phone numbers (`+91` and international), GSTINs, UPI IDs (disambiguated from emails), and tokenized URLs with `[REDACTED_*]` placeholders. A local reversible offset map converts redacted indices back to original UTF-16 positions.
- **Stateless Cloudflare Worker (`worker/src/index.ts`):**
  - `[observability] enabled = false` in `worker/wrangler.toml`, zero KV/D1/R2 storage, and zero request-body logging.
  - Strict CORS allowlist: `https://parse.rahulsanjivr.me`, local dev ports, and `*.vercel.app` previews. Disallowed origins receive HTTP 403.
  - 12,000-character body cap (HTTP 413) and in-memory per-IP sliding rate limit (15 requests per 10 minutes, HTTP 429).
  - Wraps client input inside `<client_message_literal>` tags after escaping any closing tag in user input (OWASP LLM01).
  - Primary model: `@cf/meta/llama-3.1-8b-instruct-fast`; fallback model: `@cf/mistralai/mistral-small-3.1-24b-instruct`.
- **Re-verification on client (`src/engine/cloudPass.ts`):** Every item returned by the Worker passes back through `verifyCandidateSpan()` before touching workspace state. Failing items land in `auditLog.rejectedClaims` and never enter the brief. Offline, aborted, or HTTP 429 responses leave local state intact.

## 3. UI highlights & security headers

- **CSS Custom Highlight API (`src/hooks/useHighlightSync.ts`):** Renders underlined quotes directly over one immutable text node inside `SourcePane` (single owner of `CSS.highlights.set/delete`). Falls back to pure-React slice spans with `data-item-id` for browsers without `CSS.highlights`.
- **Security headers (`vercel.json`):** `script-src 'self'` (theme bootstrap lives in external `public/theme-init.js`), `frame-ancestors 'none'`, `form-action 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `connect-src 'self' https://*.workers.dev`.
- **Persistence (`src/hooks/usePersistedWorkspace.ts`):** Stores only current draft text, domain override, theme preference, and timestamped consent metadata in `localStorage`. Clicking **New Request** clears saved draft state.

## 4. Production bundle footprint

Measured from `npm run build`:

| Asset | Raw | Gzip |
| --- | --- | --- |
| `dist/index.html` | 1.65 kB | 0.73 kB |
| `dist/assets/index-*.css` | 21.13 kB | 4.38 kB |
| `dist/assets/react-*.js` | 141.61 kB | 45.44 kB |
| `dist/assets/index-*.js` | 173.02 kB | 57.25 kB |
| `dist/assets/nlp-*.js` (`wink-nlp` + lite model) | 3,897.15 kB | 1,052.54 kB |
