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
    expect(res.redactedText).toContain('[REDACTED_URL]. Launch 2027-03-15.');
  });

  it('masks PAN and Aadhaar without colliding with GSTIN or phone numbers', () => {
    const input =
      'Billing GSTIN 22AAAAA0000A1Z5, PAN ABCDE1234F, Aadhaar 2345 6789 0123 and alt 3456-7890-1234.';
    const res = redactPii(input);

    const byType = new Map<string, string[]>();
    for (const e of res.entities) {
      byType.set(e.type, [...(byType.get(e.type) ?? []), e.original]);
    }
    expect(byType.get('gstin')).toEqual(['22AAAAA0000A1Z5']);
    expect(byType.get('pan')).toEqual(['ABCDE1234F']);
    expect(byType.get('aadhaar')).toEqual(['2345 6789 0123', '3456-7890-1234']);
    expect(byType.get('phone')).toBeUndefined();

    expect(res.redactedText).not.toContain('ABCDE1234F');
    expect(res.redactedText).not.toContain('2345 6789 0123');
    expect(res.redactedText).not.toContain('3456-7890-1234');
    expect(res.redactedText).toContain('[REDACTED_GSTIN]');
    expect(res.redactedText).toContain('[REDACTED_PAN]');
    expect(res.redactedText).toContain('[REDACTED_AADHAAR]');
  });

  it('masks IFSC and context-anchored bank account without colliding with Aadhaar or phone', () => {
    const input =
      'Transfer to A/C 123456789012, IFSC HDFC0001234. Account No. 00987654321098 also valid. Aadhaar 2345 6789 0123.';
    const res = redactPii(input);

    const byType = new Map<string, string[]>();
    for (const e of res.entities) {
      byType.set(e.type, [...(byType.get(e.type) ?? []), e.original]);
    }
    expect(byType.get('ifsc')).toEqual(['HDFC0001234']);
    expect(byType.get('bank_account')).toEqual(['123456789012', '00987654321098']);
    expect(byType.get('aadhaar')).toEqual(['2345 6789 0123']);
    expect(byType.get('phone')).toBeUndefined();

    expect(res.redactedText).toContain('A/C [REDACTED_BANK_ACCOUNT], IFSC [REDACTED_IFSC]');
    expect(res.redactedText).toContain('Account No. [REDACTED_BANK_ACCOUNT]');
    expect(res.redactedText).not.toContain('HDFC0001234');
    expect(res.redactedText).not.toContain('123456789012');
    expect(res.redactedText).not.toContain('00987654321098');
  });

  it('does not corrupt 15-digit serial numbers as phone numbers and keeps UPI/email distinct', () => {
    const input = 'Order 123459876543210 confirmed. Contact priya@agency.com or pay 9876543210@ybl.';
    const res = redactPii(input);

    expect(res.redactedText).toContain('Order 123459876543210');
    expect(res.redactedText).toContain('[REDACTED_EMAIL]');
    expect(res.redactedText).toContain('[REDACTED_UPI].');
    expect(res.entities.some((e) => e.type === 'phone')).toBe(false);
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
