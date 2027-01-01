import { useState } from 'react';
import { BriefField } from '../types/brief';
import { BriefIcon, LinkIcon, PrintIcon, QuestionIcon } from './Icons';

interface BriefSheetProps {
  fields: BriefField[];
  onUpdateField: (fieldId: string, value: string, isTbc: boolean) => void;
  onPrint?: () => void;
  onShare?: () => void;
}

export function BriefSheet({ fields, onUpdateField, onPrint, onShare }: BriefSheetProps) {
  const [editingTbcId, setEditingTbcId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [guardedId, setGuardedId] = useState<string | null>(null);

  const triggerGuardPulse = (id: string) => {
    setGuardedId(id);
    window.setTimeout(() => setGuardedId((cur) => (cur === id ? null : cur)), 320);
  };

  return (
    <section className="section-block" aria-labelledby="brief-heading">
      <div className="section-head">
        <h2 className="section-title" id="brief-heading">
          <BriefIcon />
          Brief
        </h2>
        <div className="section-actions">
          {onShare && (
            <button
              type="button"
              className="btn btn-sm btn-quiet"
              data-testid="share-brief"
              onClick={onShare}
            >
              <LinkIcon />
              Share
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              className="btn btn-sm btn-quiet"
              data-testid="print-brief"
              onClick={onPrint}
            >
              <PrintIcon />
              Print
            </button>
          )}
        </div>
      </div>

      <table className="brief-table">
        <thead className="sr-only">
          <tr>
            <th>Field</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => {
            const isEditingTbc = editingTbcId === field.id;
            const isCloudChanged = Boolean(field.cloudUpdated);
            return (
              <tr
                key={field.id}
                className={`brief-row ${isCloudChanged ? 'brief-row-cloud' : ''}`}
                data-cloud-updated={isCloudChanged ? 'true' : undefined}
              >
                <th scope="row" className="brief-cell-label">
                  <span>{field.label}</span>
                  {field.editedByUser && <span className="edited-badge">Edited</span>}
                  {isCloudChanged && <span className="cloud-badge">Cloud</span>}
                </th>
                <td className="brief-cell-value">
                  {field.isTbc && !isEditingTbc ? (
                    <button
                      type="button"
                      className={`tbc-chip ${guardedId === field.id ? 'tbc-chip-guard' : ''}`}
                      onClick={() => {
                        setEditingTbcId(field.id);
                        setDraftVal('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' || e.key === 'Delete') {
                          e.preventDefault();
                          triggerGuardPulse(field.id);
                        }
                      }}
                      aria-label={`${field.label}: To be confirmed. Click to enter a confirmed value.`}
                    >
                      <QuestionIcon />
                      <span>To be confirmed</span>
                    </button>
                  ) : field.isTbc && isEditingTbc ? (
                    <div className="brief-input-row">
                      <label htmlFor={`tbc-in-${field.id}`} className="sr-only">
                        Confirm {field.label}
                      </label>
                      <input
                        id={`tbc-in-${field.id}`}
                        type="text"
                        className="brief-input"
                        value={draftVal}
                        onChange={(e) => setDraftVal(e.target.value)}
                        placeholder={`Confirmed ${field.label.toLowerCase()}…`}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (draftVal.trim()) {
                              onUpdateField(field.id, draftVal.trim(), false);
                              setEditingTbcId(null);
                            } else {
                              triggerGuardPulse(field.id);
                            }
                          } else if (e.key === 'Escape') {
                            setEditingTbcId(null);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          if (draftVal.trim()) {
                            onUpdateField(field.id, draftVal.trim(), false);
                            setEditingTbcId(null);
                          }
                        }}
                      >
                        Set
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-quiet"
                        onClick={() => setEditingTbcId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="brief-input-row">
                      <label htmlFor={`bf-in-${field.id}`} className="sr-only">
                        {field.label}
                      </label>
                      <input
                        id={`bf-in-${field.id}`}
                        type="text"
                        className="brief-input"
                        value={field.value}
                        onChange={(e) => onUpdateField(field.id, e.target.value, false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && field.value === '') {
                            e.preventDefault();
                            onUpdateField(field.id, '', true);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-quiet"
                        onClick={() => onUpdateField(field.id, '', true)}
                        aria-label={`Mark ${field.label} as To be confirmed`}
                      >
                        TBC
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
