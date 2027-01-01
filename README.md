# PARSE — [Try the Live App →](https://parse.rahulsanjivr.me)

**A deterministic client-request reviewer and scope extractor that separates confirmed requirements from unclear wording, missing decisions, and client questions.**

[![Live App](https://img.shields.io/badge/Live_App-parse.rahulsanjivr.me-111111.svg)](https://parse.rahulsanjivr.me)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-111111.svg)](./LICENSE)
[![Speed](https://img.shields.io/badge/Speed-6.1_ms-333333.svg)](#verified-benchmarks)
[![Languages](https://img.shields.io/badge/Languages-16-333333.svg)](#verification-rules-enforced)

> **Drafting & Legal Disclaimer:** `PARSE` is a local scope-review and clarification aid for informational planning purposes only. Generated briefs, extracted constraints, and readiness scores do **not** constitute legal advice or legally binding contracts. Review all scope terms with your client before starting work.

**[Try the live app](https://parse.rahulsanjivr.me)** - runs entirely in your browser, nothing to install.

![PARSE demo: pasting a multi-turn client message runs local extraction, flags vague terms and date clashes, locks To be confirmed fields, and exports client questions](docs/assets/parse-demo.gif)

<sub>Static view & reports: [Workspace Screenshot](docs/assets/parse-workspace.png) · [Final Report PDF](docs/pdf/Parse_Project.pdf) · [Round 1 Plan PDF](docs/pdf/Proposed_Plan.pdf)</sub>

## Flow

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/flow-light.svg">
  <img alt="PARSE workflow: Paste → Review → Audit → Verify → Brief → Copy" src="docs/assets/flow-light.svg" width="770">
</picture>

Quoting a project from a messy WhatsApp chat, Slack thread, or email? `PARSE` replaces guesswork with a flat monochrome split-pane workspace: click-to-edit `Source` intake on the left, exact UTF-16 verified `Audit` cards (`Box` or `List`), a locked `To be confirmed` `Brief` + `Tasks` sheet, and up to 7 editable `Queries` ready for WhatsApp, Markdown, or sanitized JSON. Built for the **BriefReady: Project Brief Review** problem statement at MeetAndHack Hackathon Round 2 (Team DREAM, Rahul Sanjiv R).

![PARSE split-pane monochrome workspace showing Source intake beside Audit cards in Box view](docs/assets/parse-workspace.png)

---

## Verification Rules Enforced

| Verification Rule | Deterministic Implementation |
| :--- | :--- |
| **Exact UTF-16 Substring Gate** | Every `Confirmed` and `Unclear` item must pass `verifyCandidateSpan()` with exact UTF-16 `[start..end]` slice equality against the pasted input (zero paraphrasing, zero typo rewriting). |
| **Clause-Bounded Polarity & SOV Exclusions** | Bidirectional negation checks (150-char leading lookback, 45-char trailing SOV lookahead) turn `"NO payment gateway"`, `"login vendam"`, or `"SEO vaddu"` into `Confirmed · Out of scope (explicitly excluded)` instead of false deliverables. |
| **6-Domain / 67-Field Taxonomy** | Keyword routing assigns Website (12), Web / Mobile App (13), UI/UX & Brand (11), Automation / Bot (10), Content / Video (11), or Backend / API (10), with 1-click manual switching. |
| **16 Languages & Typo Tolerance** | 164-entry lexicon covering English, Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi, Spanish, French, German, Portuguese, Arabizi, and Indonesian/Malay, plus Damerau-Levenshtein typo matching (`modren`, `shopfy`, `budjet`) and inline `+ Term` custom local dictionary. |
| **Chronological Overrides & Date Clashes** | Tracks mid-thread budget and platform overrides (`25k -> 18k`, `Shopify -> WooCommerce`), flags DD/MM vs. MM/DD clashes (`10/01`) and launch-before-asset conflicts, and blocks mid-word `chrono-node` false matches. |
| **Prompt-Injection & XSS Isolation** | `DOMPurify 3.2` strips unsafe HTML while shielding `<5` numerical comparators; embedded directive lines and fenced JSON overrides are masked before extraction and flagged as untrusted client text. |
| **9-Type Local PII Redaction** | Before any optional cloud check, `piiRedactor.ts` masks email, phone, GSTIN, PAN, Aadhaar, IFSC, bank account, UPI ID, and tokenized URLs in the browser and shows the exact redacted preview in `PrivacyDialog`. |
| **Scope Readiness Index (0-100)** | Weighted checklist gap score (`Blocker = 5`, `High = 3`, `Medium = 1`, capped at 100) classifying briefs into `Ready to quote` (`<= 20`), `Clarify first` (`21-60`), or `High scope risk` (`> 60`) with a plain-English `Formula` toggle. |

---

## Key Guarantees

- **Local-first by default:** Pass 1 sends zero bytes over the network and works offline with no account, database, or API key.
- **Zero-DOM-mutation highlighting:** Two-way `Source` ↔ `Audit` click sync uses the CSS Custom Highlight API (`parse-confirmed`, `parse-unclear`, `parse-active`) with a non-mutating React fallback.
- **Locked `To be confirmed` fields:** Only confirmed facts populate `Brief`; unresolved items remain dashed `To be confirmed` chips guarded against accidental Backspace/Delete until confirmed via `Set`, synced live with inline `Audit` edits (`EDITED` badge).
- **Strict CSP & zero storage:** Deployed on Vercel with `script-src 'self'`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, and `storage: "none"` on `/api/review`.
- **Pure monochrome + flat 3-tier surfaces:** Warm paper/ink neutrals (`#F9F8F6`, `#FFFFFF`, `#EFECE6`) with pure CSS custom properties (no Tailwind), `100vh` locked desktop split-pane, and `Box` view as default.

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

### Run Deterministic Tests, Build & E2E
```bash
npm run typecheck   # strict tsc --noEmit (0 errors)
npm test            # 44 Vitest unit, 16-language, typo, glossary, and KPI tests (7 files)
npm run build       # production bundle into dist/
npm run test:e2e    # 2 Playwright incognito workspace tests against dist/
```

`playwright.config.ts` uses local Chrome (`channel: 'chrome'`) outside CI. Set `CI=1` or run `npx playwright install chromium` if Chrome is not installed.

### Optional Pass 2 Cloud Check (Adaption AI)
Pass 2 is strictly opt-in via the `Verify` button and `PrivacyDialog`. To enable it locally, copy `.env.example` to `.env.local` (git-ignored, never committed):

```bash
VITE_CLOUD_WORKER_URL=https://parse-ai-proxy.rahulsanjivr.workers.dev
ADAPTION_API_KEY=your-adaption-key
```

In Vercel production, store `ADAPTION_API_KEY` as an encrypted secret environment variable. It is never bundled into client JavaScript.

### Rebuild the 12-Page Monochrome Report PDF
```bash
cd docs/pdf
make qa
```

---

## Architecture

1. **Pass 1 (Browser, Default, 0 Bytes Sent):** `DOMPurify 3.2` + `chrono-node 2.7` run eagerly (`143.71 kB` gzip initial JS), while `wink-nlp` + `wink-eng-lite-web-model` (`1,037.19 kB` gzip) idle-load via `requestIdleCallback` for POS disambiguation (such as noun vs. verb `"support"`). `Review | Diff` compares verified output against a naive baseline (`baselineDiff.ts`).
2. **Pass 2 (Opt-In Cloud Check, Redacted Payload):** Clicking `Verify` previews the 9-type redacted text and posts only that redacted string to same-origin `/api/review` (`api/review.ts`, Vercel Node.js serverless function in production, Vite dev middleware locally). `api/review.ts` calls **Adaption AI** (`adaption:gemma-4-26b-a4b-it`, `store: false`, 15 req / 10 min IP limit) from Node.js because Adaption rejects requests carrying a `CF-Worker` header. Every returned quote is re-verified client-side by `verificationGate.ts`; if Adaption is unavailable, `/api/review` falls back to the stateless zero-log Cloudflare Worker in `worker/src/index.ts` (`https://parse-ai-proxy.rahulsanjivr.workers.dev`) and then to local-only results.
3. **Evaluation Dataset (`ml/adaption/`):** Contains a 50-example Tanglish, Hinglish, and typo dataset (`seed_parse_multilingual.csv`) plus a CLI (`run_adaption_pipeline.py`) for benchmarking and fine-tuning Adaption models.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/TESTING.md](./docs/TESTING.md).

---

## Verified Benchmarks

All figures below were measured on the shipped build:

| Metric | Measured Result |
| :--- | :--- |
| Automated tests | 46 total (44 Vitest unit/KPI tests in 7 files + 2 Playwright E2E tests), 0 TypeScript errors |
| 16-language end-to-end check | 16/16 passed (English, Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi, Spanish, French, German, Portuguese, Arabizi, Indonesian/Malay) + native-word exclusions |
| Scenario exact-quote accuracy (`S00`-`S10`) | 58/58 UTF-16 spans (100.0%) |
| False-confirmation rate (`S00`-`S10`) | 0% |
| Warm local latency (`S00`-`S10`) | 6.3 ms P50 / 32.4 ms P95 |
| Initial bundle payload (`dist/`) | 143.71 kB gzip initial JS (149.35 kB total with CSS) |
| Idle-loaded NLP chunk (`wink-nlp` + model) | 1,037.19 kB gzip via `requestIdleCallback` |
| 20 x ~10,000-char Chrome stress test | 204,076 chars total, 618/618 exact quotes (100.0%), 11.7 to 57.6 ms local latency, 0 console/page errors, 0 XSS |
| PII redaction stress test (`P11`, 10,125 chars) | 38 entities masked, 0 raw leaks in preview |
| Live Adaption AI Pass 2 (`parse.rahulsanjivr.me/api/review`) | `HTTP/2 200`, `x-provider-path: adaption`, `adaption:gemma-4-26b-a4b-it` (3/3 on ~10k-char inputs, 5.2 to 8.1 s) |

---

## AI Disclosure & Third-Party Components (Rules 05-08)

AI coding assistants were used to accelerate implementation and test scaffolding, while the problem research, system architecture, verification design, Adaption AI integration/evaluation, and all manual review and stress-testing were done by me. Every change was verified locally with automated tests and manual browser checks.

At runtime, the only AI model used is Adaption AI (`adaption:gemma-4-26b-a4b-it`) inside the opt-in `Verify` pass, with Cloudflare Workers AI (`llama-3.1-8b-instruct-fast` / `mistral-small-3.1-24b-instruct`) as fallback.

| Component | Role | License / Origin |
| :--- | :--- | :--- |
| React 18, Vite 6, TypeScript 5 | Frontend UI and build tooling | MIT, open source |
| `wink-nlp` + `wink-eng-lite-web-model` | Idle-loaded client-side POS tagging | MIT, open source |
| `chrono-node` 2.7 | Dual-locale date and time parsing | MIT, open source |
| DOMPurify 3.2 | Plain-text XSS sanitization | Apache-2.0 / MPL-2.0 |
| Vitest, Testing Library, Playwright | Unit, KPI, and E2E testing | MIT / Apache-2.0 |
| Adaption AI | Optional Pass 2 scope check (`adaption:gemma-4-26b-a4b-it`) | Hosted API (`api/review.ts`) |
| Cloudflare Workers AI | Stateless zero-log fallback proxy (`worker/src/index.ts`) | Cloudflare Workers |
| Vercel | Static SPA hosting, serverless `/api/review`, and CSP headers | Vercel Hobby tier |
| TeX Gyre Pagella / Heros / LM Mono | Final report PDF typesetting (`pdflatex`) | GUST / LPPL |

All application code, lexicons, tests, serverless proxy, Worker fallback, dataset scripts, docs, and report PDF were built during the Round 2 window (31 December 2026 to 2 January 2027). No proprietary template or prior codebase was reused.

---

## Roadmap

1. **Shareable read-only brief link (weeks 1-3):** Encode reviewed briefs into a compressed `#brief=` URL fragment so clients answer `To be confirmed` fields without accounts.
2. **50-sample corpus & timed user study (months 1-2):** Expand `S01`-`S10` into 50 anonymized real briefs and run timed reviews with 10 to 15 student freelancers.
3. **One-click client PDF & scope-change diff (months 2-4):** Export a sign-off PDF in the browser and diff revised client threads against the original brief.

---

## License & Attribution

Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE). PARSE is provided strictly as a drafting and clarification aid and does not constitute legal advice or a binding contract.
