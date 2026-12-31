import { describe, expect, it } from 'vitest';
import { verifyCandidateSpan } from '../../src/engine/verificationGate';

describe('UTF-16 Exact-Substring Verification Gate', () => {
  it('slices UTF-16 surrogate pairs accurately around emojis', () => {
    const raw = 'Need a simple site 🦊 budget is 18k.';
    const target = 'budget is 18k';
    const start = raw.indexOf(target);
    const end = start + target.length;
    expect(raw.slice(start, end)).toBe(target);

    // Code-point index would be shifted left by 1 because 🦊 is 2 UTF-16 code units.
    const verdict = verifyCandidateSpan(raw, target, start - 1, end - 1);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.span.start).toBe(start);
      expect(verdict.span.end).toBe(end);
      expect(raw.slice(verdict.span.start, verdict.span.end)).toBe(target);
    }
  });

  it('rejects paraphrased or typo-corrected quotes', () => {
    const raw = 'We need a modern bakery website with simple sa login.';
    const altered = verifyCandidateSpan(raw, 'We need a modern bakery site with simple login.');
    expect(altered.ok).toBe(false);
    if (!altered.ok) {
      expect(altered.reason).toBe('paraphrased_or_typo_altered');
    }
  });

  it('remaps lossless smart-quote and whitespace differences back to original UTF-16 offsets', () => {
    const raw = 'Client said "keep   budget\n  at 18k" today.';
    const candidate = '“keep budget at 18k”';
    const verdict = verifyCandidateSpan(raw, candidate);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.matchKind).toBe('lossless_remap');
      expect(raw.slice(verdict.span.start, verdict.span.end)).toBe('"keep   budget\n  at 18k"');
    }
  });

  it('blocks positive confirmation when a preceding negation word was omitted', () => {
    const raw = 'We do not need payment gateway in Phase 1.';
    const verdict = verifyCandidateSpan(raw, 'payment gateway', null, null, {
      requirePositivePolarity: true,
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.reason).toBe('missing_negation');
    }
  });

  it('rejects empty or null quotes as ungrounded assumptions', () => {
    expect(verifyCandidateSpan('Build a site.', null).ok).toBe(false);
    expect(verifyCandidateSpan('Build a site.', '   ').ok).toBe(false);
  });

  it('disambiguates repeated phrases by nearest offset hint', () => {
    const raw = 'Use Shopify first. Later update: Use Shopify for catalog only.';
    const secondIdx = raw.lastIndexOf('Use Shopify');
    const verdict = verifyCandidateSpan(raw, 'Use Shopify', secondIdx, secondIdx + 11);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.span.start).toBe(secondIdx);
    }
  });
});
