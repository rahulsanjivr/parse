# Evaluation & 3-Way Ablation Report

All metrics below are measured directly from the repository test suites, local `vite build`, live Adaption AI + Cloudflare Workers AI ablation run, and live Chrome stress tests. No synthetic projections or rounded-up claims are included.

---

## 1. Automated Verification Summary

| Check | Result | Command / Source |
| :--- | :--- | :--- |
| TypeScript strict check | **0 errors** | `npm run typecheck` |
| Deterministic unit & corpus tests | **103 / 103 passed (10 files)** | `npm test` (`vitest run`) |
| Playwright E2E (Chromium) | **3 / 3 passed (0 console / page errors)** | `npm run test:e2e` |
| Production build (`dist/`) | **`153.31 kB` gzip initial JS** (`159.85 kB` incl. CSS) | `npm run build` |
| Lazy PDF chunk (`pdfjs-dist` + worker) | **`135.42 kB` gzip JS + `1,271.92 kB` `.mjs` worker** (0 bytes on initial load) | `npm run build` |
| Idle NLP chunk (`wink-nlp` + model) | **`1,037.19 kB` gzip** via `requestIdleCallback` | `npm run build` |

---

## 2. Core Golden Scenarios (`S00`–`S10`)

Measured in `tests/unit/scenarios.test.ts`:

- **Exact UTF-16 quotes:** `58 / 58` (**100.0%**)
- **False-confirmation rate:** **0%**
- **Cold start latency:** `202.1 ms`
- **Warm local latency:** **`8.7 ms` P50** / **`30.3 ms` P95**
- **16-language end-to-end suite (`multilingualTypos.test.ts`):** `13 / 13` tests passed across English, Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Marathi, Gujarati, Bengali, Punjabi, Spanish, French, German, Portuguese, Arabizi, and Indonesian/Malay, including native-word exclusions and typo tolerance.

---

## 3. Unseen 50-Case Multilingual & Typo Corpus

Evaluated in `tests/unit/unseenBenchmark.test.ts` against all 50 code-mixed cases in [`ml/adaption/seed_parse_multilingual.csv`](../ml/adaption/seed_parse_multilingual.csv) (covering Tanglish, Hinglish, typos, overrides, exclusions, deferred decisions, and all 6 domains):

| Metric | Measured Result |
| :--- | :--- |
| Cases tested | **50** (`U01`–`U50`) |
| Quoted items verified | **221 / 221 (100.0% exact UTF-16 slice equality)** |
| False exclusion flips (`Out of scope` turned `Confirmed`) | **0** |
| Local deterministic canonical field recall | **126 / 166 (75.9%)** |
| Mean local execution time | **1.76 ms / case** |

---

## 4. Live 3-Way Ablation (12 Diverse Unseen Multilingual Cases)

Measured live on `2027-01-01` across 12 diverse cases (`U01`, `U02`, `U04`, `U06`, `U07`, `U08`, `U09`, `U10`, `U11`, `U13`, `U16`, `U21`) spanning all 6 domains (`website`, `webapp`, `design`, `automation`, `content`, `backend`):

| System | Canonical Field Recall | Exact-Quote Gate Rate | Invented / False Claims | Mean Latency | Provider Path |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Unverified Baseline** (`baselineDiff.ts`) | — | 0% (no quote gate) | **51 / 62 invented (82.3%)** | — | Simulated careless assistant |
| **PARSE Pass 1 (Local Only)** | `27 / 41` (**65.9%**) | `48 / 48` (**100.0%**) | **0** exclusion flips | **`24.5 ms`** (cold incl.; `4.7–15.5 ms` warm) | Browser only (0 bytes sent) |
| **PARSE Pass 1 + Pass 2 (Hybrid)** | **`31 / 41` (75.6%, `+9.7 pp`)** | `47 / 47` cloud quotes passed `verifyCandidateSpan()` (**100.0%**) | **0** unverified claims accepted | `5,728 ms` (Pass 2 only) | `11/12` Adaption AI `gemma-4-26b-a4b-it`, `1/12` live `workers-fallback` (`U11`) |

