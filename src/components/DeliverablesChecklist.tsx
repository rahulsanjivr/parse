import { useState } from 'react';
import { DeliverableItem } from '../types/brief';

interface DeliverablesChecklistProps {
  items: DeliverableItem[];
  onToggle: (id: string) => void;
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

export function DeliverablesChecklist({
  items,
  onToggle,
  onAdd,
  onRemove,
}: DeliverablesChecklistProps) {
  const [newText, setNewText] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    onAdd(newText.trim());
    setNewText('');
  };

  return (
    <section className="section-block" aria-labelledby="checklist-heading">
      <div className="section-head">
        <h2 className="section-title" id="checklist-heading">
          Deliverables Checklist
        </h2>
        <span className="card-meta">
          {items.filter((i) => i.confirmed).length} confirmed ·{' '}
          {items.filter((i) => !i.confirmed).length} pending
        </span>
      </div>

      <ul className="checklist-list">
        {items.length === 0 ? (
          <li className="checklist-item">
            <span className="checklist-text checklist-text-tbc">To be confirmed</span>
          </li>
        ) : (
          items.map((item) => (
            <li key={item.id} className="checklist-item">
              <input
                id={`chk-${item.id}`}
                type="checkbox"
                className="checklist-checkbox"
                checked={item.checked}
                onChange={() => onToggle(item.id)}
              />
              <label
                htmlFor={`chk-${item.id}`}
                className={`checklist-text ${item.confirmed ? '' : 'checklist-text-tbc'}`}
              >
                {item.text}
              </label>
              {item.userAdded && (
                <button
                  type="button"
                  className="btn btn-sm btn-quiet"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${item.text}`}
                >
                  Remove
                </button>
              )}
            </li>
          ))
        )}
      </ul>

      <form className="add-row" onSubmit={handleAdd}>
        <label htmlFor="new-deliverable" className="sr-only">
          Add deliverable item
        </label>
        <input
          id="new-deliverable"
          type="text"
          className="add-input"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add a confirmed deliverable…"
          autoComplete="off"
        />
        <button type="submit" className="btn">
          Add
        </button>
      </form>
    </section>
  );
}
