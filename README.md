# PARSE

Project Ambiguity Review & Scope Extractor. Paste one client request from WhatsApp, Slack, or email and PARSE separates confirmed requirements from unclear wording and missing decisions without filling gaps with guesses.

Built for the BriefReady: Project Brief Review problem statement at MeetAndHack Hackathon Round 2 (Team DREAM, Rahul Sanjiv R).

Live app: https://parse.rahulsanjivr.me
Optional fallback proxy: https://parse-ai-proxy.rahulsanjivr.workers.dev
Repository: https://github.com/rahulsanjivr/parse

## What PARSE does

![PARSE workflow demo](docs/assets/parse-demo.gif)

Informal client requests such as "Build a modern e-commerce website quickly" leave out page counts, hosting ownership, content responsibility, revision caps, and calendar dates. Estimating from guesswork leads to scope creep and conflicting expectations.

Paste raw client text into PARSE to run it through a verification gate inside a flat split-pane workspace with four views:

1. Source: click-to-edit intake pane with two-way highlight sync. Select any phrase and click `+ Term` (or paste `term = meaning` lines) to add custom definitions to local storage and re-run the review immediately. Three text-only examples (`WhatsApp`, `Hinglish`, `Tanglish`) populate the editor without jumping to stale output.
2. Audit (`Box` or `List`): shows Confirmed, Unclear, and Missing points with exact UTF-16 quotes (`[start..end]`), inline status overrides, and inline value editing. Box view is the default.
3. Brief and Tasks: only confirmed details populate the draft brief. Unresolved fields stay locked as dashed `To be confirmed` chips guarded against accidental Backspace/Delete until you type an answer (`Set`). Edits on Audit cards and Brief rows stay in sync.
4. Queries: up to 7 prioritized clarification questions you can edit and copy for WhatsApp, Markdown, or sanitized JSON (snake_case, no internal IDs).

![PARSE split-pane audit workspace](docs/assets/parse-workspace.png)

Implemented Round 1 upgrades:
- Two-way click highlight sync using the CSS Custom Highlight API (`parse-confirmed`, `parse-unclear`, `parse-active`) with a non-mutating React fallback.
- 0 to 100 Scope Readiness Index classifying unresolved checklist weight into Ready to quote (`<= 20`), Clarify first (`21 to 60`), or High scope risk (`> 60`), with a plain-English `Formula` toggle.
- Strict vs. naive comparison (`Review` or `Diff`), placing typical unverified assumptions beside what the verification gate actually admits.

Everything runs locally in the browser with no account, database, or API key required.

## Run locally

Requires Node.js 20 or newer (tested on Node 24) and npm. Free and open-source.

1. Clone the repository.
   ```bash
   git clone https://github.com/rahulsanjivr/parse.git
   ```
2. Move into the directory and install dependencies.
   ```bash
   cd parse
   npm install
   ```
3. Start the Vite dev server.
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server on port 5173 |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit, multilingual, typo, custom-glossary, and KPI suite (40 tests across 7 files) |
| `npm run build` | Typecheck and bundle production assets into `dist/` |
| `npm run preview` | Preview `dist/` locally |
| `npm run test:e2e` | Run Playwright workspace E2E suite (2 tests) against `dist/` |

`playwright.config.ts` uses local Chrome (`channel: 'chrome'`) outside CI. Set `CI=1` or run `npx playwright install chromium` if Chrome is not installed.

## Architecture

### Pass 1: local engine (default, zero network requests)

Pasted text runs through DOMPurify 3.2 (configured to shield `<5` numerical comparators so sanitizer passes do not strip them as tags) before keyword routing assigns one of 6 project domains covering 67 checklist fields: Website (12), Web / Mobile App (13), UI/UX & Brand (11), Automation / Bot (10), Content / Video (11), and Backend / API (10). Users can switch domains manually from the top bar.

Date and time cues parse eagerly with `chrono-node` 2.7 (`en.strict` and `en.GB`). `wink-nlp` and its web model idle-load via `requestIdleCallback` for part-of-speech disambiguation of words such as noun vs. verb "support".

The ambiguity lexicon contains 164 entries covering English cues alongside Romanized Indian dialects (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi) and global chat cues (Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay). A Damerau-Levenshtein pass with stop-word guards catches single-edit typos such as `modren`, `shopfy`, and `budjet` while quoting the client's exact raw spelling.

`verificationGate.ts` verifies every extracted span against the original UTF-16 string and applies clause-bounded polarity checks (150-char lookback, 45-char SOV lookahead). Explicit exclusions such as "NO payment gateway", "login vendam", or "SEO vaddu" are marked `Confirmed` with value `Out of scope (explicitly excluded)` rather than `Missing`, so excluded features do not generate false deliverables or redundant questions.

### Pass 2: optional cloud check (Adaption AI, opt-in)

Local checks send zero bytes over the network. Clicking `Verify` opens `PrivacyDialog` before any network call:

1. `piiRedactor.ts` masks 9 PII types in the browser: email, phone, GSTIN, PAN, Aadhaar, IFSC, bank account, UPI ID, and tokenized URLs. The dialog displays the exact redacted preview.
2. Only that redacted text is posted to same-origin `/api/review` (`api/review.ts` Vercel Node.js serverless function in production, Vite dev middleware locally).
3. `api/review.ts` calls Adaption AI (`adaption:gemma-4-26b-a4b-it`, `store: false`, 15 requests per 10-minute IP rate limit). Adaption calls run in Node.js rather than Cloudflare Workers because Adaption's endpoint rejects requests carrying a `CF-Worker` header.
4. Every returned quote is re-checked client-side by `verificationGate.ts` against the original text. Quotes that fail exact substring verification are rejected.
5. If `ADAPTION_API_KEY` is absent or the call fails, `/api/review` falls back to the stateless zero-log Cloudflare Worker in `worker/src/index.ts` (Llama 3.1 8B / Mistral Small), and then to local-only results.

To enable Pass 2 locally, copy `.env.example` to `.env.local` (git-ignored, never committed) and set:

```bash
VITE_CLOUD_WORKER_URL=https://parse-ai-proxy.rahulsanjivr.workers.dev
ADAPTION_API_KEY=your-adaption-key
```

In Vercel production, store `ADAPTION_API_KEY` as an encrypted secret environment variable. It is never bundled into client JavaScript.

`ml/adaption/` holds a 50-example Tanglish, Hinglish, and typo dataset (`seed_parse_multilingual.csv`) plus a CLI (`run_adaption_pipeline.py`) for benchmarking and fine-tuning Adaption models.

## Boundary

PARSE is a drafting and clarification aid only. Generated briefs, constraints, and readiness scores are not legal advice and are not binding contracts.
