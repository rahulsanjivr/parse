import { useEffect, useRef } from 'react';
import { CloseIcon } from './Icons';

interface GuideDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function GuideDrawer({ open, onClose }: GuideDrawerProps) {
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
          How PARSE Works
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close guide">
          <CloseIcon />
        </button>
      </div>

      <table className="pii-table">
        <tbody>
          <tr>
            <td><strong>Confirmed</strong></td>
            <td>Explicit fact linked to an exact UTF-16 substring in the client message.</td>
          </tr>
          <tr>
            <td><strong>Unclear</strong></td>
            <td>Vague phrasing, Hinglish cue, date clash, conflict, or deferred decision.</td>
          </tr>
          <tr>
            <td><strong>Missing</strong></td>
            <td>Standard checklist decision absent from the message. Locked as To be confirmed.</td>
          </tr>
          <tr>
            <td><strong>2-way sync</strong></td>
            <td>Click an underlined phrase on the left or a card on the right to cross-highlight.</td>
          </tr>
          <tr>
            <td><strong>Keyboard</strong></td>
            <td>Press Ctrl/Cmd + Enter inside the input box to review. Escape closes dialogs.</td>
          </tr>
          <tr>
            <td><strong>Privacy</strong></td>
            <td>Local drafts auto-save in browser storage only. Optional cloud checks redact PII first.</td>
          </tr>
          <tr>
            <td><strong>Boundary</strong></td>
            <td>Drafting and clarification aid only. Generated briefs are not legal advice or contracts.</td>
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
