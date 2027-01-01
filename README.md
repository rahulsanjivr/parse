# PARSE

Project Ambiguity Review & Scope Extractor. Paste one client request from WhatsApp, Slack, or email and PARSE separates confirmed requirements from unclear wording and missing decisions without filling gaps with guesses.

Built for the BriefReady: Project Brief Review problem statement at MeetAndHack Hackathon Round 2 (Team DREAM, Rahul Sanjiv R).

Live app: https://parse.rahulsanjivr.me
Repository: https://github.com/rahulsanjivr/parse

## What PARSE does

Informal client requests such as "Build a modern e-commerce website quickly" leave out page counts, hosting ownership, content responsibility, revision caps, and calendar dates. Estimating from guesswork leads to scope creep and conflicting expectations.

Paste raw client text into PARSE to run it through a client-side verification gate inside a flat split-pane workspace with four views:

1. Source: click-to-edit intake pane with two-way highlight sync. Select any phrase and click `+ Term` (or paste `term = meaning` lines) to add custom definitions to local storage and re-run the review immediately. Three text-only examples (`WhatsApp`, `Hinglish`, `Tanglish`) populate the editor without jumping to stale output.
2. Audit (`Box` or `List`): shows Confirmed, Unclear, and Missing points with exact UTF-16 quotes (`[start..end]`), inline status overrides, and inline value editing. Box view is the default.
3. Brief and Tasks: only confirmed details populate the draft brief. Unresolved fields stay locked as dashed `To be confirmed` chips guarded against accidental Backspace/Delete until you type an answer (`Set`). Edits on Audit cards and Brief rows stay in sync.
4. Queries: up to 7 prioritized clarification questions you can edit and copy for WhatsApp, Markdown, or sanitized JSON (snake_case, no internal IDs).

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
| `npm test` | Run Vitest unit, multilingual, typo, custom-glossary, and KPI suite (39 tests across 7 files) |
| `npm run build` | Typecheck and bundle production assets into `dist/` |
| `npm run preview` | Preview `dist/` locally |
| `npm run test:e2e` | Run Playwright workspace E2E suite (2 tests) against `dist/` |

`playwright.config.ts` uses local Chrome (`channel: 'chrome'`) outside CI. Set `CI=1` or run `npx playwright install chromium` if Chrome is not installed.

## Architecture (local pass)

Pasted text runs through DOMPurify 3.2 (configured to shield `<5` numerical comparators so sanitizer passes do not strip them as tags) before keyword routing assigns one of 6 project domains covering 67 checklist fields: Website (12), Web / Mobile App (13), UI/UX & Brand (11), Automation / Bot (10), Content / Video (11), and Backend / API (10). Users can switch domains manually from the top bar.

Date and time cues parse eagerly with `chrono-node` 2.7 (`en.strict` and `en.GB`). `wink-nlp` and its web model idle-load via `requestIdleCallback` for part-of-speech disambiguation of words such as noun vs. verb "support".

The ambiguity lexicon contains 164 entries covering English cues alongside Romanized Indian dialects (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi) and global chat cues (Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay). A Damerau-Levenshtein pass with stop-word guards catches single-edit typos such as `modren`, `shopfy`, and `budjet` while quoting the client's exact raw spelling.

`verificationGate.ts` verifies every extracted span against the original UTF-16 string and applies clause-bounded polarity checks (150-char lookback, 45-char SOV lookahead). Explicit exclusions such as "NO payment gateway", "login vendam", or "SEO vaddu" are marked `Confirmed` with value `Out of scope (explicitly excluded)` rather than `Missing`, so excluded features do not generate false deliverables or redundant questions.

## Boundary

PARSE is a drafting and clarification aid only. Generated briefs, constraints, and readiness scores are not legal advice and are not binding contracts.
