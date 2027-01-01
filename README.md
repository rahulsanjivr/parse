# PARSE · [Try the Live App](https://parse.rahulsanjivr.me) →

**Paste a client message and get a verified brief. Confirmed facts stay separate from unclear wording, missing details, and client questions.**

[![Live App](https://img.shields.io/badge/Live_App-parse.rahulsanjivr.me-111111.svg)](https://parse.rahulsanjivr.me)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-111111.svg)](./LICENSE)
[![Speed](https://img.shields.io/badge/Speed-8.7_ms-333333.svg)](#verified-benchmarks)
[![Languages](https://img.shields.io/badge/Languages-16-333333.svg)](#verification-rules-enforced)

> **Note:** PARSE is a drafting and clarification aid. Briefs and scores are not legal advice or binding contracts. Confirm final terms with your client before work starts.

**[Try the live app](https://parse.rahulsanjivr.me)**. It runs in your browser with nothing to install.

![PARSE demo: pasting a client message extracts exact quotes, flags vague terms and date clashes, locks To be confirmed fields, and exports client questions](docs/assets/parse-demo.gif)

<sub>[Screenshot](docs/assets/parse-workspace.png) · [Final Report PDF](docs/pdf/Parse_Project.pdf) · [Round 1 Plan PDF](docs/pdf/Proposed_Plan.pdf) · [Changes From Round 1](docs/CHANGES_FROM_ROUND_1.md) · [Evaluation](docs/EVALUATION.md)</sub>

## Flow

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/flow-light.svg">
  <img alt="PARSE workflow: Paste to Review to Audit to Verify to Brief to Copy" src="docs/assets/flow-light.svg" width="770">
</picture>

Client messages on WhatsApp, Slack, or email often leave out key details. PARSE shows your source text beside exact-quote audit cards (`Box` or `List`), a locked `To be confirmed` brief, a tasks checklist, and up to 7 editable client questions. Built for MeetAndHack Round 2 by Team DREAM (Rahul Sanjiv R).

![PARSE split-pane monochrome workspace showing Source intake beside Audit cards in Box view](docs/assets/parse-workspace.png)

---

## Verification Rules Enforced

| Rule | How It Works |
| :--- | :--- |
| **Exact Quote Gate** | Every `Confirmed` and `Unclear` item must match an exact UTF-16 slice of your pasted text. |
| **Exclusions** | Phrases like `"NO payment gateway"` or `"login vendam"` become `Confirmed` out-of-scope items, not missing tasks. |
| **6 Domains / 67 Fields** | Auto-routes Website, Web/Mobile App, UI/UX & Brand, Automation/Bot, Content/Video, or Backend/API. You can switch with one click. |
| **16 Languages & Typos** | Covers 164 cues across English, 9 Indian languages in English letters, and 6 global languages. Catches typos like `modren` or `budjet`, plus inline `+ Term` rules. |
| **Overrides & Clashes** | Uses the latest budget or platform update (`25k` to `18k`, `Shopify` to `WooCommerce`). Flags ambiguous dates like `10/01` and launch-before-asset clashes. |
| **XSS & Injection Guards** | `DOMPurify 3.2` strips unsafe HTML while keeping `<5` comparisons. Prompt-injection lines are masked before extraction. |
| **9-Type PII Redaction** | Masks email, phone, GSTIN, PAN, Aadhaar, IFSC, bank account, UPI ID, and token URLs locally before any optional cloud call. |
| **Client Link (`#confirm=`)** | `Share` packs a redacted snapshot and SHA-256 fingerprint into a URL hash. Clients open it, answer open points, and copy back a reply. |
| **Print PDF & OCR Import** | `Print` creates a monochrome A4 record with a SHA-256 hash. `Import` reads TXT and PDF files locally and offers consent-gated OCR for screenshots. |
| **Readiness Score (0-100)** | Scores missing and unclear gaps (`Blocker = 5`, `High = 3`, `Medium = 1`). `+ Reply` appends a client answer and shows the score delta. |

---

## Key Guarantees

- **Local by default:** Pass 1 runs offline and sends zero bytes over the network.
- **No DOM mutation highlights:** Two-way `Source` and `Audit` sync uses the CSS Custom Highlight API with a React fallback.
- **Locked unknowns:** Missing items stay dashed `To be confirmed` chips protected against Backspace and Delete until you click `Set`.
- **Strict security headers:** Vercel serves `script-src 'self'`, `worker-src 'self'`, `frame-ancestors 'none'`, and zero server storage.
- **Flat monochrome UI:** Warm paper neutrals with pure CSS variables (no Tailwind), `100vh` desktop split pane, and `Box` view by default.

---

## Quickstart

### Run Locally
Requires Node.js 20+ (tested on Node 24) and npm.

```bash
git clone https://github.com/rahulsanjivr/parse.git
cd parse
npm install
npm run dev
```

Open `http://localhost:5173`.

### Run Tests & Build
```bash
npm run typecheck   # TypeScript check (0 errors)
npm test            # 103 Vitest tests across 10 files
npm run build       # Production bundle in dist/
npm run test:e2e    # 3 Playwright E2E tests in Chrome
```

Playwright uses local Chrome outside CI. Run `npx playwright install chromium` if Chrome is not installed.

### Optional Cloud Keys
Pass 2 is opt-in through `Verify` and screenshot OCR. Without `.env.local`, `npm run dev` still routes `Verify` through `/api/review` using the fallback proxy. Copy `.env.example` to `.env.local` (git-ignored) and set `ADAPTION_API_KEY` to enable direct Adaption AI and screenshot OCR locally:

```bash
VITE_CLOUD_WORKER_URL=https://parse-ai-proxy.rahulsanjivr.workers.dev
ADAPTION_API_KEY=your-adaption-key
```

Store `ADAPTION_API_KEY` as an encrypted Vercel secret in production. It is never bundled into client code.

### Rebuild the Report PDF
```bash
cd docs/pdf
make qa
```

---

## Architecture

1. **Pass 1 (Browser, Default):** `DOMPurify 3.2` and `chrono-node 2.7` load upfront (`153.31 kB` gzip JS). `wink-nlp` loads on idle (`1,037.19 kB` gzip). `pdfjs-dist` loads only when you import a PDF (`135.42 kB` gzip plus a same-origin worker).
2. **Pass 2 (Opt-In Cloud & OCR):** `Verify` sends redacted text to `/api/review` (Adaption AI `gemma-4-26b-a4b-it`, `store: false`, with Cloudflare Workers AI fallback). Screenshots and scanned PDFs ask for consent before calling `/api/ocr`. Every returned quote passes the local UTF-16 gate.
3. **Client Sign-Off Loop:** `Share` encodes a redacted `#confirm=...` link with a SHA-256 fingerprint. `+ Reply` pastes the answer back and updates the score. `Print` formats a clean A4 record using pure CSS.
4. **Tests & CI:** `ml/adaption/seed_parse_multilingual.csv` powers the 50-case test suite. GitHub Actions (`.github/workflows/ci.yml`) runs `typecheck`, `test`, and `build` on every push.

See [ARCHITECTURE.md](./docs/ARCHITECTURE.md), [CHANGES_FROM_ROUND_1.md](./docs/CHANGES_FROM_ROUND_1.md), [EVALUATION.md](./docs/EVALUATION.md), and [TESTING.md](./docs/TESTING.md).

---

## Verified Benchmarks

Full per-case data is in [docs/EVALUATION.md](./docs/EVALUATION.md) and [docs/TESTING.md](./docs/TESTING.md).

| Metric | Result |
| :--- | :--- |
| Automated tests | 106 passing (103 Vitest + 3 Playwright E2E, CI green, 0 TS errors) |
| Core scenarios (`S00`-`S10`) | 58/58 exact quotes (100%), 0% false confirms, 8.7 ms warm P50 |
| Unseen 50-case corpus | 221/221 exact quotes (100%), 0 exclusion flips, 1.76 ms avg |
| 12-case 3-way ablation | Pass 1 local 65.9% -> Pass 1+2 hybrid 75.6% recall (47/47 verified) |
| 16-language check | 16/16 passed with native-word exclusions |
| Initial bundle (`dist/`) | 153.31 kB gzip JS (`pdfjs-dist` lazy, `wink-nlp` idle) |
| Chrome stress test (20 x 10k chars) | 618/618 exact quotes, 0 XSS, 0 errors, 38 PII masked |
| Live production checks | `/api/review` and `/api/ocr` HTTP 200, 0 console/CSP/PII leaks |

---

## AI Disclosure & Third-Party Components

AI coding assistants helped speed up implementation and test scaffolding. Problem research, architecture, verification rules, Adaption AI integration, evaluation, and manual testing were done by me.

At runtime, Adaption AI (`gemma-4-26b-a4b-it`) runs inside the opt-in `Verify` pass and optional screenshot OCR (`/api/ocr`). Cloudflare Workers AI (`llama-3.1-8b-instruct-fast` / `mistral-small-3.1-24b-instruct`) acts as the fallback for `Verify`.

| Component | Role | License |
| :--- | :--- | :--- |
| React 18, Vite 6, TypeScript 5 | UI and build tooling | MIT |
| `wink-nlp` + lite model | Idle-loaded POS tagging | MIT |
| `chrono-node` 2.7 | Date and time parsing | MIT |
| DOMPurify 3.2 | HTML sanitization | Apache-2.0 / MPL-2.0 |
| `pdfjs-dist` | Lazy local PDF reading | Apache-2.0 |
| Vitest, Testing Library, Playwright | Automated tests | MIT / Apache-2.0 |
| Adaption AI | Opt-in Pass 2 and OCR | Hosted API |
| Cloudflare Workers AI | Fallback proxy | Cloudflare Workers |
| Vercel | Hosting, serverless API, CSP | Hobby tier |
| TeX Gyre Heros, LM Mono | Report PDF fonts | GUST / LPPL |

All code, tests, docs, and the report PDF were built between 31 December 2026 and 2 January 2027.

---

## Roadmap

1. **Freelancer user study:** Run timed tests with 10 to 15 student freelancers on real anonymized briefs.
2. **Multi-page OCR:** Add page selection and progress for scanned PDFs beyond page 1.
3. **Fine-tuned adapter & diff:** Test a Tanglish and Hinglish adapter and compare revised client threads side by side.

---

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE). PARSE is a drafting aid, not legal advice or a binding contract.
