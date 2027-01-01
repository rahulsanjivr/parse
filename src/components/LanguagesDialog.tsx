import { useEffect, useRef } from 'react';
import { CloseIcon } from './Icons';

export interface SupportedLanguage {
  name: string;
  note: string;
}

export const SUPPORTED_LANGUAGES: {
  regional: SupportedLanguage[];
  global: SupportedLanguage[];
} = {
  regional: [
    { name: 'English', note: 'Core rules + idioms' },
    { name: 'Hinglish', note: 'Hindi in English' },
    { name: 'Tanglish', note: 'Tamil in English' },
    { name: 'Manglish', note: 'Malayalam in English' },
    { name: 'Tenglish', note: 'Telugu in English' },
    { name: 'Kanglish', note: 'Kannada in English' },
    { name: 'Marathi', note: 'Romanized Marathi' },
    { name: 'Gujarati', note: 'Romanized Gujarati' },
    { name: 'Bengali', note: 'Romanized Bengali' },
    { name: 'Punjabi', note: 'Romanized Punjabi' },
  ],
  global: [
    { name: 'Spanish', note: 'Español' },
    { name: 'French', note: 'Français' },
    { name: 'German', note: 'Deutsch' },
    { name: 'Portuguese', note: 'Português' },
    { name: 'Arabizi', note: 'Arabic in Latin' },
    { name: 'Indonesian / Malay', note: 'Bahasa' },
  ],
};

interface LanguagesDialogProps {
  open: boolean;
  onClose: () => void;
}

export function LanguagesDialog({ open, onClose }: LanguagesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      previousFocusRef.current?.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal-dialog lang-dialog"
      aria-labelledby="languages-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-header">
        <h2 className="modal-title" id="languages-title">
          Supported languages (16)
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close languages">
          <CloseIcon />
        </button>
      </div>

      <div className="lang-group">
        <h3 className="lang-group-label">English &amp; Indian (10)</h3>
        <ul className="lang-grid" aria-label="English and Indian languages">
          {SUPPORTED_LANGUAGES.regional.map((lang) => (
            <li key={lang.name} className="lang-chip">
              <span className="lang-name">{lang.name}</span>
              <span className="lang-note">{lang.note}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="lang-group">
        <h3 className="lang-group-label">Global (6)</h3>
        <ul className="lang-grid" aria-label="Global languages">
          {SUPPORTED_LANGUAGES.global.map((lang) => (
            <li key={lang.name} className="lang-chip">
              <span className="lang-name">{lang.name}</span>
              <span className="lang-note">{lang.note}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="lang-foot">
        Includes typo matching and the inline <strong>+ Term</strong> custom local dictionary for project slang.
      </p>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
