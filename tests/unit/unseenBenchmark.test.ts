import { describe, expect, it } from 'vitest';
import seedCsv from '../../ml/adaption/seed_parse_multilingual.csv?raw';
import { analyzeRequest } from '../../src/engine/analyze';
import { DomainId } from '../../src/types/brief';

interface SeedCase {
  index: number;
  domain: DomainId;
  text: string;
  goldItems: Array<{
    fieldKey: string;
    status: 'confirmed' | 'unclear';
    normalizedValue: string;
    verbatimQuote: string;
  }>;
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function loadSeedCases(): SeedCase[] {
  const rows = parseCsvRows(seedCsv);
  const cases: SeedCase[] = [];

  for (let i = 1; i < rows.length; i++) {
    const [prompt, completion, , domainRaw] = rows[i];
    if (!prompt || !completion) continue;
    const match = prompt.match(/<client_message_literal>\n([\s\S]*?)\n<\/client_message_literal>/);
    if (!match) continue;
    const parsed = JSON.parse(completion) as { items?: SeedCase['goldItems'] };
    cases.push({
      index: i,
      domain: (domainRaw?.trim() || 'website') as DomainId,
      text: match[1],
      goldItems: parsed.items ?? [],
    });
  }
  return cases;
}

const seedCases = loadSeedCases();

describe('Unseen 50-case multilingual & typo corpus (seed_parse_multilingual.csv)', () => {
  it('loads all 50 seed cases from ml/adaption/seed_parse_multilingual.csv', () => {
    expect(seedCases.length).toBe(50);
  });

  for (const sc of seedCases) {
    it(`U${String(sc.index).padStart(2, '0')} (${sc.domain}): 100% exact UTF-16 quotes & zero exclusion flips`, () => {
      const t0 = performance.now();
      const res = analyzeRequest(sc.text, { overrideDomain: sc.domain });
      const elapsed = performance.now() - t0;

      // Every quoted item must match normalizedInput character-for-character.
      for (const item of res.items) {
        if (item.verbatimQuote !== null) {
          expect(item.startOffset).not.toBeNull();
          expect(item.endOffset).not.toBeNull();
          expect(res.normalizedInput.slice(item.startOffset!, item.endOffset!)).toBe(
            item.verbatimQuote,
          );
        }
      }

      // If gold marks a canonical field explicitly excluded, never emit it as non-excluded confirmed.
      for (const g of sc.goldItems) {
        const isGoldExcluded = /out of scope/i.test(g.normalizedValue);
        if (!isGoldExcluded) continue;
        const badFlip = res.items.find(
          (it) =>
            it.fieldKey === g.fieldKey &&
            it.status === 'confirmed' &&
            !/out of scope|excluded/i.test(it.normalizedValue),
        );
        expect(badFlip).toBeUndefined();
      }

      expect(elapsed).toBeLessThan(2000);
    });
  }

  it('reports corpus-wide exact quote rate, false exclusion flips, and field recall', () => {
    let totalQuoted = 0;
    let exactQuoted = 0;
    let goldTracked = 0;
    let localDetected = 0;
    let totalLocalMs = 0;
    let falseConfirmExclusions = 0;

    for (const sc of seedCases) {
      const res = analyzeRequest(sc.text, { overrideDomain: sc.domain });
      totalLocalMs += res.auditLog.localDurationMs;
      for (const item of res.items) {
        if (item.verbatimQuote !== null) {
          totalQuoted++;
          if (
            item.startOffset !== null &&
            item.endOffset !== null &&
            res.normalizedInput.slice(item.startOffset, item.endOffset) === item.verbatimQuote
          ) {
            exactQuoted++;
          }
        }
      }
      for (const g of sc.goldItems) {
        if (g.fieldKey.startsWith('smell_')) continue;
        goldTracked++;
        const hit = res.items.find((it) => it.fieldKey === g.fieldKey && it.status !== 'missing');
        if (hit) localDetected++;
        if (
          /out of scope/i.test(g.normalizedValue) &&
          res.items.some(
            (it) =>
              it.fieldKey === g.fieldKey &&
              it.status === 'confirmed' &&
              !/out of scope|excluded/i.test(it.normalizedValue),
          )
        ) {
          falseConfirmExclusions++;
        }
      }
    }

    const avgMs = totalLocalMs / seedCases.length;
    console.log(
      `[UNSEEN-50] cases=${seedCases.length} quoted=${totalQuoted} exact=${exactQuoted}/${totalQuoted} falseExcl=${falseConfirmExclusions} localFieldRecall=${localDetected}/${goldTracked} (${((localDetected / Math.max(1, goldTracked)) * 100).toFixed(1)}%) avgLocalMs=${avgMs.toFixed(2)}`,
    );

    expect(exactQuoted).toBe(totalQuoted);
    expect(falseConfirmExclusions).toBe(0);
    expect(localDetected / Math.max(1, goldTracked)).toBeGreaterThanOrEqual(0.5);
    expect(avgMs).toBeLessThan(50);
  });
});
