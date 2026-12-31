import { describe, expect, it } from 'vitest';
import { mapRedactedOffsetToOriginal, redactPii } from '../../src/engine/piiRedactor';

describe('Client-Side PII Redactor', () => {
  it('masks email, +91 phone, GSTIN, UPI ID, and tokenized URL accurately', () => {
    const input =
      'Invoice priya.nair@kaveribakes.in or call +91 98765 43210. GSTIN 22AAAAA0000A1Z5, UPI 9876543210@ybl. Repo: https://github.com/kaveri/store?token=ghp_abc12345. Launch 2027-03-15.';
    const res = redactPii(input);

    const types = res.entities.map((e) => e.type);
    expect(types).toContain('email');
    expect(types).toContain('phone');
    expect(types).toContain('gstin');
    expect(types).toContain('upi');
    expect(types).toContain('token_url');

    expect(res.redactedText).not.toContain('priya.nair@kaveribakes.in');
    expect(res.redactedText).not.toContain('22AAAAA0000A1Z5');
    expect(res.redactedText).not.toContain('9876543210@ybl');
    expect(res.redactedText).not.toContain('ghp_abc12345');
    expect(res.redactedText).toContain('[REDACTED_EMAIL]');
    expect(res.redactedText).toContain('[REDACTED_GSTIN]');
    expect(res.redactedText).toContain('[REDACTED_UPI]');
    expect(res.redactedText).toContain('[REDACTED_PHONE]');
    expect(res.redactedText).toContain('[REDACTED_URL]');
    expect(res.redactedText).toContain('Launch 2027-03-15.');
  });

  it('preserves reversible offset mapping back to original UTF-16 text', () => {
    const input = 'Mail test@example.com for details. Launch 2027-03-15.';
    const res = redactPii(input);
    const phrase = 'Launch 2027-03-15';
    const redIdx = res.redactedText.indexOf(phrase);
    expect(redIdx).toBeGreaterThan(-1);
    const origIdx = mapRedactedOffsetToOriginal(redIdx, res.offsetMap);
    expect(origIdx).not.toBeNull();
    expect(input.slice(origIdx!, origIdx! + phrase.length)).toBe(phrase);
  });
});