### Per-Case Live Pass 2 Trace

| Case | Domain | HTTP | Provider Path | Local (ms) | Cloud (ms) | Accepted | Rejected |
| :--- | :--- | ---: | :--- | ---: | ---: | ---: | ---: |
| `U01` | `website` | 200 | `adaption` | 93.6 | 6,481 | 6 | 0 |
| `U02` | `website` | 200 | `adaption` | 23.0 | 3,691 | 4 | 0 |
| `U04` | `website` | 200 | `adaption` | 58.6 | 4,210 | 4 | 0 |
| `U06` | `backend` | 200 | `adaption` | 6.9 | 2,342 | 2 | 0 |
| `U07` | `webapp` | 200 | `adaption` | 11.5 | 4,145 | 4 | 0 |
| `U08` | `design` | 200 | `adaption` | 4.7 | 3,936 | 4 | 0 |
| `U09` | `website` | 200 | `adaption` | 58.3 | 4,102 | 4 | 0 |
| `U10` | `content` | 200 | `adaption` | 5.6 | 4,011 | 5 | 0 |
| `U11` | `automation` | 200 | `workers-fallback` | 5.4 | 19,563 | 4 | 0 |
| `U13` | `website` | 200 | `adaption` | 5.7 | 7,176 | 4 | 0 |
| `U16` | `website` | 200 | `adaption` | 15.5 | 4,586 | 3 | 0 |
| `U21` | `website` | 200 | `adaption` | 5.2 | 4,496 | 3 | 0 |

### Key Takeaways

- **Why deterministic Pass 1 stays default:** Sub-10 ms warm speed, 0 bytes sent, and 100% exact quotes with zero network failures.
- **Why Pass 2 (Adaption AI) adds measurable value:** Raised canonical field recall by **`+9.7 percentage points`** (`65.9% → 75.6%`) on heavy Romanized typos and regional phrasing while every single returned item passed the client-side UTF-16 verification gate (`47/47`).
- **Live failover verified under real load:** Case `U11` automatically failed over from Adaption AI to the stateless Cloudflare Workers AI proxy (`workers-fallback`) and returned HTTP `200` with 4 verified quotes.

---

## 5. Additional Checks

- **20 × ~10,000-char Chrome stress test:** `204,076` chars total, `618 / 618` exact quotes (`100.0%`), `11.7–57.6 ms` local latency, `0` console/page errors, `0` XSS.
- **Live Vision OCR probe (`docs/assets/parse-workspace.png`):** `POST` to Adaption AI `gemma-4-26b-a4b-it` returned HTTP `200` in **`3,661 ms`**, accurately transcribing both WhatsApp turns verbatim (`[10:41 AM] Client: ...` and `[10:42 AM] Client: ...`).
- **Share link & hash vectors (`shareLink.test.ts`):** NIST FIPS 180-4 SHA-256 vectors (`""`, `"abc"`), full 9-type PII redaction check inside `#confirm=...` URLs, `c1.` deflate-raw + `u1.` fallback roundtrips, malformed/oversized hash rejection, and `Client:` reply compatibility verified.
- **OCR API guardrails (`ocrApi.test.ts`):** Empty, non-image MIME (`svg`), and oversized (`> 3.2 MB`) payloads rejected; unconfigured key returns HTTP `503`; `store: false` verified in outgoing request payload.
- **Live deployment stress test (`https://parse.rahulsanjivr.me`):** Backend matrix (`405`/`204`/`400`/`413`), live `/api/ocr` (`HTTP 200`, `5,374 ms`), live `/api/review` (`HTTP 200`, `adaption`), 3-page + scanned + broken/empty PDF guards, redacted `#confirm=...` link (`0` PII leaks), forged XSS hash recovery, `@media print`, and 6 real fixes verified under `TZ=UTC` and `TZ=America/New_York` (see `docs/TESTING.md`).
