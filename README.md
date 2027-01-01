# PARSE — [Try the Live App →](https://parse.rahulsanjivr.me)

**A deterministic client-request reviewer and scope extractor that separates confirmed requirements from unclear wording, missing decisions, and client questions.**

[![Live App](https://img.shields.io/badge/Live_App-parse.rahulsanjivr.me-111111.svg)](https://parse.rahulsanjivr.me)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-111111.svg)](./LICENSE)
[![Speed](https://img.shields.io/badge/Speed-8.7_ms-333333.svg)](#verified-benchmarks)
[![Languages](https://img.shields.io/badge/Languages-16-333333.svg)](#verification-rules-enforced)

> **Drafting & Legal Disclaimer:** `PARSE` is a local scope-review and clarification aid for informational planning purposes only. Generated briefs, extracted constraints, and readiness scores do **not** constitute legal advice or legally binding contracts. Review all scope terms with your client before starting work.

**[Try the live app](https://parse.rahulsanjivr.me)** - runs entirely in your browser, nothing to install.

![PARSE demo: pasting a multi-turn client message runs local extraction, flags vague terms and date clashes, locks To be confirmed fields, and exports client questions](docs/assets/parse-demo.gif)

<sub>Static view & docs: [Workspace Screenshot](docs/assets/parse-workspace.png) · [Final Report PDF](docs/pdf/Parse_Project.pdf) · [Round 1 Plan PDF](docs/pdf/Proposed_Plan.pdf) · [Changes From Round 1](docs/CHANGES_FROM_ROUND_1.md) · [Evaluation](docs/EVALUATION.md)</sub>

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
| **Zero-Server Client Confirmation Link** | `Share` packs a 9-type PII-redacted snapshot + **SHA-256 Scope Fingerprint** into a compressed `#confirm=...` URL fragment (`CompressionStream('deflate-raw')` with `u1.` fallback). Opening the link renders `ClientConfirmView` with agreed scope, explicit exclusions, open answer boxes, and `Copy Reply`. |
| **Print PDF & Local File / Vision OCR Import** | Zero-dependency `@media print` A4 **Scope Verification Record** (with full `SHA-256` hash), lazy-loaded local `pdfjs-dist` PDF + `.txt`/`.md`/`.eml`/`.csv` extraction (`worker-src 'self'`), and consent-gated `/api/ocr` screenshot/scanned-PDF transcription via Adaption AI `gemma-4-26b-a4b-it` (`store: false`). |
| **Scope Readiness Index (0-100)** | Weighted checklist gap score (`Blocker = 5`, `High = 3`, `Medium = 1`, capped at 100) classifying briefs into `Ready to quote` (`<= 20`), `Clarify first` (`21-60`), or `High scope risk` (`> 60`) with a plain-English `Formula` toggle and `+ Reply` live score delta (`prev → next`). |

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
npm test            # 103 Vitest tests across 10 files (incl. 50 unseen multilingual cases, SHA-256, #confirm, OCR API)
npm run build       # production bundle into dist/
npm run test:e2e    # 3 Playwright incognito tests (incl. #confirm link, + Reply delta, local PDF, OCR dialog)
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

1. **Pass 1 (Browser, Default, 0 Bytes Sent):** `DOMPurify 3.2` + `chrono-node 2.7` run eagerly (`153.31 kB` gzip initial JS), while `wink-nlp` + `wink-eng-lite-web-model` (`1,037.19 kB` gzip) idle-load via `requestIdleCallback` for POS disambiguation. Local `.txt`/`.md`/`.eml`/`.csv` and text-based `.pdf` imports lazy-load `pdfjs-dist` (`135.42 kB` gzip + same-origin `.mjs` worker, **0 bytes on initial load**).
2. **Pass 2 (Opt-In Cloud Check & Consent-Gated OCR):** Clicking `Verify` previews the 9-type redacted text and posts only that redacted string to `/api/review` (`api/review.ts`, **Adaption AI** `adaption:gemma-4-26b-a4b-it`, `store: false`, automatic Cloudflare Workers AI fallback). Dropped/pasted/selected screenshots and scanned PDFs open `ImportOcrDialog` before calling `/api/ocr` (`api/ocr.ts`, `gemma-4-26b-a4b-it`, `store: false`). Every returned quote is re-verified client-side by `verificationGate.ts`.
3. **Two-Sided Sign-Off Protocol (`#confirm=...` & Print PDF):** Synchronous SHA-256 fingerprinting (`hash.ts`), PII-redacted deflate-raw URL fragments (`shareLink.ts`), `+ Reply` append with live score delta, and zero-dependency `@media print` A4 Scope Verification Record (`PrintReport.tsx`).
4. **Evaluation Dataset (`ml/adaption/`) & CI:** Contains a 50-case Tanglish, Hinglish, and typo corpus (`seed_parse_multilingual.csv`) tested directly by `tests/unit/unseenBenchmark.test.ts` plus `.github/workflows/ci.yml` (`typecheck` + `test` + `build`).

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/CHANGES_FROM_ROUND_1.md](./docs/CHANGES_FROM_ROUND_1.md), [docs/EVALUATION.md](./docs/EVALUATION.md), and [docs/TESTING.md](./docs/TESTING.md).

---

## Verified Benchmarks

All figures below were measured on the shipped build (full per-case breakdown in [docs/EVALUATION.md](./docs/EVALUATION.md)):

| Metric | Measured Result |
| :--- | :--- |
| Automated tests (CI-gated) | **106 total** (103 Vitest tests in 10 files + 3 Playwright E2E tests), 0 TypeScript errors |
| Unseen 50-case multilingual corpus | **221/221 exact UTF-16 quotes (100.0%)**, 0 false exclusion flips, **75.9%** local recall, **1.76 ms** avg |
| Live 12-case 3-way ablation | Unverified baseline: **82.3% invented** · Pass 1 local: **65.9% recall** (`24.5 ms`) · Pass 1 + Pass 2: **75.6% recall** (`+9.7 pp`, `47/47` verified quotes, `11/12` Adaption AI + `1/12` live Workers fallback) |
| 16-language end-to-end check | 16/16 passed + native-word exclusions |
| Scenario exact-quote accuracy (`S00`-`S10`) | 58/58 UTF-16 spans (100.0%), 0% false confirms, **8.7 ms P50 / 30.3 ms P95** |
| Initial bundle payload (`dist/`) | **153.31 kB gzip initial JS** (**159.85 kB** total with CSS) |
| Lazy PDF chunk (`pdfjs-dist`) | 135.42 kB gzip JS + 1,271.92 kB `.mjs` worker (**0 bytes initial load**) |
| Idle-loaded NLP chunk (`wink-nlp` + model) | 1,037.19 kB gzip via `requestIdleCallback` |
| 20 x ~10,000-char Chrome stress test | 204,076 chars total, 618/618 exact quotes (100.0%), 11.7 to 57.6 ms local latency, 0 console/page errors, 0 XSS |
| PII redaction stress test (`P11`, 10,125 chars) | 38 entities masked, 0 raw leaks in preview |
| Live Adaption AI Pass 2 & Vision OCR | `/api/review` `HTTP 200` (`adaption:gemma-4-26b-a4b-it`) + Vision OCR probe `HTTP 200` (`3,661 ms` verbatim screenshot transcription) |
| Live deployment & full-stack stress test | `parse.rahulsanjivr.me` CSP (`worker-src 'self'`), backend error matrix (`405`/`204`/`400`/`413`), live `/api/ocr` (`HTTP 200`, `5,374 ms`), live `/api/review` (`HTTP 200`), 3-page + scanned + broken/empty PDF guards, forged `#confirm` XSS & scroll checks — 6 defects caught & fixed (UTC/non-IST timezone formatting, desktop `ClientConfirmView` scroll trap, import race guard, CSP-clean HTML event stripping, `client provides copy` phrasing, CI latency flake) |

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
| `pdfjs-dist` | Lazy-loaded client-side PDF text extraction & page rendering | Apache-2.0, open source |
| Adaption AI | Optional Pass 2 scope check & Vision OCR (`adaption:gemma-4-26b-a4b-it`) | Hosted API (`api/review.ts`, `api/ocr.ts`) |
| Cloudflare Workers AI | Stateless zero-log fallback proxy (`worker/src/index.ts`) | Cloudflare Workers |
| Vercel | Static SPA hosting, serverless `/api/review`, and CSP headers | Vercel Hobby tier |
| TeX Gyre Pagella / Heros / LM Mono | Final report PDF typesetting (`pdflatex`) | GUST / LPPL |

All application code, lexicons, tests, serverless proxy, Worker fallback, dataset scripts, docs, and report PDF were built during the Round 2 window (31 December 2026 to 2 January 2027). No proprietary template or prior codebase was reused.

---

## Roadmap

1. **Timed freelancer user study:** Run controlled timing trials with 10 to 15 student freelancers across real anonymized chat threads (the 50-case unseen multilingual corpus is already live in `npm test`).
2. **Multi-page scanned PDF OCR queue:** Extend consent-gated `/api/ocr` beyond page 1 of scanned PDFs with per-page progress and selective page transcription.
3. **Fine-tuned Adaption model & scope-change diff:** Evaluate a LoRA/fine-tuned Tanglish+Hinglish adapter from `ml/adaption/seed_parse_multilingual.csv` and add side-by-side diffs across revised client threads.

---

## License & Attribution

Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE). PARSE is provided strictly as a drafting and clarification aid and does not constitute legal advice or a binding contract.
