import { PiiEntity, RedactionResult } from '../types/brief';

const UPI_HANDLES = new Set([
  'ybl',
  'okaxis',
  'okhdfcbank',
  'okicici',
  'oksbi',
  'paytm',
  'upi',
  'ibl',
  'axl',
  'apl',
  'fbl',
  'hdfcbank',
  'icici',
  'sbi',
  'kotak',
  'axisbank',
  'pnb',
  'barodampay',
  'pingpay',
  'jupiteraxis',
  'naviaxis',
  'sliceaxis',
  'airtel',
]);

interface RawHit {
  type: PiiEntity['type'];
  label: string;
  start: number;
  end: number;
  original: string;
  tag: string;
}

export function detectPii(text: string): PiiEntity[] {
  const hits: RawHit[] = [];

  // 1. Tokenized repository / secret URLs (trim trailing sentence punctuation)
  const urlRe = /https?:\/\/[^\s)>\]]+(?:token|key|secret|auth|password|sig)=[^\s)>\]]+/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(text)) !== null) {
    const cleaned = m[0].replace(/[.,;:!?]+$/, '');
    if (!cleaned) continue;
    hits.push({
      type: 'token_url',
      label: 'Tokenized URL',
      start: m.index,
      end: m.index + cleaned.length,
      original: cleaned,
      tag: 'REDACTED_URL',
    });
  }

  // 2. GSTIN (strict 15-character Indian standard)
  const gstinRe = /\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g;
  while ((m = gstinRe.exec(text)) !== null) {
    hits.push({
      type: 'gstin',
      label: 'GSTIN',
      start: m.index,
      end: m.index + m[0].length,
      original: m[0],
      tag: 'REDACTED_GSTIN',
    });
  }

  // 2b. PAN (10-character Indian tax identifier; skip spans overlapping GSTIN)
  const panRe = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
  while ((m = panRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    hits.push({
      type: 'pan',
      label: 'PAN',
      start,
      end,
      original: m[0],
      tag: 'REDACTED_PAN',
    });
  }

  // 3. IFSC code (11-character Indian bank branch code; skip overlaps)
  const ifscRe = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
  while ((m = ifscRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    hits.push({
      type: 'ifsc',
      label: 'IFSC',
      start,
      end,
      original: m[0],
      tag: 'REDACTED_IFSC',
    });
  }

  // 4. Context-anchored Bank Account numbers (9-18 digits after A/C, Account, Acct)
  // Redact only the digits span and run before Aadhaar and phone detection.
  const bankRe = /\b(?:a\/c|account|acct)(?:\s*(?:no\.?|number|#))?\s*[:#-]?\s*(\d{9,18})\b/gi;
  while ((m = bankRe.exec(text)) !== null) {
    const digits = m[1];
    const digitsStart = m.index + m[0].lastIndexOf(digits);
    const digitsEnd = digitsStart + digits.length;
    if (hits.some((h) => digitsStart < h.end && digitsEnd > h.start)) continue;
    hits.push({
      type: 'bank_account',
      label: 'Bank account',
      start: digitsStart,
      end: digitsEnd,
      original: digits,
      tag: 'REDACTED_BANK_ACCOUNT',
    });
  }

  // 5. Aadhaar (12-digit Indian national ID starting with 2-9; run before phone)
  const aadhaarRe = /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g;
  while ((m = aadhaarRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    hits.push({
      type: 'aadhaar',
      label: 'Aadhaar',
      start,
      end,
      original: m[0],
      tag: 'REDACTED_AADHAAR',
    });
  }

  // 6. Email addresses (must contain a dot in the domain part)
  const emailRe = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  while ((m = emailRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    hits.push({
      type: 'email',
      label: 'Email address',
      start,
      end,
      original: m[0],
      tag: 'REDACTED_EMAIL',
    });
  }

  // 7. UPI IDs (negative lookahead excludes emails while allowing trailing sentence period)
  const upiRe = /\b([a-zA-Z0-9._-]{2,64})@([a-zA-Z]{2,20})\b(?!\.[a-zA-Z0-9])/g;
  while ((m = upiRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    const handle = m[2].toLowerCase();
    const userPart = m[1];
    if (UPI_HANDLES.has(handle) || /^\d{10}$/.test(userPart)) {
      hits.push({
        type: 'upi',
        label: 'UPI ID',
        start,
        end,
        original: m[0],
        tag: 'REDACTED_UPI',
      });
    }
  }

  // 8. Indian (+91) and international phone numbers (leading boundary prevents partial serial matches)
  const phoneRe =
    /(?<![\d+])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b|(?<![\d+])\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{4}\b/g;
  while ((m = phoneRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    hits.push({
      type: 'phone',
      label: 'Phone number',
      start,
      end,
      original: m[0],
      tag: 'REDACTED_PHONE',
    });
  }

  // Sort and deduplicate overlapping spans (prefer earlier, longer match)
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const deduped: PiiEntity[] = [];
  let lastEnd = -1;
  let counter = 1;
  for (const h of hits) {
    if (h.start < lastEnd) continue;
    deduped.push({
      id: `pii-${counter++}`,
      type: h.type,
      label: h.label,
      original: h.original,
      placeholder: `[${h.tag}]`,
      start: h.start,
      end: h.end,
    });
    lastEnd = h.end;
  }
  return deduped;
}

export function redactPii(text: string): RedactionResult {
  const entities = detectPii(text);
  if (entities.length === 0) {
    return {
      redactedText: text,
      entities: [],
      offsetMap: [
        {
          redactedStart: 0,
          redactedEnd: text.length,
          originalStart: 0,
          originalEnd: text.length,
        },
      ],
    };
  }

  let out = '';
  let origCursor = 0;
  const offsetMap: RedactionResult['offsetMap'] = [];

  for (const ent of entities) {
    if (ent.start > origCursor) {
      const unchanged = text.slice(origCursor, ent.start);
      offsetMap.push({
        redactedStart: out.length,
        redactedEnd: out.length + unchanged.length,
        originalStart: origCursor,
        originalEnd: ent.start,
      });
      out += unchanged;
    }
    out += ent.placeholder;
    origCursor = ent.end;
  }

  if (origCursor < text.length) {
    const tail = text.slice(origCursor);
    offsetMap.push({
      redactedStart: out.length,
      redactedEnd: out.length + tail.length,
      originalStart: origCursor,
      originalEnd: text.length,
    });
    out += tail;
  }

  return { redactedText: out, entities, offsetMap };
}

export function mapRedactedOffsetToOriginal(
  offset: number,
  offsetMap: RedactionResult['offsetMap'],
): number | null {
  for (const seg of offsetMap) {
    if (offset >= seg.redactedStart && offset <= seg.redactedEnd) {
      return seg.originalStart + (offset - seg.redactedStart);
    }
  }
  return null;
}
