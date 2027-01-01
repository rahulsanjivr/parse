import { useState } from 'react';
import { AuditLog, ExtractedItem, RiskBreakdown } from '../types/brief';

export interface ScoreDelta {
  prevScore: number;
  nextScore: number;
  resolvedCount: number;
}

interface ReadinessBarProps {
  risk: RiskBreakdown;
  items: ExtractedItem[];
  auditLog: AuditLog;
  isMixedDomain: boolean;
  scoreDelta?: ScoreDelta | null;
}

export function ReadinessBar({
  risk,
  items,
  auditLog,
  isMixedDomain,
  scoreDelta = null,
}: ReadinessBarProps) {
  const [showFormula, setShowFormula] = useState(false);
  const fillWidth = Math.max(0, Math.min(132, Math.round((risk.score / 100) * 132)));
  const confirmedCount = items.filter((i) => i.status === 'confirmed').length;
  const unclearCount = items.filter((i) => i.status === 'unclear').length;
  const missingCount = items.filter((i) => i.status === 'missing').length;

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
          {scoreDelta && (
            <span className="score-delta-chip tabular" data-testid="score-delta">
              {scoreDelta.prevScore} → {scoreDelta.nextScore}
              {scoreDelta.prevScore !== scoreDelta.nextScore
                ? ` (${scoreDelta.nextScore - scoreDelta.prevScore > 0 ? '+' : ''}${scoreDelta.nextScore - scoreDelta.prevScore}`
                : ' (0'}
              {scoreDelta.resolvedCount > 0 ? ` · ${scoreDelta.resolvedCount} resolved` : ''})
            </span>
          )}
        </div>

        <svg
          className="risk-meter-svg"
          viewBox="0 0 132 6"
          role="img"
          aria-label={`Scope readiness index ${risk.score} out of 100, ${risk.bandLabel}`}
        >
          <rect className="risk-track" x="0" y="0" width="132" height="6" rx="2" />
          <rect
            className={`risk-fill-${risk.band}`}
            x="0"
            y="0"
            width={fillWidth}
            height="6"
            rx="2"
          />
        </svg>

        <div className="risk-metrics">
          <span className="metric-chip">{confirmedCount} Confirmed</span>
          <span className="metric-chip">{unclearCount} Unclear</span>
          <span className="metric-chip">{missingCount} Missing</span>
          {auditLog.rejectedClaims.length > 0 && (
            <span className="metric-chip">{auditLog.rejectedClaims.length} Rejected</span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            aria-expanded={showFormula}
            onClick={() => setShowFormula((v) => !v)}
          >
            {showFormula ? 'Hide' : 'Formula'}
          </button>
        </div>
      </div>

      <div className="status-right">
        {isMixedDomain && <span>Mixed</span>}
        <span className="pass-indicator">
          {auditLog.cloudStatus === 'ok' && auditLog.cloudModel
            ? `Cloud ${auditLog.cloudDurationMs ?? 0} ms`
            : `Local ${auditLog.localDurationMs.toFixed(1)} ms`}
        </span>
      </div>

      {showFormula && (
        <div className="formula-bar" role="region" aria-label="Readiness score formula">
          Blocker = 5 pts, High = 3 pts, Medium = 1 pt; Missing = 100%, Unclear = 50%, plus 0.5 pt
          per extra vague phrase (max 4 pts), scaled to 0–100. Current:{' '}
          <span className="tabular">
            {risk.weightedGaps} / {risk.maxWeight} ({risk.score}/100).
          </span>
        </div>
      )}
    </section>
  );
}
