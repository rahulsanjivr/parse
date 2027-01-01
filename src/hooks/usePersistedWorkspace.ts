import { useEffect, useState } from 'react';
import { ConsentRecord, CustomTermEntry, DomainId } from '../types/brief';

const DRAFT_KEY = 'parse.workspace.v1';
const CONSENT_KEY = 'parse.cloud.consent.v1';
const THEME_KEY = 'parse.theme';
const GLOSSARY_KEY = 'parse.glossary.v1';

export interface SavedWorkspace {
  rawInput: string;
  domainOverride: DomainId | null;
}

export function loadSavedWorkspace(): SavedWorkspace {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return { rawInput: '', domainOverride: null };
    const parsed = JSON.parse(raw) as Partial<SavedWorkspace>;
    if (typeof parsed.rawInput !== 'string') return { rawInput: '', domainOverride: null };
    return {
      rawInput: parsed.rawInput,
      domainOverride: parsed.domainOverride ?? null,
    };
  } catch {
    return { rawInput: '', domainOverride: null };
  }
}

export function saveWorkspace(data: SavedWorkspace): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or restricted-storage failures.
  }
}

export function clearSavedWorkspace(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function appendConsentRecord(record: ConsentRecord): void {
  try {
    const prevRaw = window.localStorage.getItem(CONSENT_KEY);
    const prev = prevRaw ? (JSON.parse(prevRaw) as ConsentRecord[]) : [];
    const next = Array.isArray(prev) ? [...prev.slice(-19), record] : [record];
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
}

export function loadCustomGlossary(): CustomTermEntry[] {
  try {
    const raw = window.localStorage.getItem(GLOSSARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomTermEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.term === 'string' &&
        item.term.trim().length >= 2 &&
        (item.kind === 'unclear' ||
          item.kind === 'deadline' ||
          item.kind === 'confirmed' ||
          item.kind === 'exclude'),
    );
  } catch {
    return [];
  }
}

export function saveCustomGlossary(entries: CustomTermEntry[]): void {
  try {
    window.localStorage.setItem(GLOSSARY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota or restricted-storage failures.
  }
}

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#131312' : '#F9F8F6');
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors.
    }
  }, [dark]);

  return { dark, toggleTheme: () => setDark((d) => !d) };
}
