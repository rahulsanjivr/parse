import { useState } from 'react';
import { DeliverableItem } from '../types/brief';
import { PlusIcon, TasksIcon, TrashIcon } from './Icons';

interface TasksListProps {
  items: DeliverableItem[];
  onToggle: (id: string) => void;
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

export function TasksList({ items, onToggle, onAdd, onRemove }: TasksListProps) {
  const [newText, setNewText] = useState('');
  const confirmedCount = items.filter((i) => i.confirmed).length;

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
          <TasksIcon />
          Tasks
        </h2>
        <span className="card-meta tabular">
          {confirmedCount}/{items.length}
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
                  className="icon-btn"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${item.text}`}
                  title={`Remove ${item.text}`}
                >
                  <TrashIcon />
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
          placeholder="Add task…"
          autoComplete="off"
        />
        <button type="submit" className="btn">
          <PlusIcon />
          Add
        </button>
      </form>
    </section>
  );
}
