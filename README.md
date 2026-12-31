# PARSE.

**Project Ambiguity Review & Scope Extractor** — built for the **BriefReady: Project Brief Review** problem statement at **MeetAndHack Hackathon Round 2 (Final Round)** by **Team DREAM** (Rahul Sanjiv R).

Live app: https://parse.rahulsanjivr.me  
Optional edge AI proxy: https://parse-ai-proxy.rahulsanjivr.workers.dev  
Repository: https://github.com/rahulsanjivr/parse  
Final report PDF: [docs/pdf/PARSE_Final_Product.pdf](docs/pdf/PARSE_Final_Product.pdf)

## What PARSE does

Freelancers and small teams often receive project requests in informal WhatsApp chats or short emails such as *"Build a modern e-commerce website quickly."* Guessing the missing pages, ownership of copy and hosting, revision limits, or calendar dates leads to conflicting expectations.

Paste one client request into PARSE and it returns:

1. **Quote-linked audit:** Each point is labeled `Confirmed`, `Unclear`, or `Missing`. Confirmed and Unclear cards cite the exact UTF-16 substring (`[start..end]`) from the pasted text.
2. **Editable brief & deliverables checklist:** Only confirmed details populate the draft brief. Unresolved fields stay locked as dashed `To be confirmed` chips that ignore accidental Backspace/Delete until you enter a real answer.
3. **Prioritized client questions:** Up to 7 option-framed, editable questions ranked by date clashes and blockers first, ready to copy for WhatsApp (`*bold*`) or Markdown (`**bold**`).
4. **All 3 named Round 1 upgrades:**
   - **Two-way click highlight sync:** Uses the CSS Custom Highlight API (`parse-confirmed`, `parse-unclear`, `parse-active`) with a non-mutating React fallback. Click a phrase on the left or a card on the right to jump between them.
   - **0–100 Scope Risk Meter:** Scores unresolved checklist weight into *Ready to quote* (`<= 20`), *Clarify first* (`21–60`), or *High scope risk* (`> 60`), with an expandable Formula disclosure.
   - **Typical AI vs. PARSE Strict Mode diff:** Shows what an unguarded assistant typically invents beside what PARSE admits into the brief, plus the Verification Gate Audit Log.

## Run locally

Prerequisites: Node.js 20+ (tested on Node 24) and npm.

```bash
git clone https://github.com/rahulsanjivr/parse.git
cd parse
npm install
npm run dev
```

Open `http://localhost:5173`. No API key, account, or database is required.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server on port 5173 |
| `npm run typecheck` | Run TypeScript (`tsc --noEmit`) |
| `npm test` | Run Vitest unit and `S01–S10` KPI benchmark suite |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview `dist/` locally |
| `npm run test:e2e` | Run Playwright cold-judge E2E tests against `dist/` |

Note: `playwright.config.ts` uses local Chrome (`channel: 'chrome'`) outside CI so developers with Chrome installed do not need an extra browser download. Set `CI=1` or install Chromium with `npx playwright install chromium` if Chrome is absent.

## Environment variables

Copy `.env.example` to `.env.local` only if you want to connect the optional Pass 2 cloud check:

```bash
VITE_CLOUD_WORKER_URL=https://parse-ai-proxy.rahulsanjivr.workers.dev
```

Leave `VITE_CLOUD_WORKER_URL` unset to run 100% offline in the browser with zero network requests. To deploy your own proxy:

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

## Project structure

```text
src/
  data/         # 6 domain checklists (67 fields), ambiguity/Hinglish lexicons, S00-S10 samples
  engine/       # sanitize, domainRouter, extractLocal, verificationGate, riskMeter,
                # questionBuilder, piiRedactor, naiveBaseline, exporters, cloudPass
  components/   # Split-pane React UI, CSS Highlight source pane, TBC brief, modal dialogs
  hooks/        # Highlight sync and localStorage draft/theme persistence
  styles/       # Warm paper light/dark CSS tokens and layout rules
worker/         # Stateless zero-log Cloudflare Workers AI proxy (Llama 3.1 8B / Mistral Small)
tests/unit/     # Vitest checks for gate, dates/currencies, PII masking, and S00-S10 KPIs
tests/e2e/      # Playwright cold-judge scenarios and responsive/XSS checks
docs/           # Architecture, testing report, submission packet, and 12-page pdflatex PDF
```

## 6 project types (67 checklist fields)

Website (12), Web / Mobile App (13), UI/UX & Brand (11), Automation / Bot (10), Content / Video (11), and Backend / API (10). Auto-routing selects a checklist from keyword signals; users can switch checklists in one click from the top bar.

## Rule 5–7 disclosure (third-party components & AI assistance)

| Component | Role | License / Origin |
| --- | --- | --- |
| React 18, Vite 6, TypeScript 5 | Frontend UI and build tooling | MIT, open source |
| `wink-nlp` + `wink-eng-lite-web-model` | Client-side POS tagging (`support` disambiguation) | MIT, 1.03 MB gzipped chunk |
| `chrono-node` 2.7 | Dual-locale date parsing (`en.strict` vs `en.GB`) | MIT, open source |
| DOMPurify 3.2 | Plain-text XSS sanitization on pasted input | Apache-2.0 / MPL-2.0 |
| Vitest, Testing Library, Playwright | Unit, KPI, and E2E testing | MIT / Apache-2.0 |
| Cloudflare Workers AI | Optional zero-log Pass 2 proxy (`llama-3.1-8b-instruct-fast`, fallback `mistral-small-3.1-24b-instruct`) | Cloudflare Workers free/standard tier |
| Vercel | Static SPA hosting and CSP response headers | Vercel Hobby tier |
| TeX Gyre Pagella / Heros / LM Mono | Typesetting for `PARSE_Final_Product.pdf` (`pdflatex`) | GUST / LPPL |

All application code, lexicons, tests, Worker proxy, docs, and PDF report were built during the Round 2 window (31 December 2026 – 2 January 2027). AI-assisted tooling helped draft code, tests, and LaTeX markup; every test, curl check, screenshot, and technical choice was reviewed and verified locally. No proprietary template or prior codebase was reused.

## Rebuilding the final PDF

```bash
cd docs/pdf
make qa
```

Uses `pdflatex` with `tgpagella`, `tgheros`, `lmtt`, `tikz`, `pgfplots`, and `booktabs` on a `960bp x 540bp` (16:9) canvas.

## Roadmap (next three steps)

1. **Shareable read-only brief link (weeks 1–3):** Encode reviewed briefs into a compressed `#brief=` URL fragment so clients confirm each `To be confirmed` item without creating accounts. Exit check: lossless round-trip, warning above 10 KB, reply imports back as Confirmed.
2. **50-sample corpus and timed user study (months 1–2):** Expand `S01–S10` to 50 anonymized real briefs (including Hinglish and Tanglish) and run timed reviews with 10–15 student freelancers. Exit check: maintain 100% Exact-Quote Accuracy, 0% False Confirmations, and publish recall/F1.
3. **One-click client PDF & scope-change diff (months 2–4):** Export a sign-off PDF entirely in the browser and diff revised client threads against the original scope freeze. Exit check: zero server uploads and export under 200 ms.

## Boundary

PARSE is a drafting and clarification aid only. Generated briefs and readiness scores are not legal advice or binding contracts.
