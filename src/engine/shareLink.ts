import { DOMAIN_MAP } from '../data/checklists';
import { DomainId, ReviewResult } from '../types/brief';
import { scopeFingerprint } from './hash';
import { redactPii } from './piiRedactor';
import { sanitizePlainText } from './sanitize';

export interface SharePayloadV1 {
  v: 1;
  id: string;
  d: DomainId;
  s: number;
  b: string;
  t: string;
  c: Array<[string, string, string?]>;
  x: Array<[string, string?]>;
  o: Array<[string, string]>;
  q: string[];
}

const MAX_TOKEN_CHARS = 12000;
const MAX_DECOMPRESSED_BYTES = 32768;

function cleanAndRedact(value: string, maxLen: number): string {
  const redacted = redactPii(value).redactedText.replace(/\s+/g, ' ').trim();
  return redacted.length > maxLen ? `${redacted.slice(0, maxLen - 1).trimEnd()}…` : redacted;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) return null;
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return merged;
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const readPromise = readStreamWithLimit(cs.readable, MAX_DECOMPRESSED_BYTES);
    const writePromise = writer.write(copy).then(() => writer.close());
    const [out] = await Promise.all([readPromise, writePromise]);
    return out;
  } catch {
    return null;
  }
}

async function inflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const readPromise = readStreamWithLimit(ds.readable, MAX_DECOMPRESSED_BYTES);
    const writePromise = writer.write(copy).then(() => writer.close());
    const [out] = await Promise.all([readPromise, writePromise]);
    return out;
  } catch {
    return null;
  }
}

export function buildSharePayload(review: ReviewResult): SharePayloadV1 {
  const isExclusionValue = (val: string) => /out of scope\s*\(explicitly excluded\)/i.test(val);

  const confirmed: SharePayloadV1['c'] = [];
  const excluded: SharePayloadV1['x'] = [];
  const excludedLabels = new Set<string>();
  const openFields: SharePayloadV1['o'] = [];

  for (const field of review.briefFields) {
    if (field.isTbc) {
      openFields.push([cleanAndRedact(field.fieldKey, 48), cleanAndRedact(field.label, 80)]);
      continue;
    }
    if (isExclusionValue(field.value)) {
      const lbl = cleanAndRedact(field.label, 80);
      excludedLabels.add(lbl.toLowerCase());
      const q = field.sourceQuote ? cleanAndRedact(field.sourceQuote, 160) : undefined;
      excluded.push(q ? [lbl, q] : [lbl]);
      continue;
    }
    const val = cleanAndRedact(field.value, 180);
    const q = field.sourceQuote ? cleanAndRedact(field.sourceQuote, 160) : undefined;
    confirmed.push(q ? [cleanAndRedact(field.label, 80), val, q] : [cleanAndRedact(field.label, 80), val]);
  }

  // Include explicit exclusions that came from non-brief items (e.g. deferred/excluded constraints).
  for (const item of review.items) {
    if (item.status === 'confirmed' && isExclusionValue(item.normalizedValue)) {
      const lbl = cleanAndRedact(item.label, 80);
      if (excludedLabels.has(lbl.toLowerCase())) continue;
      excludedLabels.add(lbl.toLowerCase());
      const q = item.verbatimQuote ? cleanAndRedact(item.verbatimQuote, 160) : undefined;
      excluded.push(q ? [lbl, q] : [lbl]);
    }
  }

  const questions = review.questions.slice(0, 7).map((q) => cleanAndRedact(q.text, 240));

  return {
    v: 1,
    id: scopeFingerprint(review.normalizedInput),
    d: review.domain,
    s: Math.max(0, Math.min(100, Math.round(review.risk.score))),
    b: cleanAndRedact(review.risk.bandLabel, 40),
    t: review.analyzedAt.slice(0, 10),
    c: confirmed.slice(0, 30),
    x: excluded.slice(0, 20),
    o: openFields.slice(0, 20),
    q: questions,
  };
}

export async function encodeSharePayload(payload: SharePayloadV1): Promise<string> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await deflateRaw(jsonBytes);
  if (compressed && compressed.byteLength < jsonBytes.byteLength) {
    return `c1.${bytesToBase64Url(compressed)}`;
  }
  return `u1.${bytesToBase64Url(jsonBytes)}`;
}

