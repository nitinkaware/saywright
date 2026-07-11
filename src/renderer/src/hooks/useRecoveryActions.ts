import { useCallback, useState } from 'react';
import { formatDictationCompletionMessage } from '../../../shared/dictation';
import { useAppStore } from '../state/appStore';
import { refreshHealthSummary } from './useSettings';

export function useRecoveryActions(): {
  retryRecovery: (id: string) => Promise<void>;
  deleteRecovery: (id: string) => Promise<void>;
  copyRawRecovery: (text: string) => Promise<void>;
  busyRecoveryId: string;
} {
  const setHistory = useAppStore((s) => s.setHistory);
  const setRecoveryRuns = useAppStore((s) => s.setRecoveryRuns);
  const setCleanedText = useAppStore((s) => s.setCleanedText);
  const setUsageSummary = useAppStore((s) => s.setUsageSummary);
  const setMessage = useAppStore((s) => s.setMessage);
  const [busyRecoveryId, setBusyRecoveryId] = useState('');

  const retryRecovery = useCallback(
    async (id: string) => {
      setBusyRecoveryId(id);

      try {
        const result = await window.saywright.retryRecoveryRun(id);
        setCleanedText(result.cleanedText, true);
        setHistory(result.history);
        setRecoveryRuns(result.recoveryRuns);
        setUsageSummary(result.usageSummary);
        setMessage(formatDictationCompletionMessage(result, { recovered: true }));
        void refreshHealthSummary();
      } catch (error) {
        try {
          const recoveryRuns = await window.saywright.getRecoveryRuns();
          setRecoveryRuns(recoveryRuns);
        } catch (refreshError) {
          console.error(refreshError);
        }
        setMessage(error instanceof Error ? error.message : 'Unable to retry recording.');
      } finally {
        setBusyRecoveryId('');
      }
    },
    [setCleanedText, setHistory, setMessage, setRecoveryRuns, setUsageSummary]
  );

  const deleteRecovery = useCallback(
    async (id: string) => {
      setBusyRecoveryId(id);

      try {
        const recoveryRuns = await window.saywright.deleteRecoveryRun(id);
        setRecoveryRuns(recoveryRuns);
        setMessage('Recovery recording deleted.');
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to delete recovery recording.');
      } finally {
        setBusyRecoveryId('');
      }
    },
    [setMessage, setRecoveryRuns]
  );

  const copyRawRecovery = useCallback(
    async (text: string) => {
      await window.saywright.writeClipboard(text);
      setMessage('Raw transcript copied.');
    },
    [setMessage]
  );

  return { retryRecovery, deleteRecovery, copyRawRecovery, busyRecoveryId };
}
