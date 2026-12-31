import { useState } from 'react';
import { AuditLog, RiskBreakdown } from '../types/brief';

interface RiskMeterBarProps {
  risk: RiskBreakdown;
  auditLog: AuditLog;
  isMixedDomain: boolean;
}

export function RiskMeterBar({ risk, auditLog, isMixedDomain }: RiskMeterBarProps) {
  const [showFormula, setShowFormula] = useState(false);
  const fillWidth = Math.max(0, Math.min(148, Math.round((risk.score / 100) * 148)));

  return (
    <section className="status-bar" aria-label="Scope readiness summary">
      <div className="risk-summary">
        <div className="risk-score-group">
          <span className="risk-number" data-testid="risk-score">
            {risk.score}/100
          </span>
          <span className={`risk-label risk-label-${risk.band}`} data-testid="risk-band">
            {risk.bandLabel}
          </span>
        </div>

        <svg
          className="risk-meter-svg"
          viewBox="0 0 148 8"
          role="img"
          aria-label={`Scope readiness index ${risk.score} out of 100, ${risk.bandLabel}`}
        >
          <rect className="risk-track" x="0" y="0" width="148" height="8" rx="2" />
          <rect
            className={`risk-fill-${risk.band}`}
            x="0"
            y="0"
            width={fillWidth}
            height="8"
            rx="2"
          />
        </svg>

        <div className="risk-metrics">
          <span className="metric-chip">{risk.confirmedCount} Confirmed</span>
          <span className="metric-chip">{risk.unclearCount} Unclear fields</span>
          <span className="metric-chip">{risk.missingCount} Missing</span>
          {auditLog.rejectedClaims.length > 0 && (
            <span className="metric-chip">{auditLog.rejectedClaims.length} Rejected</span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            aria-expanded={showFormula}
            onClick={() => setShowFormula((v) => !v)}
          >
            {showFormula ? 'Hide formula' : 'Formula'}
          </button>
        </div>
      </div>

      <div className="status-right">
        {isMixedDomain && <span>Mixed signals detected</span>}
        <span className="pass-indicator">
          Local {auditLog.localDurationMs.toFixed(1)} ms
          {auditLog.cloudStatus === 'ok' && auditLog.cloudModel
            ? ` · Cloud ${auditLog.cloudDurationMs ?? 0} ms`
            : ' · Offline ready'}
        </span>
      </div>

      {showFormula && (
        <div className="audit-log-box" role="region" aria-label="Readiness score formula">
          <span className="tabular">
            Readiness index = ({risk.weightedGaps} weighted gaps / {risk.maxWeight} max domain weight) × 100 = {risk.score}.
          </span>{' '}
          Weights: Blocker 5, High 3, Medium 1. Multipliers: Missing 1.0, Unclear 0.5, Confirmed 0.0,
          plus 0.5 per extra vague phrase (capped at 4.0). Structural readiness indicator only, not a
          financial loss estimate.
        </div>
      )}
    </section>
  );
}
