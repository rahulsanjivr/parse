import { useEffect, useRef, useState } from 'react';
import { fieldLabelForKey, GLOSSARY_FIELD_OPTIONS } from '../engine/customGlossary';
import { CustomTermEntry, CustomTermKind, ExtractedItem, RequirementStatus } from '../types/brief';
import {
  AuditIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
  GridIcon,
  ListIcon,
  MissingIcon,
  PlusIcon,
  QuestionIcon,
} from './Icons';

interface AuditListProps {
  items: ExtractedItem[];
  activeItemId: string | null;
  customTerms: CustomTermEntry[];
  onSelectItem: (item: ExtractedItem) => void;
  onOverrideStatus: (itemId: string, status: RequirementStatus) => void;
  onEditItem: (itemId: string, value: string) => void;
  onAddCustomTerms: (raw: string, kind: CustomTermKind, fieldKey?: string) => void;
  onRemoveCustomTerm: (id: string) => void;
}

type StatusFilter = 'all' | RequirementStatus;

const SHORT_LABELS: Record<string, string> = {
  'Page count': 'Pages',
  'Platform / CMS': 'Platform',
  'Domain and hosting': 'Hosting',
  'Copywriting': 'Copy',
  'Images and brand assets': 'Assets',
  'Revision rounds': 'Revisions',
  'Launch deadline': 'Deadline',
  'Payments / checkout': 'Payments',
  'User login and integrations': 'Login',
  'SEO setup': 'SEO',
  'Post-launch maintenance': 'Maintenance',
};

function shortTitle(item: ExtractedItem): string {
  const mapped = SHORT_LABELS[item.label];
  if (mapped) return mapped;
  if (item.label.startsWith('Unclear wording: ')) {
    return item.label.replace(/^Unclear wording:\s*/, '');
  }
  if (item.label.startsWith('Unclear · ')) {
    return item.label.replace(/^Unclear ·\s*/, '');
  }
  return item.label;
}

function chipMetaLabel(entry: CustomTermEntry): string {
  if (entry.kind === 'confirmed') return fieldLabelForKey(entry.fieldKey);
  if (entry.kind === 'deadline') return 'Deadline';
  if (entry.kind === 'exclude') return 'Exclude';
  return 'Unclear';
}

function StatusLabel({ status }: { status: RequirementStatus }) {
  if (status === 'confirmed') {
    return (
      <span className="status-label status-confirmed">
        <CheckIcon />
        <span>Confirmed</span>
      </span>
    );
  }
  if (status === 'unclear') {
    return (
      <span className="status-label status-unclear">
        <QuestionIcon />
        <span>Unclear</span>
      </span>
    );
  }
  return (
    <span className="status-label status-missing">
      <MissingIcon />
      <span>Missing</span>
    </span>
  );
}

const STATUS_ACTIONS: Array<{ key: RequirementStatus; label: string; Icon: () => JSX.Element }> = [
  { key: 'confirmed', label: 'Confirmed', Icon: CheckIcon },
  { key: 'unclear', label: 'Unclear', Icon: QuestionIcon },
  { key: 'missing', label: 'Missing', Icon: MissingIcon },
];

