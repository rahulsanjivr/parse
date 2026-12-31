import { useState } from 'react';
import { ExtractedItem, RequirementStatus } from '../types/brief';
import { CheckIcon, MissingIcon, QuestionIcon } from './Icons';

interface ReviewCardsPaneProps {
  items: ExtractedItem[];
  activeItemId: string | null;
  onSelectItem: (item: ExtractedItem) => void;
  onOverrideStatus: (itemId: string, status: RequirementStatus) => void;
}

type StatusFilter = 'all' | RequirementStatus;

function StatusLabel({ status }: { status: RequirementStatus }) {
  if (status === 'confirmed') {
    return (
      <span className="status-pill status-confirmed">
        <CheckIcon />
        <span>Confirmed</span>
      </span>
    );
  }
  if (status === 'unclear') {
    return (
      <span className="status-pill status-unclear">
        <QuestionIcon />
        <span>Unclear</span>
      </span>
    );
  }
  return (
    <span className="status-pill status-missing">
      <MissingIcon />
      <span>Missing</span>
    </span>
  );
}

export function ReviewCardsPane({
  items,
  activeItemId,
  onSelectItem,
  onOverrideStatus,
}: ReviewCardsPaneProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');

  const counts = {
    all: items.length,
    confirmed: items.filter((i) => i.status === 'confirmed').length,
    unclear: items.filter((i) => i.status === 'unclear').length,
    missing: items.filter((i) => i.status === 'missing').length,
  };

  const visible = filter === 'all' ? items : items.filter((i) => i.status === filter);

  return (
    <section className="section-block" aria-labelledby="review-cards-heading">
      <div className="section-head">
        <h2 className="section-title" id="review-cards-heading">
          Extracted Review
        </h2>
        <div className="filter-tabs" role="group" aria-label="Filter review cards by status">
          {(['all', 'confirmed', 'unclear', 'missing'] as StatusFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              className="filter-tab"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {key === 'all'
                ? 'All'
                : key === 'confirmed'
                  ? 'Confirmed'
                  : key === 'unclear'
                    ? 'Unclear'
                    : 'Missing'}{' '}
              <span>{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="cards-list">
        {visible.length === 0 ? (
          <div className="review-card">
            <span className="card-reason">No items match this filter.</span>
          </div>
        ) : (
          visible.map((item) => {
            const isActive = item.id === activeItemId;
            return (
              <article
                key={item.id}
                id={`card-${item.id}`}
                className={`review-card review-card-${item.status} ${isActive ? 'review-card-active' : ''}`}
                data-status={item.status}
              >
                <div className="card-top">
                  <StatusLabel status={item.status} />
                  <span className="card-meta">
                    {item.category}
                    {item.messageIndex ? ` · Msg ${item.messageIndex}` : ''}
                    {item.startOffset !== null && item.endOffset !== null
                      ? ` · [${item.startOffset}..${item.endOffset}]`
                      : ' · Not stated'}
                    {item.source === 'cloud_ai' ? ' · Cloud' : ''}
                    {item.manualOverride ? ' · Edited' : ''}
                  </span>
                </div>

                <button
                  type="button"
                  className="card-main-btn"
                  onClick={() => onSelectItem(item)}
                  aria-describedby={`reason-${item.id}`}
                >
                  <span className="card-label">
                    {item.label}
                    {item.status === 'confirmed' && !item.label.includes(item.normalizedValue)
                      ? `: ${item.normalizedValue}`
                      : ''}
                  </span>
                  {item.verbatimQuote && (
                    <span className="card-quote">“{item.verbatimQuote}”</span>
                  )}
                  <span className="card-reason" id={`reason-${item.id}`}>
                    {item.reason}
                    {item.supersededValue ? ` (Updated from ${item.supersededValue}.)` : ''}
                  </span>
                </button>

                <div className="card-override-row">
                  <span>Manual status</span>
                  <div className="override-group" role="group" aria-label={`Override status for ${item.label}`}>
                    {(['confirmed', 'unclear', 'missing'] as RequirementStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className="override-btn"
                        aria-pressed={item.status === st}
                        onClick={() => onOverrideStatus(item.id, st)}
                      >
                        {st === 'confirmed' ? 'Confirmed' : st === 'unclear' ? 'Unclear' : 'Missing'}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
