import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../../src/engine/analyze';
import { scopeFingerprint, sha256Hex } from '../../src/engine/hash';
import {
  buildConfirmUrl,
  buildSharePayload,
  decodeSharePayload,
  encodeSharePayload,
  formatClientConfirmationReply,
} from '../../src/engine/shareLink';

describe('sha256Hex & scopeFingerprint', () => {
  it('matches NIST FIPS 180-4 test vectors including UTF-8 input', () => {
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex('₹1,20,000')).toMatch(/^[a-f0-9]{64}$/);
    expect(scopeFingerprint('abc')).toBe('ba7816bf8f01');
  });
});

describe('shareLink (#confirm=...) redaction & roundtrip', () => {
  it('redacts all PII types before building or encoding a shareable client link', async () => {
    const raw =
      'Need 5 pages WordPress store for Rs. 50,000. NO payment gateway. Contact priya.nair@example.in, +91 98765 43210, GSTIN 33AABCV1234F1Z5, PAN AABCV1234F, Aadhaar 2345 6789 0123, UPI 9876543210@ybl.';
    const review = analyzeRequest(raw);
    const payload = buildSharePayload(review);
    const token = await encodeSharePayload(payload);
    const url = buildConfirmUrl(token, 'https://parse.rahulsanjivr.me');
    const serialized = JSON.stringify(payload);

    for (const secret of [
      'priya.nair@example.in',
      '98765 43210',
      '33AABCV1234F1Z5',
      'AABCV1234F',
      '2345 6789 0123',
      '9876543210@ybl',
    ]) {
      expect(serialized).not.toContain(secret);
      expect(url).not.toContain(secret);
    }

    expect(url.startsWith('https://parse.rahulsanjivr.me/#confirm=')).toBe(true);
    expect(payload.x.some(([lbl]) => /payment/i.test(lbl))).toBe(true);

    const decoded = await decodeSharePayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(payload.id);
    expect(decoded?.d).toBe(payload.d);
    expect(decoded?.c.length).toBe(payload.c.length);
    expect(decoded?.x.length).toBe(payload.x.length);
    expect(decoded?.q.length).toBe(payload.q.length);
  });

  it('decodes uncompressed u1. tokens cleanly and rejects malformed or oversized hashes', async () => {
    const review = analyzeRequest('Need 4 pages Next.js site.');
    const payload = buildSharePayload(review);
    const b64url = btoa(JSON.stringify(payload))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const decoded = await decodeSharePayload(`u1.${b64url}`);
    expect(decoded?.id).toBe(payload.id);

    expect(await decodeSharePayload('')).toBeNull();
    expect(await decodeSharePayload('x9.invalid')).toBeNull();
    expect(await decodeSharePayload('u1.%%%notbase64%%%')).toBeNull();
    expect(await decodeSharePayload(`u1.${'a'.repeat(12500)}`)).toBeNull();
    const badVersion = btoa(JSON.stringify({ ...payload, v: 99 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(await decodeSharePayload(`u1.${badVersion}`)).toBeNull();
  });

  it('formats client confirmation replies with a valid Client: header that lowers readiness score', () => {
    const initial = analyzeRequest('Need a modern website quickly.');
    const payload = buildSharePayload(initial);
    const reply = formatClientConfirmationReply(
      payload,
      {
        'q-0': '5 pages on Next.js, budget Rs. 45,000, launch 2027-02-20, client provides copy.',
      },
      'Arjun',
    );
    expect(reply.startsWith(`Client: Confirmed scope #${payload.id}`)).toBe(true);
    expect(reply).toContain('by Arjun');

    const updated = analyzeRequest(`${initial.rawInput}\n\n${reply}`);
    expect(updated.turns.length).toBeGreaterThanOrEqual(2);
    expect(updated.risk.score).toBeLessThan(initial.risk.score);
  });
});
