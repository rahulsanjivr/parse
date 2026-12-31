import { ClientQuestion } from '../types/brief';
import { CopyIcon } from './Icons';

interface ClientQuestionsPanelProps {
  questions: ClientQuestion[];
  deferredExclusionsCount: number;
  onUpdateQuestion: (id: string, text: string) => void;
  onCopyQuestionsWhatsApp: () => void;
  onCopyQuestionsMarkdown: () => void;
  onCopyFullBriefMarkdown: () => void;
  onCopyFullBriefWhatsApp: () => void;
}

export function ClientQuestionsPanel({
  questions,
  deferredExclusionsCount,
  onUpdateQuestion,
  onCopyQuestionsWhatsApp,
  onCopyQuestionsMarkdown,
  onCopyFullBriefMarkdown,
  onCopyFullBriefWhatsApp,
}: ClientQuestionsPanelProps) {
  return (
    <section className="section-block" aria-labelledby="questions-heading">
      <div className="section-head">
        <h2 className="section-title" id="questions-heading">
          Client Questions ({questions.length})
        </h2>
        <span className="card-meta">Prioritized blockers first</span>
      </div>

      <div className="questions-panel">
        {questions.length === 0 ? (
          <p className="card-reason">No open blocker questions detected for this request.</p>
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
                <span className="question-reason">{q.reason}</span>
              </div>
            </div>
          ))
        )}

        {deferredExclusionsCount > 0 && (
          <span className="card-meta">
            {deferredExclusionsCount} lower-priority item
            {deferredExclusionsCount === 1 ? '' : 's'} omitted to stay under 7 questions. Note them in your exclusions list.
          </span>
        )}

        <div className="export-bar">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onCopyQuestionsWhatsApp}
            data-testid="copy-whatsapp"
          >
            <CopyIcon />
            Copy Questions (WhatsApp)
          </button>
          <button
            type="button"
            className="btn"
            onClick={onCopyQuestionsMarkdown}
            data-testid="copy-markdown"
          >
            <CopyIcon />
            Questions (MD)
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onCopyFullBriefWhatsApp}>
            Brief (WA)
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onCopyFullBriefMarkdown}>
            Brief (MD)
          </button>
        </div>
      </div>
    </section>
  );
}
