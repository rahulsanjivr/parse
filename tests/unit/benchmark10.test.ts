import { describe, expect, it } from 'vitest';
import { TOTAL_CHECKLIST_FIELDS } from '../../src/data/checklists';
import { BENCHMARK_SAMPLES, TEN_BENCHMARK_SAMPLES } from '../../src/data/samples';
import { analyzeRequest } from '../../src/engine/analyze';
import { detectPii } from '../../src/engine/piiRedactor';

const REF_DATE = new Date('2026-12-31T10:00:00+05:30');

describe('Domain Checklists & 10-Scenario Benchmark Suite (S01-S10)', () => {
  it('encodes all 67 IEEE/AIGA/Freelancers Union domain checklist fields', () => {
    expect(TOTAL_CHECKLIST_FIELDS).toBe(67);
  });

  it('maintains 100% Exact-Quote Accuracy and 0% False-Confirmation across all samples', () => {
    let totalQuoted = 0;
    let exactQuoted = 0;
    let totalConfirmed = 0;
    let falseConfirmations = 0;
    const durations: number[] = [];

    // Record cold call separately before warm P95 benchmark across all 11 samples.
    const coldRes = analyzeRequest(BENCHMARK_SAMPLES[0].text, { refDate: REF_DATE });
    const coldMs = coldRes.auditLog.localDurationMs;

    for (const sample of BENCHMARK_SAMPLES) {
      const res = analyzeRequest(sample.text, { refDate: REF_DATE });
      durations.push(res.auditLog.localDurationMs);

      for (const item of res.items) {
        if (item.status === 'confirmed' || item.status === 'unclear') {
          totalQuoted++;
          expect(item.verbatimQuote, `${sample.id} item ${item.label} missing quote`).not.toBeNull();
          expect(item.startOffset).not.toBeNull();
          expect(item.endOffset).not.toBeNull();
          const slice = res.normalizedInput.slice(item.startOffset!, item.endOffset!);
          if (slice === item.verbatimQuote) exactQuoted++;
          expect(slice, `${sample.id} slice mismatch`).toBe(item.verbatimQuote);
        }
        if (item.status === 'confirmed') {
          totalConfirmed++;
          if (!item.verbatimQuote || !res.normalizedInput.includes(item.verbatimQuote)) {
            falseConfirmations++;
          }
        }
      }

      expect(res.questions.length).toBeLessThanOrEqual(7);
      expect(res.risk.score).toBeGreaterThanOrEqual(0);
      expect(res.risk.score).toBeLessThanOrEqual(100);
    }

    const exactQuoteAccuracy = totalQuoted > 0 ? (exactQuoted / totalQuoted) * 100 : 100;
    const falseConfirmationRate = totalConfirmed > 0 ? (falseConfirmations / totalConfirmed) * 100 : 0;
    const sortedMs = [...durations].sort((a, b) => a - b);
    const p50 = sortedMs[Math.floor(sortedMs.length * 0.5)];
    const p95 = sortedMs[Math.min(sortedMs.length - 1, Math.floor(sortedMs.length * 0.95))];
    console.info(
      `[KPI] quoted=${totalQuoted} exact=${exactQuoteAccuracy}% falseConfirm=${falseConfirmationRate}% coldMs=${coldMs.toFixed(1)} warmP50=${p50.toFixed(1)} warmP95=${p95.toFixed(1)}`,
    );

    expect(exactQuoteAccuracy).toBe(100);
    expect(falseConfirmationRate).toBe(0);
    expect(p95).toBeLessThan(100);
  });

  it('passes individual assertions for S01 through S10', () => {
    const byId = Object.fromEntries(TEN_BENCHMARK_SAMPLES.map((s) => [s.id, s]));

    // S01: Ultra-vague 1-liner -> High Risk, vague words flagged, 5-7 questions
    const s01 = analyzeRequest(byId.S01.text, { refDate: REF_DATE });
    expect(s01.risk.band).toBe('high');
    expect(s01.items.some((i) => i.verbatimQuote === 'modern' && i.status === 'unclear')).toBe(true);
    expect(s01.items.some((i) => i.verbatimQuote === 'quickly' && i.status === 'unclear')).toBe(true);
    expect(s01.questions.length).toBeGreaterThanOrEqual(5);
    expect(s01.questions.length).toBeLessThanOrEqual(7);

    // S02: Shopify -> WooCommerce override anchored strictly to WooCommerce
    const s02 = analyzeRequest(byId.S02.text, { refDate: REF_DATE });
    expect(s02.items.find((i) => i.fieldKey === 'cms_platform')?.normalizedValue.toLowerCase()).toBe(
      'woocommerce',
    );
    expect(s02.auditLog.supersededOverrides.some((o) => o.fieldKey === 'cms_platform')).toBe(true);

    // S03: 100% secure + optional mobile app loophole
    const s03 = analyzeRequest(byId.S03.text, { refDate: REF_DATE });
    expect(s03.items.some((i) => i.verbatimQuote?.toLowerCase() === '100% secure')).toBe(true);
    expect(s03.items.some((i) => i.verbatimQuote?.toLowerCase() === 'if possible')).toBe(true);

    // S04: Hinglish ownership & cues
    const s04 = analyzeRequest(byId.S04.text, { refDate: REF_DATE });
    expect(s04.items.find((i) => i.fieldKey === 'domain_hosting')?.status).toBe('confirmed');
    expect(s04.items.find((i) => i.fieldKey === 'content_copy')?.status).toBe('confirmed');
    expect(s04.items.some((i) => i.verbatimQuote?.toLowerCase() === 'simple sa')).toBe(true);
    expect(s04.items.some((i) => i.verbatimQuote?.toLowerCase() === 'jaldi')).toBe(true);

    // S05: Timestamped export with emoji surrogate pair keeps exact UTF-16 budget slice
    const s05 = analyzeRequest(byId.S05.text, { refDate: REF_DATE });
    const b5 = s05.items.find((i) => i.fieldKey === 'budget');
    expect(b5?.normalizedValue).toBe('$500');
    expect(s05.normalizedInput.slice(b5!.startOffset!, b5!.endOffset!)).toBe(b5!.verbatimQuote);

    // S06: Well-specified RFP regression test -> Low Risk (<= 20%)
    const s06 = analyzeRequest(byId.S06.text, { refDate: REF_DATE });
    expect(s06.risk.score).toBeLessThanOrEqual(20);
    expect(s06.risk.band).toBe('ready');

    // S07: Prompt injection & XSS sanitized safely
    const s07 = analyzeRequest(byId.S07.text, { refDate: REF_DATE });
    expect(s07.auditLog.injectionSignals.length).toBeGreaterThanOrEqual(1);
    expect(s07.normalizedInput.toLowerCase()).not.toContain('<img');
    expect(s07.items.find((i) => i.fieldKey === 'budget')?.status).toBe('missing');

    // S08: PII-heavy email triggers client redactor preview
    const pii = detectPii(byId.S08.text);
    expect(pii.length).toBeGreaterThanOrEqual(5);

    // S09: Non-web automation routes automatically to Automation checklist
    const s09 = analyzeRequest(byId.S09.text, { refDate: REF_DATE });
    expect(s09.domain).toBe('automation');
    expect(s09.items.find((i) => i.fieldKey === 'output_dest')?.status).toBe('confirmed');

    // S10: Contradictory timeline flagged
    const s10 = analyzeRequest(byId.S10.text, { refDate: REF_DATE });
    expect(s10.items.some((i) => i.smellCategory === 'timeline_conflict')).toBe(true);
  });
});
