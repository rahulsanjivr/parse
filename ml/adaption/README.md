# PARSE × Adaption AI Pipeline

Stage 1 wires Adaption's Responses API (`https://api.prod.adaptionlabs.ai/api/v1/responses`, `store: false`) as the primary Pass 2 model inside `worker/src/index.ts`, with automatic fallback to Cloudflare Workers AI (`Llama 3.1 8B` → `Mistral Small`).

Stage 2 expands the 50-example verbatim-verified Tanglish / Hinglish / regional / typo seed dataset with **Adaptive Data** and trains a custom checkpoint with **AutoScientist**.

## Golden Rule (Zero False Confirmations)

- `verbatimQuote` is **never** autocorrected (keeps exact raw client text like `"shopfy"`, `"sikrm"`, `"budjet"`, `"modren"`).
- `normalizedValue` holds the autocorrected, translated meaning (`"Shopify"`, `"₹60,000"`, `"Out of scope (explicitly excluded)"`).
- Every returned quote still passes the client-side UTF-16 `verificationGate.ts`.

## 1. Stage 1 — Enable Adaption AI on the Cloudflare Worker

```bash
cd /home/sanjiv/Documents/MEETandHACK/parse/worker
npx wrangler secret put ADAPTION_API_KEY
# Optional: override the default model (gemma-4-26b-a4b-it) with a hosted or fine-tuned ID:
# Top hosted multilingual candidates: gemma-4-26b-a4b-it, qwen4-35b-a3b, nemotron-SEA-LION-v4.8-120b-a12b
# npx wrangler secret put ADAPTION_MODEL
```

Verify configuration (boolean only, zero secrets leaked):

```bash
curl -s https://parse-ai-proxy.rahulsanjivr.workers.dev/health
```

## 2. Stage 2 — Run Training & Held-Out Benchmark

```bash
cd /home/sanjiv/Documents/MEETandHACK/parse
export ADAPTION_API_KEY="pt_live_..."

# 1. Inspect available models on your account
ml/adaption/.venv/bin/python ml/adaption/run_adaption_pipeline.py list-models

# 2. Smoke-test one Tanglish + typo message
ml/adaption/.venv/bin/python ml/adaption/run_adaption_pipeline.py test-inference --model gemma-4-26b-a4b-it

# 3. Benchmark baseline before fine-tuning (12 unseen held-out threads)
ml/adaption/.venv/bin/python ml/adaption/run_adaption_pipeline.py eval --model gemma-4-26b-a4b-it

# 4. Upload seed_parse_multilingual.csv -> Adaptive Data (600 rows) -> AutoScientist
ml/adaption/.venv/bin/python ml/adaption/run_adaption_pipeline.py train --max-rows 600 --wait

# 5. Re-run eval on your trained model ID, then set ADAPTION_MODEL in Worker
ml/adaption/.venv/bin/python ml/adaption/run_adaption_pipeline.py eval --model <your-trained-model-id>
```

Never commit `.env*`, API keys, or `ml/adaption/run_state.json`.
