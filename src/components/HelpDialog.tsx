import { useEffect, useRef } from 'react';
import { CloseIcon } from './Icons';

interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HelpDialog({ open, onClose }: HelpDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal-dialog"
      aria-labelledby="guide-title"
      onCancel={onClose}
    >
      <div className="modal-header">
        <h2 className="modal-title" id="guide-title">
          Help
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close help">
          <CloseIcon />
        </button>
      </div>

      <table className="pii-table">
        <tbody>
          <tr>
            <td><strong>Confirmed</strong></td>
            <td>Exact UTF-16 substring quote from the source text.</td>
          </tr>
          <tr>
            <td><strong>Unclear</strong></td>
            <td>Vague wording, Hinglish cue, date clash, conflict, or deferred decision.</td>
          </tr>
          <tr>
            <td><strong>Missing</strong></td>
            <td>Unstated checklist field, locked as To be confirmed.</td>
          </tr>
          <tr>
            <td><strong>Sync</strong></td>
            <td>Click an underlined span or audit item to highlight both panes.</td>
          </tr>
          <tr>
            <td><strong>Keys</strong></td>
            <td>Ctrl/Cmd + Enter runs review. Escape closes dialogs.</td>
          </tr>
          <tr>
            <td><strong>Privacy</strong></td>
            <td>Drafts stay in browser storage. Edge verification redacts PII first.</td>
          </tr>
          <tr>
            <td><strong>Boundary</strong></td>
            <td>Drafting and clarification aid only, not legal advice or contracts.</td>
          </tr>
        </tbody>
      </table>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