function sanitizeFieldStr(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = sanitizePlainText(raw).trim();
  if (!cleaned) return '';
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export async function decodeSharePayload(token: string): Promise<SharePayloadV1 | null> {
  if (!token || typeof token !== 'string' || token.length > MAX_TOKEN_CHARS) return null;
  let bytes: Uint8Array | null = null;
  if (token.startsWith('c1.')) {
    const raw = base64UrlToBytes(token.slice(3));
    if (!raw) return null;
    bytes = await inflateRaw(raw);
  } else if (token.startsWith('u1.')) {
    const raw = base64UrlToBytes(token.slice(3));
    if (!raw || raw.byteLength > MAX_DECOMPRESSED_BYTES) return null;
    bytes = raw;
  } else {
    return null;
  }
  if (!bytes) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1) return null;
  if (typeof obj.d !== 'string' || !(obj.d in DOMAIN_MAP)) return null;
  if (typeof obj.id !== 'string' || !/^[a-f0-9]{8,64}$/i.test(obj.id)) return null;

  const score = typeof obj.s === 'number' && Number.isFinite(obj.s) ? Math.max(0, Math.min(100, Math.round(obj.s))) : 0;
  const band = sanitizeFieldStr(obj.b, 40) ?? '';
  const dateStr = sanitizeFieldStr(obj.t, 20) ?? '';

  const c: SharePayloadV1['c'] = [];
  if (Array.isArray(obj.c)) {
    for (const row of obj.c.slice(0, 30)) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const lbl = sanitizeFieldStr(row[0], 80);
      const val = sanitizeFieldStr(row[1], 180);
      if (!lbl || val === null) continue;
      const quote = row[2] !== undefined ? sanitizeFieldStr(row[2], 160) : null;
      c.push(quote ? [lbl, val, quote] : [lbl, val]);
    }
  }

  const x: SharePayloadV1['x'] = [];
  if (Array.isArray(obj.x)) {
    for (const row of obj.x.slice(0, 20)) {
      if (!Array.isArray(row) || row.length < 1) continue;
      const lbl = sanitizeFieldStr(row[0], 80);
      if (!lbl) continue;
      const quote = row[1] !== undefined ? sanitizeFieldStr(row[1], 160) : null;
      x.push(quote ? [lbl, quote] : [lbl]);
    }
  }

  const o: SharePayloadV1['o'] = [];
  if (Array.isArray(obj.o)) {
    for (const row of obj.o.slice(0, 20)) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const key = sanitizeFieldStr(row[0], 48);
      const lbl = sanitizeFieldStr(row[1], 80);
      if (!key || !lbl) continue;
      o.push([key, lbl]);
    }
  }

  const q: string[] = [];
  if (Array.isArray(obj.q)) {
    for (const entry of obj.q.slice(0, 7)) {
      const text = sanitizeFieldStr(entry, 240);
      if (text) q.push(text);
    }
  }

  return {
    v: 1,
    id: obj.id.toLowerCase(),
    d: obj.d as DomainId,
    s: score,
    b: band || (score <= 20 ? 'Ready to quote' : score <= 60 ? 'Clarify first' : 'High scope risk'),
    t: dateStr,
    c,
    x,
    o,
    q,
  };
}

export function buildConfirmUrl(token: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://parse.rahulsanjivr.me');
  return `${base.replace(/\/$/, '')}/#confirm=${token}`;
}

export function formatClientConfirmationReply(
  payload: SharePayloadV1,
  answers: Record<string, string>,
  clientName?: string,
): string {
  const todayIso = new Date().toISOString().slice(0, 10);
  const nameClean = (clientName ?? '').replace(/[\r\n:]+/g, ' ').trim();
  const namePart = nameClean ? ` by ${nameClean}` : '';
  const lines: string[] = [`Client: Confirmed scope #${payload.id} (${todayIso})${namePart}.`];

  let answerCount = 0;
  payload.q.forEach((question, idx) => {
    const ans = (answers[`q-${idx}`] ?? '').trim();
    if (!ans) return;
    answerCount++;
    const label = question.length > 90 ? `${question.slice(0, 89).trimEnd()}…` : question;
    lines.push(`${label}: ${ans}`);
  });

  if (payload.q.length === 0) {
    payload.o.forEach(([, lbl], idx) => {
      const ans = (answers[`o-${idx}`] ?? '').trim();
      if (!ans) return;
      answerCount++;
      lines.push(`${lbl}: ${ans}`);
    });
  }

  if (answerCount === 0 && payload.o.length > 0) {
    payload.o.forEach(([, lbl], idx) => {
      const ans = (answers[`o-${idx}`] ?? '').trim();
      if (!ans) return;
      answerCount++;
      lines.push(`${lbl}: ${ans}`);
    });
  }

  const agreedNote =
    payload.x.length > 0
      ? `Agreed on ${payload.c.length} confirmed item(s) and ${payload.x.length} explicit exclusion(s).`
      : `Agreed on ${payload.c.length} confirmed item(s).`;
  lines.push(agreedNote);

  return lines.join('\n');
}
