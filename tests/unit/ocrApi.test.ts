import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAdaptionOcr } from '../../api/ocr';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('api/ocr runAdaptionOcr', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects empty, invalid MIME, and oversized data URLs', async () => {
    const empty = await runAdaptionOcr('', 'a.png', { adaptionApiKey: 'pt_test_123' });
    expect(empty.status).toBe(400);

    const badMime = await runAdaptionOcr('data:image/svg+xml;base64,PHN2Zz4=', 'a.svg', {
      adaptionApiKey: 'pt_test_123',
    });
    expect(badMime.status).toBe(400);

    const oversized = await runAdaptionOcr(
      `data:image/png;base64,${'A'.repeat(3_200_100)}`,
      'huge.png',
      { adaptionApiKey: 'pt_test_123' },
    );
    expect(oversized.status).toBe(413);
  });

  it('returns 503 when ADAPTION_API_KEY is not configured', async () => {
    const res = await runAdaptionOcr(TINY_PNG, 'shot.png', { adaptionApiKey: '' });
    expect(res.status).toBe(503);
    expect('error' in res.body).toBe(true);
  });

  it('parses mocked Adaption AI vision response verbatim with store: false', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          output_text: 'Client: Need 5 pages WordPress site, budget Rs. 35,000.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await runAdaptionOcr(TINY_PNG, 'whatsapp.png', {
      adaptionApiKey: 'pt_test_key_abc',
      adaptionModel: 'gemma-4-26b-a4b-it',
    });

    expect(res.status).toBe(200);
    if ('ok' in res.body) {
      expect(res.body.ok).toBe(true);
      expect(res.body.model).toBe('adaption:gemma-4-26b-a4b-it');
      expect(res.body.text).toBe('Client: Need 5 pages WordPress site, budget Rs. 35,000.');
    } else {
      throw new Error('Expected ok response');
    }

    const bodySent = JSON.parse(String(fetchMock.mock.calls[0][1]?.body ?? '{}'));
    expect(bodySent.store).toBe(false);
    expect(bodySent.model).toBe('gemma-4-26b-a4b-it');
  });
});
