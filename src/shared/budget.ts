import { formatUsd } from './format';

export type BudgetState = 'disabled' | 'ok' | 'warning' | 'exceeded';

export interface MonthlyBudgetInput {
  enabled: boolean;
  spentUsd: number;
  limitUsd: number;
  thresholdPercent: number;
}

export interface MonthlyBudgetStatus {
  state: BudgetState;
  percentUsed: number;
  remainingUsd: number;
  message?: string;
}

export function evaluateMonthlyBudget(input: MonthlyBudgetInput): MonthlyBudgetStatus {
  if (!input.enabled || input.limitUsd <= 0) {
    return {
      state: 'disabled',
      percentUsed: 0,
      remainingUsd: Math.max(0, input.limitUsd - input.spentUsd)
    };
  }

  const percentUsed = (input.spentUsd / input.limitUsd) * 100;
  const remainingUsd = Math.max(0, input.limitUsd - input.spentUsd);

  if (percentUsed >= 100) {
    return {
      state: 'exceeded',
      percentUsed,
      remainingUsd,
      message: `Monthly budget exceeded. Estimated usage is ${formatUsd(input.spentUsd)} / ${formatUsd(input.limitUsd)}.`
    };
  }

  if (percentUsed >= input.thresholdPercent) {
    return {
      state: 'warning',
      percentUsed,
      remainingUsd,
      message: `Monthly budget warning. Estimated usage is ${formatUsd(input.spentUsd)} / ${formatUsd(input.limitUsd)}.`
    };
  }

  return {
    state: 'ok',
    percentUsed,
    remainingUsd
  };
}
