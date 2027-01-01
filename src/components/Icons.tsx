const iconProps = {
  width: 14,
  height: 14,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
};

export function CheckIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 8.5l3.2 3.2L13 4.8" />
    </svg>
  );
}

export function QuestionIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="M6.4 6.2a1.7 1.7 0 0 1 3.2.7c0 1.1-1.6 1.3-1.6 2.4" />
      <circle cx="8" cy="11.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function MissingIcon() {
  return (
    <svg {...iconProps}>
      <path d="M8 2.4L14 13H2L8 2.4z" />
      <path d="M8 6.4v3" />
      <circle cx="8" cy="11.2" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg {...iconProps}>
      <rect x="5.5" y="5.5" width="7.5" height="8" rx="1.2" />
      <path d="M3.5 10.5V3.5a1 1 0 0 1 1-1H10" />
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="2.8" />
      <path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg {...iconProps}>
      <path d="M13.2 10.2A5.6 5.6 0 0 1 5.8 2.8a5.8 5.8 0 1 0 7.4 7.4z" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  );
}

export function ShieldIcon() {
  return (
    <svg {...iconProps}>
      <path d="M8 1.8L13 4v4c0 3.2-2.2 5.4-5 6.3C5.2 13.4 3 11.2 3 8V4l5-2.2z" />
      <path d="M5.8 8l1.6 1.6 3-3.2" />
    </svg>
  );
}

export function DiffIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2" y="2.5" width="5" height="11" rx="1" />
      <rect x="9" y="2.5" width="5" height="11" rx="1" />
    </svg>
  );
}

export function CloudLockIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4.5 11.5h7a2.5 2.5 0 0 0 .4-4.96A3.6 3.6 0 0 0 5 5.4a2.8 2.8 0 0 0-.5 6.1z" />
      <rect x="6.5" y="9" width="3" height="2.8" rx="0.5" fill="none" />
      <path d="M7.1 9V8.1a.9.9 0 0 1 1.8 0V9" />
    </svg>
  );
}

export function HelpIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.3v4" />
      <circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function EditIcon() {
  return (
    <svg {...iconProps}>
      <path d="M11 2.8l2.2 2.2L5.5 12.7 2.8 13.2l.5-2.7L11 2.8z" />
    </svg>
  );
}

export function ResetIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 7.5A5 5 0 1 1 4.5 11" />
      <path d="M3 3.5v4h4" />
    </svg>
  );
}

export function SourceIcon() {
  return (
    <svg {...iconProps}>
      <path d="M2.5 4h11M2.5 8h11M2.5 12h7" />
    </svg>
  );
}

export function AuditIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="7" cy="7" r="4.2" />
      <path d="M10.2 10.2L13.5 13.5" />
    </svg>
  );
}

export function BriefIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="2.2" width="10" height="11.6" rx="1.2" />
      <path d="M5.5 6h5M5.5 9h5M5.5 11.5h3" />
    </svg>
  );
}

export function TasksIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2.8" y="2.8" width="10.4" height="10.4" rx="1.4" />
      <path d="M5.4 8.2l1.8 1.8 3.6-4" />
    </svg>
  );
}

export function QueriesIcon() {
  return (
    <svg {...iconProps}>
      <path d="M2.5 3.5h11v7.2H7l-3 2.6v-2.6H2.5V3.5z" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg {...iconProps}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
    </svg>
  );
}

export function JsonIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5.8 3c-1.3 0-1.8.8-1.8 2v1.6c0 .8-.5 1.4-1.2 1.4.7 0 1.2.6 1.2 1.4V11c0 1.2.5 2 1.8 2" />
      <path d="M10.2 3c1.3 0 1.8.8 1.8 2v1.6c0 .8.5 1.4 1.2 1.4-.7 0-1.2.6-1.2 1.4V11c0 1.2-.5 2-1.8 2" />
    </svg>
  );
}

export function LocalIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2.5" y="3" width="11" height="7.5" rx="1" />
      <path d="M1.5 12.8h13" />
    </svg>
  );
}

export function CloudUploadIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4.2 12h7.6a2.4 2.4 0 0 0 .4-4.76A3.6 3.6 0 0 0 5.3 6a2.8 2.8 0 0 0-1.1 6z" />
      <path d="M8 10.6V6.8M6.4 8.3L8 6.7l1.6 1.6" />
    </svg>
  );
}

export function ArrowRightIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5" />
    </svg>
  );
}

export function ListIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5 4h8.5M5 8h8.5M5 12h8.5" />
      <circle cx="2.6" cy="4" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="2.6" cy="8" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="2.6" cy="12" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function GridIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2" y="2" width="5" height="5" rx="1" />
      <rect x="9" y="2" width="5" height="5" rx="1" />
      <rect x="2" y="9" width="5" height="5" rx="1" />
      <rect x="9" y="9" width="5" height="5" rx="1" />
    </svg>
  );
}

export function GlobeIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="M2.2 8h11.6M8 2a9.5 9.5 0 0 1 0 12M8 2a9.5 9.5 0 0 0 0 12" />
    </svg>
  );
}

export function LinkIcon() {
  return (
    <svg {...iconProps}>
      <path d="M6.8 9.2l2.4-2.4" />
      <path d="M9.4 4.8l1.2-1.2a2.6 2.6 0 1 1 3.7 3.7L12.6 9a2.6 2.6 0 0 1-3.7 0" />
      <path d="M6.6 11.2l-1.2 1.2a2.6 2.6 0 1 1-3.7-3.7L3.4 7a2.6 2.6 0 0 1 3.7 0" />
    </svg>
  );
}

export function PrintIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4.5 6V2.5h7V6" />
      <rect x="2.5" y="6" width="11" height="5.2" rx="1" />
      <rect x="4.5" y="9.2" width="7" height="4.3" rx="0.5" fill="var(--bg-elevated, #fff)" />
    </svg>
  );
}

export function UploadIcon() {
  return (
    <svg {...iconProps}>
      <path d="M8 10.5V2.8M5 5.6L8 2.6l3 3" />
      <path d="M2.8 10.5v2a1 1 0 0 0 1 1h8.4a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}
