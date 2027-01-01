const DEFAULT_ADAPTION_BASE_URL = 'https://api.prod.adaptionlabs.ai/api/v1';
const OCR_MODEL_ORDER = ['gemma-4-26b-a4b-it', 'gemma-4-31b-it'];
const MAX_DATA_URL_CHARS = 3_200_000;
const MAX_OUTPUT_CHARS = 24_000;
const OCR_TIMEOUT_MS = 22_000;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const OCR_INSTRUCTIONS = [
  'You are a verbatim OCR transcription engine for freelance client messages, WhatsApp/Slack/email screenshots, and scanned project briefs.',
  'Transcribe ALL visible message text character-for-character in reading order.',
  'Preserve exact spelling, typos, Hinglish/Tanglish/multilingual words, currency symbols, dates, timestamps, sender names, and line breaks.',
  'Do NOT summarize, translate, autocorrect, interpret, or add commentary, markdown fences, or UI button labels.',
  'Return plain text only.',
].join(' ');

export interface OcrConfig {
  adaptionApiKey?: string;
  adaptionModel?: string;
  adaptionBaseUrl?: string;
}

export interface OcrHttpResult {
  status: number;
  body: { ok: true; model: string; text: string; durationMs: number } | { error: string };
}

const ipHits = new Map<string, number[]>();

function normalizeApiKey(raw?: string): string {
  let key = (raw ?? '').replace(/[\r\n`]/g, '').trim();
  if (!key) return '';
  key = key.replace(/^export\s+/i, '').trim();
  key = key.replace(/^ADAPTION_API_KEY\s*=\s*/i, '').trim();
  key = key.replace(/^Authorization\s*:\s*/i, '').trim();
  key = key.replace(/^Bearer\s+/i, '').trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  key = key.replace(/^Bearer\s+/i, '').trim();
  return key;
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = ipHits.get(ip) ?? [];
  const active = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (active.length >= RATE_LIMIT_MAX) {
    ipHits.set(ip, active);
    return true;
  }
  active.push(now);
  ipHits.set(ip, active);
  if (ipHits.size > 5000) {
    for (const [k, list] of ipHits) {
      if (list.every((ts) => now - ts >= RATE_LIMIT_WINDOW_MS)) {
        ipHits.delete(k);
      }
    }
  }
  return false;
}

function readAdaptionText(result: unknown): string {
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') return '';
  const r = result as Record<string, unknown>;
  if (typeof r.output_text === 'string' && r.output_text.trim()) return r.output_text;
  if (Array.isArray(r.output)) {
    const chunks: string[] = [];
    for (const block of r.output) {
      if (!block || typeof block !== 'object') continue;
      const content = (block as Record<string, unknown>).content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        if (!part || typeof part !== 'object') continue;
        const p = part as Record<string, unknown>;
        if (p.type === 'output_text' && typeof p.text === 'string') {
          chunks.push(p.text);
        }
      }
    }
    if (chunks.length > 0) return chunks.join('');
  }
  if (typeof r.response === 'string') return r.response;
  if (Array.isArray(r.choices) && r.choices[0] && typeof r.choices[0] === 'object') {
    const msg = (r.choices[0] as Record<string, unknown>).message;
    if (msg && typeof msg === 'object' && typeof (msg as Record<string, unknown>).content === 'string') {
      return (msg as Record<string, unknown>).content as string;
    }
  }
  return '';
}

export async function runAdaptionOcr(
  rawImageDataUrl: unknown,
  rawFileName: unknown,
  cfg: OcrConfig,
): Promise<OcrHttpResult> {
  if (typeof rawImageDataUrl !== 'string' || !rawImageDataUrl.trim()) {
    return {
      status: 400,
      body: { error: 'Field "imageDataUrl" must be a non-empty base64 data URL' },
    };
  }
  const imageUrl = rawImageDataUrl.trim();
  if (imageUrl.length > MAX_DATA_URL_CHARS) {
    return {
      status: 413,
      body: { error: 'Image exceeds 3.2 MB encoded upload limit' },
    };
  }
  if (!DATA_URL_RE.test(imageUrl)) {
    return {
      status: 400,
      body: { error: 'Only PNG, JPEG, or WebP base64 image data URLs are supported' },
    };
  }

  const apiKey = normalizeApiKey(cfg.adaptionApiKey);
  if (!apiKey.startsWith('pt_')) {
    return {
      status: 503,
      body: { error: 'OCR provider is not configured on this server.' },
    };
  }

  const safeName =
    typeof rawFileName === 'string' && rawFileName.trim()
      ? rawFileName.replace(/[\r\n<>]/g, '').trim().slice(0, 80)
      : 'screenshot';
  const baseUrl = (cfg.adaptionBaseUrl?.trim() || DEFAULT_ADAPTION_BASE_URL).replace(/\/$/, '');
  const preferred = cfg.adaptionModel?.trim();
  const candidates = preferred ? [preferred] : OCR_MODEL_ORDER;

  const t0 = Date.now();
  for (const modelId of candidates) {
    try {
      const res = await fetch(`${baseUrl}/responses`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelId,
          instructions: OCR_INSTRUCTIONS,
          input: [
            {
              role: 'user',
              content: [
                {
                  type: 'input_text',
                  text: `Transcribe all visible client project message text verbatim from "${safeName}".`,
                },
                {
                  type: 'input_image',
                  image_url: imageUrl,
                },
              ],
            },
          ],
          max_output_tokens: 2000,
          temperature: 0,
          store: false,
        }),
        signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
      });

      if (!res.ok) {
        if (res.status === 400 || res.status === 404) continue;
        return {
          status: 502,
          body: { error: `OCR provider returned HTTP ${res.status}` },
        };
      }

      const data = await res.json();
      const text = readAdaptionText(data).trim().slice(0, MAX_OUTPUT_CHARS);
      if (!text) {
        return {
          status: 502,
          body: { error: 'No readable text was detected in the image.' },
        };
      }

      return {
        status: 200,
        body: {
          ok: true,
          model: `adaption:${modelId}`,
          text,
          durationMs: Date.now() - t0,
        },
      };
    } catch {
      continue;
    }
  }

  return {
    status: 502,
    body: { error: 'OCR provider is temporarily unavailable.' },
  };
}

interface MinimalReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface MinimalRes {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

function getHeader(req: MinimalReq, key: string): string {
  const val = req.headers[key.toLowerCase()];
  return Array.isArray(val) ? val[0] ?? '' : val ?? '';
}

export default async function handler(req: MinimalReq, res: MinimalRes): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end();
    return;
  }

  if (method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const forwarded = getHeader(req, 'x-forwarded-for');
  const clientIp = (forwarded.split(',')[0] || req.socket?.remoteAddress || 'unknown').trim();
  if (isRateLimited(clientIp)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '600');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'OCR rate limit reached. Try again later.' }));
    return;
  }

  const nodeEnv =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

  let bodyObj: { imageDataUrl?: unknown; fileName?: unknown } = {};
  if (typeof req.body === 'string') {
    try {
      bodyObj = JSON.parse(req.body) as { imageDataUrl?: unknown; fileName?: unknown };
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Invalid JSON body' }));
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    bodyObj = req.body as { imageDataUrl?: unknown; fileName?: unknown };
  }

  const result = await runAdaptionOcr(bodyObj.imageDataUrl, bodyObj.fileName, {
    adaptionApiKey: nodeEnv.ADAPTION_API_KEY,
    adaptionModel: nodeEnv.ADAPTION_OCR_MODEL || nodeEnv.ADAPTION_MODEL,
    adaptionBaseUrl: nodeEnv.ADAPTION_BASE_URL,
  });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
