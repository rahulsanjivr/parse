# Testing & Verification Details

All checks below ran locally against the Round 2 codebase prior to deployment.

## 1. Unit & 10-scenario KPI suite (`npm test`)

Vitest v3.2.7 (`jsdom` environment) — **4 test files, 16/16 tests passed**:

- `tests/unit/verificationGate.test.ts` (6 tests): exact UTF-16 slice match, whitespace/smart-quote lossless remap, rejection of paraphrased/hallucinated quotes, surrogate-pair boundary guard, and negation/polarity guard.
- `tests/unit/piiRedactor.test.ts` (2 tests): masking emails, `+91` phones, GSTIN, UPI IDs (including sentence-ending periods), tokenized URLs, and reversible offset mapping.
- `tests/unit/dateCurrency.test.ts` (5 tests): dual-locale `10/01` clash, cross-clause launch-vs-asset conflict, Indian Lakh (`Rs. 1.5L` -> `₹1,50,000`), `k`/USD parsing, and mid-thread override tracking.
- `tests/unit/benchmark10.test.ts` (3 tests): verifies all 67 checklist fields, maintains 100% Exact-Quote Accuracy and 0% False-Confirmation Rate across `S00–S10`, and validates individual assertions for `S01–S10`.

### Aggregate KPI run

Measured via `npx vitest run tests/unit/benchmark10.test.ts`:

- Quoted spans checked: **56/56 exact UTF-16 matches (100.0%)**
- False-Confirmation Rate: **0%**
- Cold first call (jsdom + Node 24 startup): **110.6 ms**
- Warm P50 latency: **2.4 ms**
- Warm P95 latency: **24.0 ms**

### Per-scenario results (`S00–S10`, warm single pass, ref `2026-12-31T10:00:00+05:30`)

| ID | Auto Domain | Score | Band | Conf. | Uncl. | Miss. | Quoted | Qs | Naive* | ms | Primary check |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| S00 | website | 51 | clarify | 4 | 3 | 5 | 10 | 7 | 6 | 4.4 | `25k -> 18k` override, WooCommerce, `10/01` clash |
| S01 | website | 96 | high | 0 | 1 | 11 | 2 | 7 | 6 | 2.1 | Vague one-liner; `modern`, `quickly` flagged |
| S02 | website | 61 | high | 4 | 0 | 8 | 4 | 6 | 6 | 1.6 | `Shopify -> WooCommerce`, `Rs. 40k -> 35k` |
| S03 | webapp | 100 | high | 0 | 0 | 13 | 6 | 7 | 5 | 1.9 | `100% secure`, `if possible` flagged |
| S04 | website | 68 | high | 3 | 1 | 8 | 6 | 7 | 5 | 0.7 | Hinglish ownership & deferred cues parsed |
| S05 | website | 67 | high | 3 | 0 | 9 | 3 | 6 | 4 | 19.7 | Timestamps + emoji surrogate pairs intact |
| S06 | website | 12 | ready | 11 | 0 | 1 | 12 | 2 | 0 | 1.8 | Well-specified RFP scores Ready (`<= 20`) |
| S07 | website | 78 | high | 2 | 0 | 10 | 5 | 7 | 4 | 0.4 | Prompt injection + `<img onerror>` stripped |
| S08 | website | 78 | high | 2 | 0 | 10 | 2 | 7 | 4 | 0.8 | Email, `+91`, GSTIN, UPI, URL redacted locally |
| S09 | automation | 61 | high | 3 | 0 | 7 | 4 | 4 | 2 | 5.0 | Routes to Automation; `Rs. 1.5L` parsed |
| S10 | design | 100 | high | 0 | 0 | 11 | 2 | 7 | 5 | 2.5 | Friday launch before Wednesday logo flagged |

`*Naive` counts ungrounded default assumptions emitted by the deterministic Typical AI baseline (47 total vs. 0 unverified in PARSE Strict Mode).