export function AuditList({
  items,
  activeItemId,
  customTerms,
  onSelectItem,
  onOverrideStatus,
  onEditItem,
  onAddCustomTerms,
  onRemoveCustomTerm,
}: AuditListProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [viewStyle, setViewStyle] = useState<'list' | 'grid'>('grid');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [termDraft, setTermDraft] = useState('');
  const [termKind, setTermKind] = useState<CustomTermKind>('unclear');
  const [termField, setTermField] = useState('maintenance');
  const glossaryInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (glossaryOpen) {
      glossaryInputRef.current?.focus();
    }
  }, [glossaryOpen]);

  const counts = {
    all: items.length,
    confirmed: items.filter((i) => i.status === 'confirmed').length,
    unclear: items.filter((i) => i.status === 'unclear').length,
    missing: items.filter((i) => i.status === 'missing').length,
  };

  const visible = filter === 'all' ? items : items.filter((i) => i.status === filter);

  const openGlossary = () => {
    const sel = window.getSelection()?.toString().trim() ?? '';
    if (sel && sel.length >= 2 && sel.length <= 48 && !sel.includes('\n')) {
      setTermDraft(sel);
    }
    setGlossaryOpen((v) => (sel ? true : !v));
  };

  const handleGlossarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termDraft.trim()) return;
    onAddCustomTerms(termDraft, termKind, termKind === 'confirmed' ? termField : undefined);
    setTermDraft('');
    setGlossaryOpen(false);
  };

  return (
    <section className="section-block" aria-labelledby="review-cards-heading">
      <div className="section-head">
        <h2 className="section-title" id="review-cards-heading">
          <AuditIcon />
          Audit
        </h2>
        <div className="audit-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter audit items by status">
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

          <button
            type="button"
            className="sample-btn term-toggle-btn"
            aria-expanded={glossaryOpen}
            onClick={openGlossary}
          >
            <PlusIcon />
            Term
          </button>

          <div className="view-switch" role="group" aria-label="Audit layout">
            <button
              type="button"
              className="view-btn"
              aria-label="Box view"
              title="Box view"
              aria-pressed={viewStyle === 'grid'}
              onClick={() => setViewStyle('grid')}
            >
              <GridIcon />
            </button>
            <button
              type="button"
              className="view-btn"
              aria-label="List view"
              title="List view"
              aria-pressed={viewStyle === 'list'}
              onClick={() => setViewStyle('list')}
            >
              <ListIcon />
            </button>
          </div>
        </div>
      </div>

      {(glossaryOpen || customTerms.length > 0) && (
        <div className="audit-glossary-wrap">
          {glossaryOpen && (
            <form
              className="glossary-bar"
              onSubmit={handleGlossarySubmit}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setGlossaryOpen(false);
                }
              }}
            >
              <textarea
                ref={glossaryInputRef}
                rows={1}
                className="glossary-input glossary-textarea"
                aria-label="Custom dictionary term"
                placeholder="Term or paste term = meaning…"
                value={termDraft}
                onChange={(e) => setTermDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!termDraft.trim()) return;
                    onAddCustomTerms(
                      termDraft,
                      termKind,
                      termKind === 'confirmed' ? termField : undefined,
                    );
                    setTermDraft('');
                    setGlossaryOpen(false);
                  }
                }}
                autoComplete="off"
              />
              <select
                className="glossary-select"
                aria-label="Term meaning"
                value={termKind}
                onChange={(e) => setTermKind(e.target.value as CustomTermKind)}
              >
                <option value="unclear">Unclear</option>
                <option value="deadline">Deadline</option>
                <option value="confirmed">Confirmed</option>
                <option value="exclude">Exclude</option>
              </select>
              {termKind === 'confirmed' && (
                <select
                  className="glossary-select"
                  aria-label="Target field"
                  value={termField}
                  onChange={(e) => setTermField(e.target.value)}
                >
                  {GLOSSARY_FIELD_OPTIONS.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              )}
              <button type="submit" className="btn btn-sm btn-primary">
                Add
              </button>
            </form>
          )}

          {customTerms.length > 0 && (
            <div className="glossary-chips" aria-label="Custom dictionary terms">
              {customTerms.map((entry) => (
                <span key={entry.id} className="glossary-chip">
                  <span>
                    {entry.term} · {chipMetaLabel(entry)}
                  </span>
                  <button
                    type="button"
                    className="glossary-chip-rm"
                    aria-label={`Remove custom term ${entry.term}`}
                    onClick={() => onRemoveCustomTerm(entry.id)}
                  >
                    <CloseIcon />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={viewStyle === 'grid' ? 'cards-grid' : 'cards-list'} data-testid="audit-cards">
        {visible.length === 0 ? (
          <div className="review-card">
            <span className="card-meta">No matches</span>
          </div>
        ) : (
          visible.map((item) => {
            const isActive = item.id === activeItemId;
            const isEditing = editingItemId === item.id;
            const title = shortTitle(item);
            const isEdited = Boolean(item.editedByUser || item.manualOverride);
            const isCloudChanged = Boolean(item.cloudUpdated || item.source === 'cloud_ai');
            const showValue =
              (item.status === 'confirmed' || item.editedByUser) &&
              item.normalizedValue &&
              !title.toLowerCase().includes(item.normalizedValue.toLowerCase());
            return (
              <article
                key={item.id}
                id={`card-${item.id}`}
                className={`review-card ${isActive ? 'review-card-active' : ''} ${isCloudChanged ? 'review-card-cloud' : ''}`}
                data-status={item.status}
                data-cloud-updated={isCloudChanged ? 'true' : undefined}
              >
                <div className="card-top">
                  <div className="card-top-left">
                    <StatusLabel status={item.status} />
                    {isEdited && <span className="edited-badge">Edited</span>}
                    {isCloudChanged && <span className="cloud-badge">Cloud</span>}
                    <span className="card-meta">
                      {item.category}
                      {item.messageIndex ? ` · M${item.messageIndex}` : ''}
                      {item.startOffset !== null && item.endOffset !== null
                        ? ` · [${item.startOffset}..${item.endOffset}]`
                        : ''}
                      {item.customTerm ? ' · Custom' : ''}
                    </span>
                  </div>

                  <div
                    className="override-group"
                    role="group"
                    aria-label={`Override status for ${item.label}`}
                  >
                    {STATUS_ACTIONS.map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        className="override-icon-btn"
                        aria-label={label}
                        title={label}
                        aria-pressed={item.status === key}
                        onClick={() => onOverrideStatus(item.id, key)}
                      >
                        <Icon />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="override-icon-btn"
                      aria-label={`Edit ${title}`}
                      title="Edit"
                      aria-pressed={isEditing}
                      onClick={() => {
                        if (isEditing) {
                          setEditingItemId(null);
                        } else {
                          setEditingItemId(item.id);
                          setEditDraft(item.status === 'missing' ? '' : item.normalizedValue);
                        }
                      }}
                    >
                      <EditIcon />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <form
                    className="card-edit-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = editDraft.trim();
                      if (!trimmed) return;
                      onEditItem(item.id, trimmed);
                      setEditingItemId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingItemId(null);
                      }
                    }}
                  >
                    <input
                      type="text"
                      className="card-edit-input"
                      aria-label={`Edit value for ${title}`}
                      placeholder={`Value for ${title.toLowerCase()}…`}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      autoFocus
                    />
                    <div className="card-edit-actions">
                      <button type="submit" className="btn btn-sm btn-primary">
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-quiet"
                        onClick={() => setEditingItemId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="card-main-btn"
                    onClick={() => onSelectItem(item)}
                  >
                    <span className="card-label">
                      {title}
                      {showValue ? ` · ${item.normalizedValue}` : ''}
                      {item.supersededValue ? (
                        <span className="card-delta"> ← {item.supersededValue}</span>
                      ) : null}
                    </span>
                    {item.verbatimQuote && (
                      <span className="card-quote">“{item.verbatimQuote}”</span>
                    )}
                  </button>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
