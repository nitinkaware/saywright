import { useCallback } from 'react';
import { useAppStore } from '../state/appStore';
import { refreshHealthSummary } from './useSettings';

export function useHistoryActions(): {
  copyEntry: (text: string) => Promise<void>;
  deleteEntry: (id: number) => Promise<void>;
} {
  const setHistory = useAppStore((s) => s.setHistory);
  const setUsageSummary = useAppStore((s) => s.setUsageSummary);
  const setMessage = useAppStore((s) => s.setMessage);

  const copyEntry = useCallback(
    async (text: string) => {
      await window.saywright.writeClipboard(text);
      setMessage('History entry copied.');
    },
    [setMessage]
  );

  const deleteEntry = useCallback(
    async (id: number) => {
      try {
        const [entries, usageSummary] = await Promise.all([
          window.saywright.deleteHistoryEntry(id),
          window.saywright.getUsageSummary()
        ]);
        setHistory(entries);
        setUsageSummary(usageSummary);
        void refreshHealthSummary();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to delete history entry.');
      }
    },
    [setHistory, setMessage, setUsageSummary]
  );

  return { copyEntry, deleteEntry };
}
