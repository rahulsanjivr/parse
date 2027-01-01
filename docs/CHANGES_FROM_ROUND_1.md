# Changes From Round 1 (`Proposed_Plan.pdf`) to Round 2 (Shipped)

Every commitment from the Round 1 proposal ([Proposed_Plan.pdf](./pdf/Proposed_Plan.pdf)) mapped directly to what shipped in `rahulsanjivr/parse`, plus the post-plan engineering upgrades added during Round 2.

---

## 1. Round 1 Commitments → Round 2 Shipped Status

| Round 1 Commitment | Status | Shipped Implementation | Key Commit / File |
| :--- | :--- | :--- | :--- |
| Paste request beside live review | **Shipped** | Locked `100vh` monochrome split-pane keeping `Source` beside `Audit`, `Brief`/`Tasks`, and `Queries`. Click directly inside `Source` to edit. | `412d14d`, `src/components/SourcePane.tsx` |
| `Confirmed` / `Unclear` / `Missing` + exact quotes | **Shipped** | Strict UTF-16 verification gate enforces character-for-character substring equality on every quoted row (`0%` false confirmations). | `586f8ef`, `src/engine/verificationGate.ts` |
| Checklists & vague-term detection | **Shipped** | 6 domains / 67 fields, 164 Romanized cues across **16 languages**, Damerau-Levenshtein typo tolerance, explicit SOV exclusions, and inline `+ Term` custom dictionary. | `4e3f450`, `1deeb98`, `64523a9`, `src/data/lexicons.ts` |
| Editable brief with `To be confirmed` lock | **Shipped** | Confirmed values populate inputs; unresolved fields stay locked as Backspace/Delete-guarded `To be confirmed` chips. Live two-way `Audit ↔ Brief` edit sync with `Edited` badge. | `412d14d`, `src/components/BriefSheet.tsx` |
| Prioritized client questions & exports | **Shipped** | Up to 7 option-framed editable questions with WhatsApp, Markdown, and sanitized snake_case JSON copy buttons. | `586f8ef`, `src/engine/exporters.ts` |
| CSS Custom Highlight API two-way sync | **Shipped** | Zero-DOM-mutation `parse-confirmed`, `parse-unclear`, and `parse-active` highlights with non-mutating React fallback. | `412d14d`, `src/hooks/useHighlightSync.ts` |
| Readiness Index (`0-100`) + Formula disclosure | **Shipped** | Weighted gap score (`Blocker = 5`, `High = 3`, `Medium = 1`) with plain-English `Formula` toggle (`Ready to quote` / `Clarify first` / `High scope risk`). | `586f8ef`, `src/components/ReadinessBar.tsx` |
| Baseline vs. Verified `Diff` view | **Shipped** | Side-by-side comparison exposing unverified baseline assumptions beside exact-quote `PARSE` output + rejected-claims audit log. | `412d14d`, `src/components/DiffView.tsx` |
| Optional Pass 2 cloud helper | **Changed & Upgraded** | Originally planned as a Gemini/OpenAI proxy. Built with sponsor **Adaption AI** (`gemma-4-26b-a4b-it`, `store: false`) behind Node.js `/api/review` with 9-type local PII redaction consent dialog and automatic fallback to stateless Cloudflare Workers AI (`parse-ai-proxy.rahulsanjivr.workers.dev`). | `1deeb98`, `api/review.ts`, `worker/src/index.ts` |
| Licensing & submission packaging | **Changed** | Licensed under **Apache-2.0** (matching portfolio convention) with incremental commit timeline, `v1.0.1` release, demo GIF/screenshots, and 12-page monochrome PDF report (`Parse_Project.pdf`). | `05432d3`, `f602e53`, `795c1d5` |
| 10-scenario + stress testing | **Expanded** | `S00`-`S10` golden suite + **50 unseen multilingual/typo cases** (`seed_parse_multilingual.csv`) + SHA-256 / `#confirm` / OCR API unit tests + 3 Playwright E2E suites + GitHub Actions CI + 20×~10,000-char live Chrome stress runs. | `tests/unit/`, `tests/e2e/`, `.github/workflows/ci.yml` |
| Standalone PDF & screenshot/file ingestion | **Shipped in Round 2** | Added zero-dependency `@media print` **Scope Verification Record** (with full `SHA-256` source hash) plus lazy-loaded local `pdfjs-dist` PDF/text extraction and privacy-gated Adaption AI `gemma-4-26b-a4b-it` screenshot OCR (`/api/ocr`). | `src/components/PrintReport.tsx`, `src/engine/fileImport.ts`, `api/ocr.ts` |
| External CRM / Slack OAuth integrations | **Held out** | Explicitly optional (*"No integrations are required"*). Kept out to preserve zero-account local-first simplicity. | — |

