import { useState } from 'react';
import { formatCents } from '../../domain/money';
import type {
  ReceiptState,
  SplitResult,
  ValidationReport,
} from '../../domain/types';
import { formatShareableSummary } from '../../services/shareFormatter';
import { getPersonColor } from '../colors';

interface BreakdownPanelProps {
  state: ReceiptState;
  split: SplitResult;
  report: ValidationReport;
}

export function BreakdownPanel({ state, split, report }: BreakdownPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const toggleExpanded = (personId: string) => {
    setExpandedIds((prev) => ({ ...prev, [personId]: !prev[personId] }));
  };

  const handleCopy = async () => {
    const text = formatShareableSummary(state, split);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard environments
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const canCopy = split.people.length > 0 && split.itemsSubtotalCents > 0;

  return (
    <aside className="card breakdown-card" aria-labelledby="breakdown-heading">
      <div className="card-header">
        <div>
          <h2 id="breakdown-heading" className="card-title">
            Breakdown
          </h2>
          <p className="card-subtitle">
            {split.multiplier !== null
              ? `Proportional scale: ${split.multiplier.toFixed(3)}×`
              : 'Live per-person totals'}
          </p>
        </div>

        <button
          type="button"
          className={`btn ${copied ? 'btn-success' : 'btn-secondary'}`}
          disabled={!canCopy}
          onClick={handleCopy}
        >
          {copied ? 'Copied ✓' : 'Copy Summary'}
        </button>
      </div>

      {split.people.length === 0 && split.unassigned.itemCount === 0 ? (
        <div className="breakdown-empty">
          <p>Add people and receipt items to see what each person owes.</p>
        </div>
      ) : (
        <div className="breakdown-list">
          {split.people.map((person) => {
            const color = getPersonColor(person.colorIndex);
            const isExpanded = Boolean(expandedIds[person.personId]);

            return (
              <div key={person.personId} className="person-summary-card">
                <button
                  type="button"
                  className="person-summary-header"
                  onClick={() => toggleExpanded(person.personId)}
                  aria-expanded={isExpanded}
                >
                  <div className="person-summary-identity">
                    <span
                      className="avatar-badge"
                      style={{
                        backgroundColor: color.bg,
                        borderColor: color.border,
                        color: color.text,
                      }}
                    >
                      {person.personName.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="person-summary-meta">
                      <span className="person-summary-name">
                        {person.personName}
                      </span>
                      <span className="person-summary-sub mono">
                        Items {formatCents(person.subtotalCents)} · Tax &amp; tip{' '}
                        {formatCents(person.extrasCents, { showSign: true })}
                      </span>
                    </div>
                  </div>

                  <div className="person-summary-right">
                    <span className="person-owed mono">
                      {formatCents(person.totalOwedCents)}
                    </span>
                    <span className="expand-chevron" aria-hidden="true">
                      {person.items.length > 0 ? (isExpanded ? '▾' : '▸') : ''}
                    </span>
                  </div>
                </button>

                {isExpanded && person.items.length > 0 && (
                  <ul className="person-items-list">
                    {person.items.map((item) => (
                      <li key={item.itemId} className="person-item-line">
                        <span>
                          {item.itemName}
                          {item.splitCount > 1 && (
                            <span className="shared-tag">
                              1/{item.splitCount} of {formatCents(item.itemTotalCents)}
                            </span>
                          )}
                        </span>
                        <span className="mono">
                          {formatCents(item.displayShareCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {split.unassigned.itemCount > 0 && (
            <div className="person-summary-card person-summary-unassigned">
              <div className="person-summary-header static-header">
                <div className="person-summary-identity">
                  <span className="avatar-badge avatar-unassigned">?</span>
                  <div className="person-summary-meta">
                    <span className="person-summary-name">
                      Unassigned ({split.unassigned.itemCount})
                    </span>
                    <span className="person-summary-sub mono">
                      Items {formatCents(split.unassigned.subtotalCents)} · Tax &amp;
                      tip {formatCents(split.unassigned.extrasCents, { showSign: true })}
                    </span>
                  </div>
                </div>
                <span className="person-owed mono">
                  {formatCents(split.unassigned.totalCents)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="reconciliation-footer">
        <div className="recon-row">
          <span>Accounted Total</span>
          <span className="mono">
            {formatCents(split.reconciledTotalCents)} /{' '}
            {formatCents(split.effectiveTotalCents)}
          </span>
        </div>

        {report.isReconciled ? (
          <div className="recon-badge recon-badge-ok">
            ✓ Exact cent-for-cent match
          </div>
        ) : split.itemsSubtotalCents > 0 ? (
          <div className="recon-badge recon-badge-pending">
            {split.unassigned.itemCount > 0
              ? 'Assign remaining items to finish'
              : 'Review warnings above'}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
