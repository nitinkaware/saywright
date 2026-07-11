import { useMemo, useState } from 'react';
import { evaluateMonthlyBudget } from '../../../../shared/budget';
import type { HealthAction, HealthActionId, HealthCheckResult, HealthStatus } from '../../../../shared/health';
import { refreshHealthSummary, useSaveSettings } from '../../hooks/useSettings';
import { useAppStore } from '../../state/appStore';
import './SetupView.css';

function statusLabel(status: HealthStatus): string {
  switch (status) {
    case 'ready':
      return 'ready';
    case 'needsAttention':
      return 'needs attention';
    case 'unavailable':
      return 'limited';
    case 'checking':
      return 'checking';
  }
}

export function SetupView() {
  const settings = useAppStore((s) => s.settings);
  const healthSummary = useAppStore((s) => s.healthSummary);
  const usageSummary = useAppStore((s) => s.usageSummary);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setMessage = useAppStore((s) => s.setMessage);
  const saveSettings = useSaveSettings();
  const [runningAction, setRunningAction] = useState<HealthActionId | ''>('');

  const checks = useMemo(() => {
    const budgetStatus = evaluateMonthlyBudget({
      enabled: settings.monthlyBudgetEnabled,
      spentUsd: usageSummary.month.totalCostUsd,
      limitUsd: settings.monthlyBudgetUsd,
      thresholdPercent: settings.budgetWarningThresholdPercent
    });
    const budgetCheck: HealthCheckResult = {
      id: 'budget',
      label: 'Budget',
      status:
        budgetStatus.state === 'warning' || budgetStatus.state === 'exceeded'
          ? 'needsAttention'
          : 'ready',
      message:
        budgetStatus.state === 'disabled'
          ? 'Monthly budget warnings are disabled.'
          : budgetStatus.message ?? 'Monthly usage is within budget.',
      required: false,
      detail:
        budgetStatus.state === 'disabled'
          ? 'Usage is still tracked locally.'
          : `${Math.round(budgetStatus.percentUsed)}% used this month.`,
      actions: [
        { id: 'usage', label: 'Open usage' },
        { id: 'settings', label: 'Open settings' }
      ]
    };

    return [...healthSummary.checks, budgetCheck];
  }, [healthSummary.checks, settings, usageSummary.month.totalCostUsd]);

  const runAction = async (action: HealthAction): Promise<void> => {
    setRunningAction(action.id);

    try {
      await actionHandlers[action.id]();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to run setup action.');
    } finally {
      setRunningAction('');
    }
  };

  const completeSetup = async (): Promise<void> => {
    if (!healthSummary.requiredReady) {
      setMessage('Complete required setup items before marking setup done.');
      return;
    }

    await saveSettings({ ...settings, onboardingCompleted: true });
    setActiveView('dictate');
    setMessage('Setup completed.');
  };

  const actionHandlers: Record<HealthActionId, () => Promise<void> | void> = {
    settings: () => setActiveView('settings'),
    usage: () => setActiveView('usage'),
    testApiKey: async () => {
      await window.saywright.testApiKey();
      await refreshHealthSummary();
    },
    requestMicrophone: async () => {
      await window.saywright.requestMicrophone();
      await refreshHealthSummary();
    },
    promptAccessibility: async () => {
      await window.saywright.promptAccessibility();
      await refreshHealthSummary();
    },
    openMicrophoneSettings: async () => {
      await window.saywright.openPrivacyPane('microphone');
      await refreshHealthSummary();
    },
    openAccessibilitySettings: async () => {
      await window.saywright.openPrivacyPane('accessibility');
      await refreshHealthSummary();
    }
  };

  return (
    <div className="view-panel setup-view">
      <header className="setup-view__header">
        <div>
          <h1 className="setup-view__title">Setup</h1>
          <p className="setup-view__message">{healthSummary.message}</p>
        </div>
        <span className={`setup-view__status setup-view__status--${healthSummary.overallStatus}`}>
          {healthSummary.title}
        </span>
      </header>

      <section className="setup-summary">
        <div className="setup-summary__content">
          <p className="setup-summary__label mono-micro">required setup</p>
          <strong>{healthSummary.requiredReady ? 'Core dictation is ready.' : 'Core setup is incomplete.'}</strong>
        </div>
        <button
          type="button"
          className="setup-summary__button"
          disabled={!healthSummary.requiredReady || settings.onboardingCompleted}
          onClick={() => void completeSetup()}
        >
          {settings.onboardingCompleted ? 'done' : 'mark done'}
        </button>
      </section>

      <section className="setup-checks" aria-label="Health checks">
        {checks.map((check) => (
          <article key={check.id} className="setup-check">
            <div className="setup-check__main">
              <span className={`setup-check__dot setup-check__dot--${check.status}`} />
              <div>
                <h2 className="setup-check__title">{check.label}</h2>
                <p className="setup-check__message">{check.message}</p>
                {check.detail ? <p className="setup-check__detail">{check.detail}</p> : null}
              </div>
            </div>
            <div className="setup-check__side">
              <span className="setup-check__status mono-micro">{statusLabel(check.status)}</span>
              {check.actions.length > 0 ? (
                <div className="setup-check__actions">
                  {check.actions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      className="ghost-button"
                      disabled={runningAction === action.id}
                      onClick={() => void runAction(action)}
                    >
                      {runningAction === action.id ? 'working' : action.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
