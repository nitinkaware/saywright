import { CircleAlert, CircleCheck, CircleMinus, LoaderCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { evaluateMonthlyBudget } from '../../../../shared/budget';
import type { HealthAction, HealthActionId, HealthCheckResult, HealthStatus } from '../../../../shared/health';
import { ViewHeader } from '../../app/ViewHeader';
import { Badge, type BadgeTone } from '../../components/Badge/Badge';
import { Button } from '../../components/Button/Button';
import { Group, Row } from '../../components/Group/Group';
import { refreshHealthSummary, useSaveSettings } from '../../hooks/useSettings';
import { useAppStore } from '../../state/appStore';
import './SetupView.css';

const HEALTH_PRESENTATION = {
  ready: { label: 'Ready', tone: 'success', icon: CircleCheck },
  needsAttention: { label: 'Needs attention', tone: 'warning', icon: CircleAlert },
  unavailable: { label: 'Unavailable', tone: 'neutral', icon: CircleMinus },
  checking: { label: 'Checking', tone: 'neutral', icon: LoaderCircle }
} satisfies Record<HealthStatus, { label: string; tone: BadgeTone; icon: typeof CircleCheck }>;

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

  const summary = HEALTH_PRESENTATION[healthSummary.overallStatus];
  const SummaryIcon = summary.icon;

  return (
    <>
      <ViewHeader title="Setup" accessory={<Badge tone={summary.tone}>{summary.label}</Badge>} />
      <div className="view-panel setup-view">
        <Group>
          <Row
            className="setup-view__summary"
            leading={<SummaryIcon size={20} strokeWidth={1.75} className={`setup-icon--${summary.tone}`} aria-hidden="true" />}
            label={healthSummary.requiredReady ? 'Core dictation is ready.' : 'Finish setup to start dictating.'}
            description={healthSummary.message}
            control={
              <Button
                variant={settings.onboardingCompleted ? 'secondary' : 'primary'}
                disabled={!healthSummary.requiredReady || settings.onboardingCompleted}
                onClick={() => void completeSetup()}
              >
                {settings.onboardingCompleted ? 'Done' : 'Mark done'}
              </Button>
            }
          />
        </Group>
        <Group title="Health checks">
          {checks.map((check) => {
            const { icon: Icon, tone, label } = HEALTH_PRESENTATION[check.status];
            return (
              <Row
                key={check.id}
                leading={<Icon size={16} strokeWidth={1.75} className={`setup-icon--${tone}`} aria-hidden="true" />}
                label={check.label}
                description={<>{check.message}{check.detail && <div>{check.detail}</div>}</>}
                control={
                  <div className="setup-view__controls">
                    <Badge tone={tone}>{label}</Badge>
                    {check.actions.length > 0 && (
                      <div className="setup-view__actions">
                        {check.actions.map((action) => (
                          <Button
                            key={action.id}
                            size="small"
                            disabled={runningAction === action.id}
                            onClick={() => void runAction(action)}
                          >
                            {runningAction === action.id ? 'Working…' : action.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                }
              />
            );
          })}
        </Group>
      </div>
    </>
  );
}
