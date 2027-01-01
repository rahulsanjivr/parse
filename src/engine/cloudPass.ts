import {
  BaselineClaim,
  DomainId,
  ExtractedItem,
  RedactionResult,
  RejectedClaim,
  RequirementCategory,
  RequirementStatus,
} from '../types/brief';
import { mapRedactedOffsetToOriginal } from './piiRedactor';
import { verifyCandidateSpan } from './verificationGate';

export interface CloudCandidateItem {
  fieldKey?: string;
  category?: RequirementCategory;
  label?: string;
  status?: RequirementStatus;
  normalizedValue?: string;
  verbatimQuote?: string | null;
  reason?: string;
}

export interface CloudWorkerResponse {
  model: string;
  items?: CloudCandidateItem[];
  naiveClaims?: Array<{ field: string; value: string; invented?: boolean; reason?: string }>;
}

export interface CloudPassResult {
  status: 'ok' | 'unavailable' | 'rate_limited' | 'error';
  message: string;
  model: string | null;
  durationMs: number;
  verifiedItems: ExtractedItem[];
  rejectedClaims: RejectedClaim[];
  baselineClaims: BaselineClaim[] | null;
}

const VALID_CATEGORIES = new Set<RequirementCategory>([
  'Deliverable',
  'Feature',
  'Constraint',
  'Date',
  'Responsibility',
]);

const VALID_STATUSES = new Set<RequirementStatus>(['confirmed', 'unclear', 'missing']);

export function getCloudWorkerUrl(): string {
  const envUrl = import.meta.env?.VITE_CLOUD_WORKER_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) return envUrl.trim();
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    return '/api/review';
  }
  return '';
}