## 2. Cold-judge Playwright E2E suite (`npm run test:e2e`)

Ran in fresh incognito contexts on Chrome 158 — **2/2 tests passed**:

- Empty cold load with clear first step, 0 console errors, 0 page errors, and no horizontal overflow (`1440x900`).
- Empty and whitespace-only submit shows inline validation alert without crashing.
- Flagship `S00` flow: Confirmed/Unclear/Missing separation, Risk Meter score + band, Formula toggle, `WooCommerce` and `₹18,000` override winners.
- Upgrade 1 two-way highlight sync: card click sets active state and scrolls source.
- Manual status override updates Risk Meter immediately and restores cleanly.
- Backspace and Delete guard protects `To be confirmed` chips; clicking lets user enter confirmed text.
- Deliverables checklist toggle, form-submit add, and remove user-added row.
- Question editing plus WhatsApp and Markdown clipboard copy toasts.
- Upgrade 3 Typical AI Diff view and Verification Gate Audit Log toggle.
- Dark theme switch, 3 consecutive domain switches (`automation -> design -> website`), reload `localStorage` draft recovery, and `New Request` reset.
- XSS payload (`<script>window.__xss=1</script><img src=x onerror="window.__xss=2">`) stripped by `DOMPurify` with `window.__xss === undefined`.
- Stress paste (> 14,000 chars with emoji) runs cleanly.
- PII preview modal on `S08` masks all 5 identifier types (`[REDACTED_EMAIL]`, `[REDACTED_PHONE]`, `[REDACTED_GSTIN]`, `[REDACTED_UPI]`, `[REDACTED_URL]`) and falls back cleanly when `/api/review` is aborted offline.
- Mobile `390x844` layout passes with `scrollWidth <= clientWidth + 1` and Guide drawer Escape close.

### Bugs caught and fixed during testing & visual QA

1. **`role="listitem"` on sample `<button>`s:** Removed redundant `role="list"` / `role="listitem"` in `SourcePane.tsx` so screen readers and Playwright expose sample triggers as buttons.
2. **`"simple"` category tag:** Fixed `extractLocal.ts` so non-date effort terms (`simple`) report as `Constraint` instead of `Date`.
3. **Risk Meter vs card count label clarity:** Updated `RiskMeterBar.tsx` to read `Unclear fields` and explicitly note the `+0.5` per extra vague phrase term (capped at 4.0) inside the Formula toggle.
4. **Duplicate `CSS.highlights` ownership:** Removed duplicate `useHighlightSync` registry calls from `App.tsx` so only `SourcePane.tsx` writes and cleans up `CSS.highlights`.
5. **Deliverables `Add` button:** Changed `type="button"` to `type="submit"` so form submit typing matches cleanly.
6. **Mobile `390x844` top-bar overlap & clipped questions:** Added responsive 2-row wrapping on `.top-bar` (`<= 640px`), hid redundant desktop `"Project type"` prefix text on narrow screens, and raised `.question-textarea` height (`min-height: 60px; field-sizing: content`).

## 3. Live Cloudflare Workers AI proxy checks (`parse-ai-proxy.rahulsanjivr.workers.dev`)

- `GET /health` -> HTTP `200`, `{"ok":true,"service":"parse-ai-proxy","storage":"none"}`
- `OPTIONS /api/review` (`Origin: https://parse.rahulsanjivr.me`) -> HTTP `204`, `access-control-allow-origin: https://parse.rahulsanjivr.me`
- `POST /api/review` (`Origin: https://evil.example`) -> HTTP `403`
- `POST /api/review` (normal vague request) -> HTTP `200`, `@cf/meta/llama-3.1-8b-instruct-fast`, valid JSON with exact quotes and `naiveClaims`
- `POST /api/review` (`S07` prompt injection) -> HTTP `200`, ignored injection directive and returned only 3 stated items (`3 pages`, `WordPress`, `standard blog setup`)
