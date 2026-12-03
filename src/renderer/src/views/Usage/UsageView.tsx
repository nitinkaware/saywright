import { ChartNoAxesColumn } from 'lucide-react';
import { useMemo } from 'react';
import type { UsageSummaryTotals, UsageEstimateRow } from '../../../../shared/usage';
import { evaluateMonthlyBudget } from '../../../../shared/budget';
import { formatAudioDuration, formatShortDate, formatUsd } from '../../../../shared/format';
import { ViewHeader } from '../../app/ViewHeader';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Group } from '../../components/Group/Group';
import { useAppStore } from '../../state/appStore';
import './UsageView.css';

function StatBlock({
  label,
  value,
  detail
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <section className="usage-stat">
      <p className="usage-stat__label text-footnote">{label}</p>
      <strong className="usage-stat__value">{value}</strong>
      <span className="usage-stat__detail text-footnote">{detail}</span>
    </section>
  );
}

function recordingDetail(totals: UsageSummaryTotals): string {
  return `${totals.recordedCount} recordings · ${formatAudioDuration(totals.totalAudioDurationMs)}`;
}

function UsageRow({ row }: { row: UsageEstimateRow }) {
  return (
    <li className="usage-row">
      <div>
        <time className="usage-row__date mono" dateTime={row.createdAt}>
          {formatShortDate(row.createdAt)}
        </time>
        <p className="usage-row__models">
          {row.transcriptionModel} → {row.cleanupModel}
        </p>
      </div>
      <div className="usage-row__meta text-footnote">
        <span>{formatAudioDuration(row.audioDurationMs)}</span>
        <span>{row.usageEstimateStatus === 'complete' ? 'Estimated' : row.usageEstimateStatus === 'partial' ? 'Partial' : 'Unavailable'}</span>
        <strong className="mono">{formatUsd(row.estimatedTotalCostUsd, { unavailableLabel: "—" })}</strong>
      </div>
    </li>
  );
}

export function UsageView() {
  const usageSummary = useAppStore((s) => s.usageSummary);
  const settings = useAppStore((s) => s.settings);

  const budget = useMemo(() => {
    return evaluateMonthlyBudget({
      enabled: settings.monthlyBudgetEnabled,
      spentUsd: usageSummary.month.totalCostUsd,
      limitUsd: settings.monthlyBudgetUsd,
      thresholdPercent: settings.budgetWarningThresholdPercent
    });
  }, [settings, usageSummary.month.totalCostUsd]);

  return (
    <>
      <ViewHeader title="Usage" accessory="Estimated locally, in USD" />
      <div className="view-panel usage-view">
        <Group>
          <div className="usage-view__stats">
            <StatBlock
              label="Today"
              value={formatUsd(usageSummary.today.totalCostUsd)}
              detail={recordingDetail(usageSummary.today)}
            />
            <StatBlock
              label="This month"
              value={formatUsd(usageSummary.month.totalCostUsd)}
              detail={recordingDetail(usageSummary.month)}
            />
            <StatBlock
              label="Transcription"
              value={formatUsd(usageSummary.month.transcriptionCostUsd)}
              detail="Monthly estimate"
            />
            <StatBlock
              label="Cleanup"
              value={formatUsd(usageSummary.month.cleanupCostUsd)}
              detail="Monthly estimate"
            />
          </div>
        </Group>

        <Group title="Monthly budget">
          <div className="usage-budget">
            {settings.monthlyBudgetEnabled ? (
              <>
                <div className="usage-budget__summary">
                  <strong className="mono">
                    {formatUsd(usageSummary.month.totalCostUsd)} of {formatUsd(settings.monthlyBudgetUsd)}
                  </strong>
                  <span className="text-footnote">{formatUsd(budget.remainingUsd)} remaining</span>
                </div>
                <div
                  className={`usage-budget__bar usage-budget__bar--${budget.state}`}
                  role="progressbar"
                  aria-label="Monthly budget used"
                  aria-valuenow={Math.min(100, Math.round(budget.percentUsed))}
                  aria-valuetext={`${Math.round(budget.percentUsed)}% used`}
                >
                  <span style={{ width: `${Math.min(100, budget.percentUsed)}%` }} />
                </div>
                <p className="text-footnote usage-budget__message">
                  {budget.state === 'exceeded'
                    ? 'Budget exceeded. Saywright will keep recording and show warnings.'
                    : budget.state === 'warning'
                      ? 'Budget warning threshold reached. Recording remains available.'
                      : `${Math.round(budget.percentUsed)}% used this month.`}
                </p>
              </>
            ) : (
              <p className="text-footnote usage-budget__message">
                Enable monthly budget warnings in Settings to track against a limit.
              </p>
            )}
          </div>
        </Group>

        <Group title="Recent usage">
          {usageSummary.recent.length === 0 ? (
            <EmptyState icon={ChartNoAxesColumn} title="No usage yet" />
          ) : (
            <ul className="usage-view__list">
              {usageSummary.recent.map((row) => <UsageRow key={row.id} row={row} />)}
            </ul>
          )}
        </Group>
      </div>
    </>
  );
}