---

## 2. Beyond the Round 1 Plan (Round 2 Additions)

These capabilities were added after Round 1 to close the two-sided client confirmation loop without adding tabs, logins, or backend storage:

1. **Zero-Server Shareable Client Confirmation Link (`#confirm=...`):** Compresses a **9-type PII-redacted** snapshot (`c1.` Web `CompressionStream('deflate-raw')` with `u1.` fallback) plus a synchronous **SHA-256 Scope Fingerprint** into a URL hash fragment. Opening the link renders `ClientConfirmView` with agreed scope, explicit exclusions, inline answer fields, and a `Copy Reply` generator that formats a valid `Client:` turn.
2. **`+ Reply` Append with Live Score Delta:** Appends a client's reply straight inside `SourcePane`, re-runs deterministic extraction, and displays a monochrome delta chip (`prev → next (-Δ · N resolved)`) in `ReadinessBar`.
3. **Zero-Dependency `@media print` Scope Verification Record:** Generates a crisp black-on-white A4 confirmation record (confirmed quotes with turn/offset, framed Out-of-Scope Exclusions box, locked `To be confirmed` list, deliverables, open questions, and 64-char `SHA-256` hash) with **0 bytes of PDF-generator JS bloat**.
4. **Local PDF + Privacy-Gated Vision OCR Import:** Extracts `.txt`/`.md`/`.eml`/`.csv` and text-based `.pdf` files 100% locally in the browser (`pdfjs-dist` lazy-loaded in a separate chunk with same-origin `worker-src 'self'`). Scanned PDFs and pasted/dropped/selected screenshots open `ImportOcrDialog` for explicit user consent before sending a resized image (`<= 1600px`) to `/api/ocr` (`Adaption AI gemma-4-26b-a4b-it`, `store: false`, zero storage).
5. **16-Language Lexicon, Custom Glossary & Cloud Change Highlighting:** Expanded from Hinglish-only planning to 16 languages with Damerau-Levenshtein typo tolerance, `Languages 16` reference modal, inline `+ Term` dictionary, and white-outlined `Cloud` badges marking Pass 2 upgrades synced between `Audit` and `Brief`.
6. **Hardened Production Verification:** Added `.github/workflows/ci.yml` (`typecheck` + `test` + `build`), fixed `Framer Motion` / monthly retainer / kickoff-date / European dot-thousands / same-day `March 2, 2027` vs `2. März 2027` edge cases (`64523a9`, `bbb3f23`, `3b9605a`), and documented the 3-way ablation + 50-case unseen corpus in [EVALUATION.md](./EVALUATION.md).

---

## 3. Round 1 → Round 2 Quantitative Jump

| Metric | Round 1 Plan Target | Round 2 Delivered |
| :--- | :--- | :--- |
| Automated tests | 10 scenarios | **106 total** (103 Vitest + 3 Playwright E2E), CI-gated |
| Unseen multilingual corpus | Not planned | **50 cases** (`221/221` exact UTF-16 quotes, `0` false exclusion flips) |
| Language coverage | English + Hinglish | **16 languages** + inline `+ Term` dictionary |
| File ingestion | Paste only | Paste + **TXT/MD/EML/CSV** + **local PDF** + **consent-gated Vision OCR** |
| Client sign-off loop | Copy text only | Copy WA/MD/JSON + **`#confirm=...` redacted link** + **`+ Reply` score delta** + **`@media print` A4 record** |
| Initial JS payload | Unspecified | **`153.31 kB` gzip** (`pdfjs-dist` lazy-loaded; `wink-nlp` idle-loaded) |
