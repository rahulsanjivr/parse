import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { runAdaptionOcr } from './api/ocr';
import { normalizeApiKey, runAdaptionReview } from './api/review';

export default defineConfig(({ mode }) => {
  const nodeProc = (
    globalThis as { process?: { cwd: () => string; env?: Record<string, string | undefined> } }
  ).process;
  const nodeEnv = nodeProc?.env ?? {};
  const env = loadEnv(mode, nodeProc ? nodeProc.cwd() : '.', '');

  const localReviewApi: Plugin = {
    name: 'parse-local-review-api',
    configureServer(server) {
      server.middlewares.use('/api/review', (req, res, next) => {
        const nReq = req as unknown as {
          method?: string;
          url?: string;
          on: (event: string, cb: (chunk?: unknown) => void) => void;
        };
        const method = (nReq.method ?? 'GET').toUpperCase();
        const apiKey = env.ADAPTION_API_KEY || nodeEnv.ADAPTION_API_KEY || '';
        const model = env.ADAPTION_MODEL || nodeEnv.ADAPTION_MODEL || '';
        const baseUrl = env.ADAPTION_BASE_URL || nodeEnv.ADAPTION_BASE_URL || '';
        const fallbackUrl =
          env.VITE_CLOUD_WORKER_URL ||
          nodeEnv.VITE_CLOUD_WORKER_URL ||
          'https://parse-ai-proxy.rahulsanjivr.workers.dev';

        if (method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }

        if (method === 'GET' && (nReq.url ?? '').includes('health=1')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify({
              ok: true,
              service: 'parse-dev-review',
              storage: 'none',
              adaptionConfigured: normalizeApiKey(apiKey).startsWith('pt_'),
            }),
          );
          return;
        }

        if (method !== 'POST') {
          next();
          return;
        }

        const decoder = new TextDecoder();
        let raw = '';
        nReq.on('data', (chunk) => {
          raw += chunk instanceof Uint8Array ? decoder.decode(chunk, { stream: true }) : String(chunk ?? '');
        });
        nReq.on('end', () => {
          raw += decoder.decode();
          void (async () => {
            let parsed: { text?: unknown; domain?: unknown } = {};
            try {
              parsed = JSON.parse(raw) as { text?: unknown; domain?: unknown };
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Invalid JSON body' }));
              return;
            }
            const out = await runAdaptionReview(parsed.text, parsed.domain, {
              adaptionApiKey: apiKey,
              adaptionModel: model,
              adaptionBaseUrl: baseUrl,
              fallbackWorkerUrl: fallbackUrl,
            });
            res.statusCode = out.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('X-Provider-Path', out.providerPath);
            res.end(JSON.stringify(out.body));
          })();
        });
      });

      server.middlewares.use('/api/ocr', (req, res, next) => {
        const nReq = req as unknown as {
          method?: string;
          on: (event: string, cb: (chunk?: unknown) => void) => void;
        };
        const method = (nReq.method ?? 'GET').toUpperCase();
        const apiKey = env.ADAPTION_API_KEY || nodeEnv.ADAPTION_API_KEY || '';
        const model = env.ADAPTION_OCR_MODEL || nodeEnv.ADAPTION_OCR_MODEL || env.ADAPTION_MODEL || nodeEnv.ADAPTION_MODEL || '';
        const baseUrl = env.ADAPTION_BASE_URL || nodeEnv.ADAPTION_BASE_URL || '';

        if (method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }

        if (method !== 'POST') {
          next();
          return;
        }

        const decoder = new TextDecoder();
        let raw = '';
        nReq.on('data', (chunk) => {
          raw += chunk instanceof Uint8Array ? decoder.decode(chunk, { stream: true }) : String(chunk ?? '');
        });
        nReq.on('end', () => {
          raw += decoder.decode();
          void (async () => {
            let parsed: { imageDataUrl?: unknown; fileName?: unknown } = {};
            try {
              parsed = JSON.parse(raw) as { imageDataUrl?: unknown; fileName?: unknown };
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Invalid JSON body' }));
              return;
            }
            const out = await runAdaptionOcr(parsed.imageDataUrl, parsed.fileName, {
              adaptionApiKey: apiKey,
              adaptionModel: model,
              adaptionBaseUrl: baseUrl,
            });
            res.statusCode = out.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify(out.body));
          })();
        });
      });
    },
  };

  return {
    plugins: [react(), localReviewApi],
    build: {
      target: 'es2022',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            wink: ['wink-nlp', 'wink-eng-lite-web-model'],
            chrono: ['chrono-node'],
            react: ['react', 'react-dom'],
          },
        },
      },
    },
    server: {
      port: 5173,
    },
  };
});
