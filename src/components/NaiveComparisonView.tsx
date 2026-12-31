import { ReviewResult } from '../types/brief';

interface NaiveComparisonViewProps {
  review: ReviewResult;
}

export function NaiveComparisonView({ review }: NaiveComparisonViewProps) {
  const { naiveBaseline, items, auditLog } = review;
  const confirmed = items.filter((i) => i.status === 'confirmed');
  const unclear = items.filter((i) => i.status === 'unclear');
  const missing = items.filter((i) => i.status === 'missing');

  return (
    <main id="main-content" className="compare-grid" aria-label="Typical AI vs PARSE Strict Mode comparison">
      <section className="compare-col" aria-labelledby="naive-heading">
        <div className="section-head">
          <h1 className="section-title" id="naive-heading">
            Typical AI Output
          </h1>
          <span className="status-pill status-missing">
            {naiveBaseline.inventionCount} silent invention
            {naiveBaseline.inventionCount === 1 ? '' : 's'}
          </span>
        </div>

        <p className="card-reason">{naiveBaseline.summary}</p>

        <ul className="compare-list">
          {naiveBaseline.claims.map((claim) => (
            <li
              key={claim.id}
              className={`compare-item ${claim.invented ? 'compare-item-invented' : ''}`}
            >
              <div className="compare-field">
                {claim.field}: {claim.value}
              </div>
              <div className="compare-note">{claim.reason}</div>
            </li>
          ))}
        </ul>

        <span className="card-meta">
          Source:{' '}
          {naiveBaseline.source === 'cloud_llm'
            ? 'Zero-shot cloud prompt response'
            : 'Deterministic baseline simulating standard unverified LLM defaults'}
        </span>
      </section>

      <section className="compare-col" aria-labelledby="strict-heading">
        <div className="section-head">
          <h2 className="section-title" id="strict-heading">
            PARSE Strict Mode
          </h2>
          <span className="status-pill status-confirmed">
            0 unverified claims
          </span>
        </div>

        <ul className="compare-list">
          {confirmed.map((item) => (
            <li key={item.id} className="compare-item compare-item-verified">
              <div className="compare-field">
                {item.label}: {item.normalizedValue}
              </div>
              {item.verbatimQuote && (
                <div className="compare-note">
                  Quote [{item.startOffset}..{item.endOffset}]: “{item.verbatimQuote}”
                </div>
              )}
            </li>
          ))}

          {unclear.slice(0, 5).map((item) => (
            <li key={item.id} className="compare-item compare-item-tbc">
              <div className="compare-field">Unclear: {item.label}</div>
              {item.verbatimQuote && (
                <div className="compare-note">Quote: “{item.verbatimQuote}”</div>
              )}
            </li>
          ))}

          {missing.slice(0, 5).map((item) => (
            <li key={item.id} className="compare-item compare-item-tbc">
              <div className="compare-field">{item.label}: To be confirmed</div>
              <div className="compare-note">Not stated in client message</div>
            </li>
          ))}
        </ul>

        <div className="audit-log-box">
          <strong>Verification Gate Audit Log</strong>
          {auditLog.rejectedClaims.length === 0 ? (
            <p className="card-reason">
              {auditLog.verifiedQuotes} quote{auditLog.verifiedQuotes === 1 ? '' : 's'} matched exact
              UTF-16 offsets. No paraphrased or invented claims passed into the brief.
            </p>
          ) : (
            <ul className="compare-list">
              {auditLog.rejectedClaims.map((rej) => (
                <li key={rej.id} className="compare-item compare-item-invented">
                  <div className="compare-field">Rejected: {rej.attemptedSummary}</div>
                  <div className="compare-note">{rej.detail}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
