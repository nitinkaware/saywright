import { useCallback } from 'react';
import { useAppStore } from '../state/appStore';

export function useHistoryActions(): {
  copyEntry: (text: string) => Promise<void>;
  deleteEntry: (id: number) => Promise<void>;
} {
  const setHistory = useAppStore((s) => s.setHistory);
  const setMessage = useAppStore((s) => s.setMessage);

  const copyEntry = useCallback(
    async (text: string) => {
      await window.wisper.writeClipboard(text);
      setMessage('History entry copied.');
    },
    [setMessage]
  );

  const deleteEntry = useCallback(
    async (id: number) => {
      const entries = await window.wisper.deleteHistoryEntry(id);
      setHistory(entries);
    },
    [setHistory]
  );

  return { copyEntry, deleteEntry };
}
