import { DOMAIN_CONFIGS } from '../data/checklists';
import { DomainId } from '../types/brief';
import { CloudLockIcon, DiffIcon, HelpIcon, MoonIcon, ShieldIcon, SunIcon } from './Icons';

interface TopBarProps {
  hasReview: boolean;
  domain: DomainId;
  autoDetectedDomain: DomainId;
  isDomainOverridden: boolean;
  viewMode: 'strict' | 'compare';
  cloudLoading: boolean;
  dark: boolean;
  onDomainChange: (domain: DomainId) => void;
  onViewModeChange: (mode: 'strict' | 'compare') => void;
  onOpenCloud: () => void;
  onOpenGuide: () => void;
  onToggleTheme: () => void;
  onResetAll: () => void;
}

export function TopBar({
  hasReview,
  domain,
  autoDetectedDomain,
  isDomainOverridden,
  viewMode,
  cloudLoading,
  dark,
  onDomainChange,
  onViewModeChange,
  onOpenCloud,
  onOpenGuide,
  onToggleTheme,
  onResetAll,
}: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="brand-group">
        <a
          href="/"
          className="brand-mark"
          translate="no"
          onClick={(e) => {
            e.preventDefault();
            onResetAll();
          }}
          aria-label="PARSE home"
        >
          PARSE<span className="brand-period">.</span>
        </a>

        {hasReview && (
          <label className="domain-select-wrap" htmlFor="domain-selector">
            <span className="sr-only">Project type</span>
            <select
              id="domain-selector"
              name="domain"
              className="domain-select"
              value={domain}
              onChange={(e) => onDomainChange(e.target.value as DomainId)}
            >
              {DOMAIN_CONFIGS.map((cfg) => (
                <option key={cfg.id} value={cfg.id}>
                  {cfg.label}
                  {cfg.id === autoDetectedDomain && !isDomainOverridden ? ' (auto)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="top-controls">
        {hasReview && (
          <>
            <div className="mode-switch" role="group" aria-label="Review view mode">
              <button
                type="button"
                className="mode-btn"
                title="Verified review workspace"
                aria-pressed={viewMode === 'strict'}
                onClick={() => onViewModeChange('strict')}
              >
                <ShieldIcon />
                Review
              </button>
              <button
                type="button"
                className="mode-btn"
                title="Compare baseline vs verified brief"
                aria-pressed={viewMode === 'compare'}
                onClick={() => onViewModeChange('compare')}
              >
                <DiffIcon />
                Diff
              </button>
            </div>

            <button
              type="button"
              className="btn"
              onClick={onOpenCloud}
              disabled={cloudLoading}
            >
              <CloudLockIcon />
              {cloudLoading ? 'Wait…' : 'Verify'}
            </button>
          </>
        )}

        <button type="button" className="btn btn-quiet" onClick={onOpenGuide}>
          <HelpIcon />
          Help
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
