import { ReviewResult } from '../types/brief';
import { DiffIcon, ShieldIcon } from './Icons';

interface DiffViewProps {
  review: ReviewResult;
}

export function DiffView({ review }: DiffViewProps) {
  const { baselineDiff, items, auditLog } = review;
  const confirmed = items.filter((i) => i.status === 'confirmed');
  const unclear = items.filter((i) => i.status === 'unclear');
  const missing = items.filter((i) => i.status === 'missing');

  return (
    <main id="main-content" className="compare-grid" aria-label="Baseline vs Verified comparison">
      <section className="compare-col" aria-labelledby="baseline-heading">
        <div className="section-head">
          <h1 className="section-title" id="baseline-heading">
            <DiffIcon />
            Baseline
          </h1>
          <span className="card-meta tabular">{baselineDiff.inventionCount} Invented</span>
        </div>

        <ul className="compare-list">
          {baselineDiff.claims.map((claim) => (
            <li
              key={claim.id}
              className={`compare-item ${claim.invented ? 'compare-item-invented' : 'compare-item-verified'}`}
            >
              <div className="compare-field">
                {claim.field} · {claim.value}
              </div>
              {claim.invented && <span className="card-meta">Invented</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="compare-col" aria-labelledby="verified-heading">
        <div className="section-head">
          <h2 className="section-title" id="verified-heading">
            <ShieldIcon />
            Verified
          </h2>
          <span className="card-meta tabular">0 Invented</span>
        </div>

        <ul className="compare-list">
          {confirmed.map((item) => (
            <li key={item.id} className="compare-item compare-item-verified">
              <div className="compare-field">
                {item.label} · {item.normalizedValue}
              </div>
              {item.verbatimQuote && (
                <div className="compare-note">
                  [{item.startOffset}..{item.endOffset}] “{item.verbatimQuote}”
                </div>
              )}
            </li>
          ))}

          {unclear.slice(0, 5).map((item) => (
            <li key={item.id} className="compare-item compare-item-tbc">
              <div className="compare-field">{item.label}</div>
              {item.verbatimQuote && <div className="compare-note">“{item.verbatimQuote}”</div>}
            </li>
          ))}

          {missing.slice(0, 5).map((item) => (
            <li key={item.id} className="compare-item compare-item-tbc">
              <div className="compare-field">{item.label} · To be confirmed</div>
            </li>
          ))}
        </ul>

        <div className="audit-log-box">
          <strong>Verification Gate Audit Log</strong>
          <div className="card-meta tabular">
            {auditLog.verifiedQuotes} verified · {auditLog.rejectedClaims.length} rejected
          </div>
          {auditLog.rejectedClaims.length > 0 && (
            <ul className="compare-list">
              {auditLog.rejectedClaims.map((rej) => (
                <li key={rej.id} className="compare-item compare-item-invented">
                  <div className="compare-field">Rejected · {rej.attemptedSummary}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
