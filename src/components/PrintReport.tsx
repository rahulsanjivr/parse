import { useMemo } from 'react';
import { DOMAIN_MAP } from '../data/checklists';
import { scopeFingerprint, sha256Hex } from '../engine/hash';
import { ReviewResult } from '../types/brief';

interface PrintReportProps {
  review: ReviewResult;
}

export function PrintReport({ review }: PrintReportProps) {
  const fullHash = useMemo(() => sha256Hex(review.normalizedInput), [review.normalizedInput]);
  const shortId = useMemo(() => scopeFingerprint(review.normalizedInput), [review.normalizedInput]);
  const domainLabel = DOMAIN_MAP[review.domain]?.label ?? review.domain;

  const isExclusion = (val: string) => /out of scope\s*\(explicitly excluded\)/i.test(val);

  const confirmedFields = review.briefFields.filter((f) => !f.isTbc && !isExclusion(f.value));
  const excludedItems = review.items.filter(
    (it) => it.status === 'confirmed' && isExclusion(it.normalizedValue),
  );
  const tbcFields = review.briefFields.filter((f) => f.isTbc);

  const quoteLocation = (fieldKey: string, quote?: string | null): string => {
    if (!quote) return '';
    const match = review.items.find(
      (i) => i.fieldKey === fieldKey && i.verbatimQuote === quote && i.startOffset !== null && i.endOffset !== null,
    );
    if (!match) return '';
    const turnPart = match.messageIndex !== null ? `M${match.messageIndex} ` : '';
    return `${turnPart}[${match.startOffset}..${match.endOffset}]`;
  };

  return (
    <article className="print-only" aria-hidden="true">
      <header className="print-header">
        <div>
          <div className="print-brand">PARSE. — Scope Verification Record</div>
          <div className="print-sub">
            {domainLabel} · {review.analyzedAt.slice(0, 10)} · Scope #{shortId}
          </div>
        </div>
        <div className="print-score-box">
          <div className="print-score-num">{review.risk.score}/100</div>
          <div className="print-score-band">{review.risk.bandLabel}</div>
        </div>
      </header>

      <section className="print-section">
        <h2>1. Confirmed Requirements ({confirmedFields.length})</h2>
        {confirmedFields.length === 0 ? (
          <p className="print-empty">No requirements confirmed yet.</p>
        ) : (
          <table className="print-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>Confirmed Value</th>
                <th>Verbatim Quote</th>
              </tr>
            </thead>
            <tbody>
              {confirmedFields.map((f) => {
                const loc = quoteLocation(f.fieldKey, f.sourceQuote);
                return (
                  <tr key={f.id}>
                    <td>{f.label}</td>
                    <td>{f.value}</td>
                    <td>
                      {f.sourceQuote ? `“${f.sourceQuote}”` : '—'}
                      {loc ? <span className="print-loc"> {loc}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {excludedItems.length > 0 && (
        <section className="print-section print-exclusions">
          <h2>2. Out of Scope (Explicitly Excluded)</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Client Quote</th>
              </tr>
            </thead>
            <tbody>
              {excludedItems.map((it) => (
                <tr key={it.id}>
                  <td>{it.label}</td>
                  <td>
                    {it.verbatimQuote ? `“${it.verbatimQuote}”` : '—'}
                    {it.startOffset !== null && it.endOffset !== null ? (
                      <span className="print-loc">
                        {' '}
                        {it.messageIndex !== null ? `M${it.messageIndex} ` : ''}[{it.startOffset}..
                        {it.endOffset}]
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="print-section">
        <h2>{excludedItems.length > 0 ? '3' : '2'}. Unresolved — To Be Confirmed ({tbcFields.length})</h2>
        {tbcFields.length === 0 ? (
          <p className="print-empty">All checklist fields confirmed.</p>
        ) : (
          <table className="print-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {tbcFields.map((f) => (
                <tr key={f.id}>
                  <td>{f.label}</td>
                  <td>To be confirmed</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="print-section">
        <h2>{excludedItems.length > 0 ? '4' : '3'}. Deliverables Checklist ({review.deliverables.length})</h2>
        {review.deliverables.length === 0 ? (
          <p className="print-empty">To be confirmed.</p>
        ) : (
          <ul className="print-list">
            {review.deliverables.map((d) => (
              <li key={d.id}>
                [{d.checked ? 'x' : ' '}] {d.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      {review.questions.length > 0 && (
        <section className="print-section">
          <h2>{excludedItems.length > 0 ? '5' : '4'}. Open Questions for Client ({review.questions.length})</h2>
          <ol className="print-list">
            {review.questions.map((q) => (
              <li key={q.id}>{q.text}</li>
            ))}
          </ol>
        </section>
      )}

      <footer className="print-footer">
        <div>
          SHA-256 Source Hash: <code>sha256:{fullHash}</code>
        </div>
        <div>
          Drafting and clarification aid only. Briefs and readiness scores are not legal advice or
          binding contracts. Generated locally by PARSE (parse.rahulsanjivr.me).
        </div>
      </footer>
    </article>
  );
}
