import { useMemo } from 'react';
import type { UsageSummaryTotals, UsageEstimateRow } from '../../../../shared/usage';
import { evaluateMonthlyBudget } from '../../../../shared/budget';
import { formatAudioDuration, formatShortDate, formatUsd } from '../../../../shared/format';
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
      <p className="usage-stat__label mono-micro">{label}</p>
      <strong className="usage-stat__value">{value}</strong>
      <span className="usage-stat__detail mono-micro">{detail}</span>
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
      <div className="usage-row__meta mono-micro">
        <span>{formatAudioDuration(row.audioDurationMs)}</span>
        <span>{row.usageEstimateStatus}</span>
        <strong>{formatUsd(row.estimatedTotalCostUsd)}</strong>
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
    <div className="view-panel usage-view">
      <header className="usage-view__header">
        <h1 className="usage-view__title">Usage</h1>
        <p className="usage-view__note mono-micro">estimated locally · usd</p>
      </header>

      <div className="usage-view__stats">
        <StatBlock
          label="today"
          value={formatUsd(usageSummary.today.totalCostUsd)}
          detail={recordingDetail(usageSummary.today)}
        />
        <StatBlock
          label="this month"
          value={formatUsd(usageSummary.month.totalCostUsd)}
          detail={recordingDetail(usageSummary.month)}
        />
        <StatBlock
          label="transcription"
          value={formatUsd(usageSummary.month.transcriptionCostUsd)}
          detail="monthly estimate"
        />
        <StatBlock
          label="cleanup"
          value={formatUsd(usageSummary.month.cleanupCostUsd)}
          detail="monthly estimate"
        />
      </div>

      <section className="usage-budget">
        <div className="usage-budget__header">
          <div>
            <p className="usage-budget__label mono-micro">monthly budget</p>
            <strong className="usage-budget__value">
              {settings.monthlyBudgetEnabled
                ? `${formatUsd(usageSummary.month.totalCostUsd)} / ${formatUsd(settings.monthlyBudgetUsd)}`
                : 'disabled'}
            </strong>
          </div>
          {settings.monthlyBudgetEnabled ? (
            <span className="usage-budget__remaining mono-micro">
              {formatUsd(budget.remainingUsd)} remaining
            </span>
          ) : null}
        </div>

        {settings.monthlyBudgetEnabled ? (
          <>
            <div
              className={`usage-budget__bar ${
                budget.state === 'exceeded' ? 'usage-budget__bar--exceeded' : ''
              } ${budget.state === 'warning' ? 'usage-budget__bar--warning' : ''}`}
            >
              <span style={{ width: `${Math.min(100, budget.percentUsed)}%` }} />
            </div>
            <p className="usage-budget__message">
              {budget.state === 'exceeded'
                ? 'Budget exceeded. Saywright will keep recording and show warnings.'
                : budget.state === 'warning'
                  ? 'Budget warning threshold reached. Recording remains available.'
                  : `${Math.round(budget.percentUsed)}% used this month.`}
            </p>
          </>
        ) : (
          <p className="usage-budget__message">
            Enable monthly budget warnings in Settings to track against a limit.
          </p>
        )}
      </section>

      <section className="usage-breakdown">
        <h2 className="usage-breakdown__title mono-micro">recent usage</h2>
        {usageSummary.recent.length === 0 ? (
          <p className="usage-view__empty">nothing yet.</p>
        ) : (
          <ul className="usage-breakdown__list">
            {usageSummary.recent.map((row) => (
              <UsageRow key={row.id} row={row} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