export async function runCloudPass(
  originalText: string,
  redaction: RedactionResult,
  domain: DomainId,
  signal?: AbortSignal,
): Promise<CloudPassResult> {
  const workerUrl = getCloudWorkerUrl();
  if (!workerUrl) {
    return {
      status: 'unavailable',
      message: 'No cloud endpoint configured. Local verification remains active.',
      model: null,
      durationMs: 0,
      verifiedItems: [],
      rejectedClaims: [],
      baselineClaims: null,
    };
  }

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const CLOUD_TIMEOUT_MS = 20000;
  let timedOut = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let fallbackController: AbortController | null = null;
  let effectiveSignal: AbortSignal | undefined = signal;

  try {
    if (
      typeof AbortSignal !== 'undefined' &&
      typeof AbortSignal.timeout === 'function'
    ) {
      const timeoutSig = AbortSignal.timeout(CLOUD_TIMEOUT_MS);
      effectiveSignal =
        signal && typeof AbortSignal.any === 'function'
          ? AbortSignal.any([signal, timeoutSig])
          : signal ?? timeoutSig;
      if (signal && typeof AbortSignal.any !== 'function') {
        fallbackController = new AbortController();
        const relay = () => fallbackController?.abort(signal.reason);
        signal.addEventListener('abort', relay, { once: true });
        fallbackTimer = setTimeout(() => {
          timedOut = true;
          fallbackController?.abort();
        }, CLOUD_TIMEOUT_MS);
        effectiveSignal = fallbackController.signal;
      }
    } else {
      fallbackController = new AbortController();
      if (signal) {
        if (signal.aborted) fallbackController.abort(signal.reason);
        else {
          signal.addEventListener('abort', () => fallbackController?.abort(signal.reason), {
            once: true,
          });
        }
      }
      fallbackTimer = setTimeout(() => {
        timedOut = true;
        fallbackController?.abort();
      }, CLOUD_TIMEOUT_MS);
      effectiveSignal = fallbackController.signal;
    }

    const payload = JSON.stringify({
      text: redaction.redactedText,
      domain,
    });
    const preferSameOrigin =
      typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol);
    const hasExplicitWorker = /^https?:\/\//i.test(workerUrl);
    const primaryEndpoint = preferSameOrigin
      ? '/api/review'
      : `${workerUrl.replace(/\/$/, '')}/api/review`;

    let res = await fetch(primaryEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      signal: effectiveSignal,
    });

    if (preferSameOrigin && (res.status === 404 || res.status === 405) && hasExplicitWorker) {
      res = await fetch(`${workerUrl.replace(/\/$/, '')}/api/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal: effectiveSignal,
      });
    }

    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);

    if (res.status === 429) {
      return {
        status: 'rate_limited',
        message: 'Cloud check rate limit reached. Local verification remains active.',
        model: null,
        durationMs: elapsed,
        verifiedItems: [],
        rejectedClaims: [],
        baselineClaims: null,
      };
    }

    if (!res.ok) {
      return {
        status: 'error',
        message: `Cloud check returned HTTP ${res.status}. Local verification remains active.`,
        model: null,
        durationMs: elapsed,
        verifiedItems: [],
        rejectedClaims: [],
        baselineClaims: null,
      };
    }

    const data = (await res.json()) as CloudWorkerResponse;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const verifiedItems: ExtractedItem[] = [];
    const rejectedClaims: RejectedClaim[] = [];

    for (let i = 0; i < rawItems.length; i++) {
      const cand = rawItems[i];
      const summary = String(cand.normalizedValue || cand.label || '').trim();
      const quote = typeof cand.verbatimQuote === 'string' ? cand.verbatimQuote.trim() : '';
      const status: RequirementStatus = VALID_STATUSES.has(cand.status as RequirementStatus)
        ? (cand.status as RequirementStatus)
        : 'unclear';
      const category: RequirementCategory = VALID_CATEGORIES.has(cand.category as RequirementCategory)
        ? (cand.category as RequirementCategory)
        : 'Constraint';

      if (status === 'missing') continue;

      // Map redacted quote position back to original text if available
      const redIdx = quote ? redaction.redactedText.indexOf(quote) : -1;
      const hintStart = redIdx >= 0 ? mapRedactedOffsetToOriginal(redIdx, redaction.offsetMap) : null;
      const hintEnd =
        redIdx >= 0 && hintStart !== null ? hintStart + quote.length : null;

      const verdict = verifyCandidateSpan(originalText, quote, hintStart, hintEnd, {
        requirePositivePolarity: status === 'confirmed',
      });

      if (!verdict.ok) {
        rejectedClaims.push({
          id: `cloud-rej-${i + 1}`,
          attemptedSummary: summary || 'Unnamed claim',
          attemptedQuote: quote,
          rejectionReason: verdict.reason,
          source: 'cloud_ai',
          detail: verdict.detail,
        });
        continue;
      }

      verifiedItems.push({
        id: `cloud-${i + 1}`,
        fieldKey: cand.fieldKey ? String(cand.fieldKey) : `cloud_${i + 1}`,
        category,
        label: String(cand.label || summary || 'Cloud finding'),
        status,
        impactTier: status === 'unclear' ? 'medium' : 'high',
        normalizedValue: summary || verdict.span.quote,
        verbatimQuote: verdict.span.quote,
        startOffset: verdict.span.start,
        endOffset: verdict.span.end,
        messageIndex: null,
        reason: String(cand.reason || 'Verified verbatim quote from optional cloud check.'),
        source: 'cloud_ai',
      });
    }

    const baselineClaims: BaselineClaim[] | null = Array.isArray(data.naiveClaims)
      ? data.naiveClaims
          .filter((c) => c && typeof c.field === 'string' && typeof c.value === 'string')
          .map((c, idx) => ({
            id: `cloud-bl-${idx + 1}`,
            field: c.field,
            value: c.value,
            invented: Boolean(c.invented),
            reason: c.reason || (c.invented ? 'Not stated in client text.' : 'Matches client text.'),
          }))
      : null;

    return {
      status: 'ok',
      message: `Cloud check verified ${verifiedItems.length} quote${verifiedItems.length === 1 ? '' : 's'} and rejected ${rejectedClaims.length}.`,
      model: data.model || 'Workers AI',
      durationMs: elapsed,
      verifiedItems,
      rejectedClaims,
      baselineClaims,
    };
  } catch (err) {
    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
    const isTimeout =
      timedOut ||
      (typeof err === 'object' && err !== null && 'name' in err && (err as { name: string }).name === 'TimeoutError');
    const aborted = !isTimeout && err instanceof DOMException && err.name === 'AbortError';
    return {
      status: 'error',
      message: isTimeout
        ? 'Cloud check timed out after 20s. Local verification remains active.'
        : aborted
          ? 'Cloud check cancelled.'
          : 'Cloud check unreachable offline. Local verification remains active.',
      model: null,
      durationMs: elapsed,
      verifiedItems: [],
      rejectedClaims: [],
      baselineClaims: null,
    };
  } finally {
    if (fallbackTimer !== null) clearTimeout(fallbackTimer);
  }
}
