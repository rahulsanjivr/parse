import { ClientQuestion } from '../types/brief';
import { BriefIcon, CopyIcon, JsonIcon, LinkIcon, QueriesIcon } from './Icons';

interface QueriesPaneProps {
  questions: ClientQuestion[];
  deferredExclusionsCount: number;
  onUpdateQuestion: (id: string, text: string) => void;
  onCopyQuestionsWhatsApp: () => void;
  onCopyQuestionsMarkdown: () => void;
  onCopyFullBriefWhatsApp: () => void;
  onCopyFullBriefMarkdown: () => void;
  onCopyFullBriefJson: () => void;
  onShareLink?: () => void;
}

export function QueriesPane({
  questions,
  deferredExclusionsCount,
  onUpdateQuestion,
  onCopyQuestionsWhatsApp,
  onCopyQuestionsMarkdown,
  onCopyFullBriefWhatsApp,
  onCopyFullBriefMarkdown,
  onCopyFullBriefJson,
  onShareLink,
}: QueriesPaneProps) {
  return (
    <section className="section-block" aria-labelledby="questions-heading">
      <div className="section-head">
        <h2 className="section-title" id="questions-heading">
          <QueriesIcon />
          Queries
        </h2>
        <span className="card-meta tabular">{questions.length}/7</span>
      </div>

      <div className="questions-panel">
        <div className="question-list">
          {questions.length === 0 ? (
            <div className="question-row">
              <span className="question-num">—</span>
              <span className="card-meta">None open</span>
            </div>
          ) : (
            questions.map((q, idx) => (
              <div key={q.id} className="question-row">
                <span className="question-num">{idx + 1}.</span>
                <div>
                  <label htmlFor={`q-${q.id}`} className="sr-only">
                    Client question {idx + 1}
                  </label>
                  <textarea
                    id={`q-${q.id}`}
                    className="question-textarea"
                    value={q.text}
                    onChange={(e) => onUpdateQuestion(q.id, e.target.value)}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {deferredExclusionsCount > 0 && (
          <span className="card-meta tabular">+{deferredExclusionsCount} deferred</span>
        )}

        <div className="export-bar">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onCopyQuestionsWhatsApp}
            data-testid="copy-whatsapp"
          >
            <CopyIcon />
            WhatsApp
          </button>
          <button
            type="button"
            className="btn"
            onClick={onCopyQuestionsMarkdown}
            data-testid="copy-markdown"
          >
            <CopyIcon />
            Markdown
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onCopyFullBriefWhatsApp}>
            <BriefIcon />
            Brief WA
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onCopyFullBriefMarkdown}>
            <BriefIcon />
            Brief MD
          </button>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            onClick={onCopyFullBriefJson}
            data-testid="copy-json"
          >
            <JsonIcon />
            JSON
          </button>
          {onShareLink && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onShareLink}
              data-testid="share-link-queries"
            >
              <LinkIcon />
              Share
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
