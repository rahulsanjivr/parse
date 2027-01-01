import { useMemo, useState } from 'react';
import { DOMAIN_MAP } from '../data/checklists';
import { formatClientConfirmationReply, SharePayloadV1 } from '../engine/shareLink';
import { CheckIcon, CopyIcon, MoonIcon, PrintIcon, QuestionIcon, SunIcon } from './Icons';

interface ClientConfirmViewProps {
  payload: SharePayloadV1;
  dark: boolean;
  onToggleTheme: () => void;
  onCopyReply: (text: string) => void;
  onOpenWorkspace: () => void;
}

export function ClientConfirmView({
  payload,
  dark,
  onToggleTheme,
  onCopyReply,
  onOpenWorkspace,
}: ClientConfirmViewProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [clientName, setClientName] = useState('');

  const domainLabel = DOMAIN_MAP[payload.d]?.label ?? payload.d;
  const replyPreview = useMemo(
    () => formatClientConfirmationReply(payload, answers, clientName),
    [payload, answers, clientName],
  );

  const hasQuestions = payload.q.length > 0;
  const hasOpenFields = payload.o.length > 0;

  return (
    <div className="confirm-shell">
      <header className="top-bar confirm-topbar">
        <div className="brand-group">
          <span className="brand-mark" translate="no">
            PARSE<span className="brand-period">.</span>
          </span>
          <span className="card-meta">Client Confirmation</span>
        </div>

        <div className="top-controls">
          <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
            <PrintIcon />
            Print
          </button>
          <button type="button" className="btn" onClick={onOpenWorkspace}>
            Workspace
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      <main className="confirm-main">
        <div className="confirm-card">
          <div className="confirm-meta-row">
            <div>
              <h1 className="confirm-title">{domainLabel} Scope</h1>
              <div className="confirm-meta tabular">
                Scope #{payload.id}
                {payload.t ? ` · ${payload.t}` : ''}
                {` · ${payload.s}/100 (${payload.b})`}
              </div>
            </div>
            <span className="confirm-badge">Redacted snapshot</span>
          </div>

          <section className="confirm-section" aria-labelledby="confirm-agreed-heading">
            <h2 className="section-title" id="confirm-agreed-heading">
              <CheckIcon />
              Confirmed Scope ({payload.c.length})
            </h2>
            {payload.c.length === 0 ? (
              <p className="card-meta">No requirements confirmed yet.</p>
            ) : (
              <table className="brief-table">
                <thead>
                  <tr className="sr-only">
                    <th>Field</th>
                    <th>Confirmed Value</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.c.map(([label, val, quote], idx) => (
                    <tr key={`${label}-${idx}`} className="brief-row">
                      <th scope="row" className="brief-cell-label">
                        {label}
                      </th>
                      <td className="brief-cell-value">
                        <div className="confirm-val">{val}</div>
                        {quote && <div className="confirm-quote">“{quote}”</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {payload.x.length > 0 && (
            <section className="confirm-section" aria-labelledby="confirm-excluded-heading">
              <h2 className="section-title" id="confirm-excluded-heading">
                Out of Scope ({payload.x.length})
              </h2>
              <div className="confirm-exclusions">
                {payload.x.map(([label, quote], idx) => (
                  <div key={`${label}-${idx}`} className="confirm-exclusion-row">
                    <strong>{label}</strong>
                    {quote && <span className="confirm-quote">“{quote}”</span>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {(hasQuestions || hasOpenFields) && (
            <section className="confirm-section" aria-labelledby="confirm-open-heading">
              <h2 className="section-title" id="confirm-open-heading">
                <QuestionIcon />
                Open Decisions ({hasQuestions ? payload.q.length : payload.o.length})
              </h2>

              <div className="confirm-questions">
                {hasQuestions
                  ? payload.q.map((question, idx) => (
                      <div key={`q-${idx}`} className="confirm-q-row">
                        <label htmlFor={`confirm-q-${idx}`} className="confirm-q-label">
                          <span className="question-num tabular">{idx + 1}.</span> {question}
                        </label>
                        <input
                          id={`confirm-q-${idx}`}
                          type="text"
                          className="brief-input confirm-input"
                          placeholder="Your answer…"
                          value={answers[`q-${idx}`] ?? ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [`q-${idx}`]: e.target.value }))
                          }
                        />
                      </div>
                    ))
                  : payload.o.map(([key, label], idx) => (
                      <div key={key} className="confirm-q-row">
                        <label htmlFor={`confirm-o-${idx}`} className="confirm-q-label">
                          {label}
                        </label>
                        <input
                          id={`confirm-o-${idx}`}
                          type="text"
                          className="brief-input confirm-input"
                          placeholder={`Confirm ${label.toLowerCase()}…`}
                          value={answers[`o-${idx}`] ?? ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [`o-${idx}`]: e.target.value }))
                          }
                        />
                      </div>
                    ))}
              </div>
            </section>
          )}

          <section className="confirm-section confirm-reply-box" aria-label="Generate confirmation reply">
            <label htmlFor="confirm-client-name" className="card-meta">
              Your name (optional)
            </label>
            <input
              id="confirm-client-name"
              type="text"
              className="brief-input confirm-input"
              placeholder="e.g. Priya Nair"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-primary"
                data-testid="confirm-copy-reply"
                onClick={() => onCopyReply(replyPreview)}
              >
                <CopyIcon />
                Copy Reply
              </button>
              <button type="button" className="btn" onClick={() => window.print()}>
                <PrintIcon />
                Print
              </button>
              <button type="button" className="btn btn-quiet" onClick={onOpenWorkspace}>
                Open Workspace
              </button>
            </div>
            <pre className="redacted-preview confirm-preview">{replyPreview}</pre>
          </section>
        </div>
      </main>

      <footer className="disclaimer-foot">
        <span>
          Shared client snapshot decoded locally from the URL fragment. Drafting aid only, not a
          binding contract.
        </span>
        <span className="card-meta tabular">Scope #{payload.id}</span>
      </footer>
    </div>
  );
}
