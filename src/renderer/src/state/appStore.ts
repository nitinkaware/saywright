import { create } from 'zustand';
import type { DictationHistoryEntry } from '../../../shared/history';
import type { AppSettings } from '../../../shared/settings';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import {
  DEFAULT_SHORTCUT_REGISTRATION_STATE,
  type CleanupStyle,
  type ShortcutRegistrationState
} from '../../../shared/dictation';
import type { ProcessingPhase, RecorderState } from '../../../shared/overlay';
import { EMPTY_USAGE_TOTALS, type UsageSummary } from '../../../shared/usage';
import { EMPTY_HEALTH_SUMMARY, type HealthSummary } from '../../../shared/health';
import type { DictationRecoveryRun } from '../../../shared/recovery';
import type { AppView } from '../app/router';
import type { VocabularyEntry } from '../../../shared/vocabulary';

export interface RecorderSnapshot {
  recorderState: RecorderState;
  message: string;
  processingPhase: ProcessingPhase;
  timer?: string;
  lastRecordingDuration?: string;
  cleanupStyle?: CleanupStyle;
}

interface AppStore {
  activeView: AppView;
  recorderState: RecorderState;
  timer: string;
  lastRecordingDuration: string;
  message: string;
  recordingCleanupStyle: CleanupStyle | null;
  cleanedText: string;
  revealKey: number;
  processingPhase: ProcessingPhase;
  settings: AppSettings;
  cleanupShortcutRegistered: ShortcutRegistrationState;
  history: DictationHistoryEntry[];
  recoveryRuns: DictationRecoveryRun[];
  vocabulary: VocabularyEntry[];
  usageSummary: UsageSummary;
  healthSummary: HealthSummary;
  historySearch: string;
  settingsSavedAt: number | null;
  setActiveView: (view: AppView) => void;
  applyRecorderSnapshot: (snapshot: RecorderSnapshot) => void;
  setTimer: (timer: string) => void;
  setMessage: (message: string) => void;
  setCleanedText: (text: string, reveal?: boolean) => void;
  setSettings: (
    settings: AppSettings,
    cleanupShortcutRegistered: ShortcutRegistrationState
  ) => void;
  setHistory: (history: DictationHistoryEntry[]) => void;
  setRecoveryRuns: (recoveryRuns: DictationRecoveryRun[]) => void;
  setVocabulary: (vocabulary: VocabularyEntry[]) => void;
  setUsageSummary: (usageSummary: UsageSummary) => void;
  setHealthSummary: (healthSummary: HealthSummary) => void;
  setHistorySearch: (query: string) => void;
  markSettingsSaved: () => void;
}

export const useAppStore = create<AppStore>((set) => ({
  activeView: 'dictate',
  recorderState: 'idle',
  timer: '00:00',
  lastRecordingDuration: '00:00',
  message: 'Enter an API key or set OPENAI_API_KEY, then start a recording.',
  recordingCleanupStyle: null,
  cleanedText: '',
  revealKey: 0,
  processingPhase: 'idle',
  settings: { ...DEFAULT_SETTINGS, cleanupShortcuts: { ...DEFAULT_SETTINGS.cleanupShortcuts } },
  cleanupShortcutRegistered: { ...DEFAULT_SHORTCUT_REGISTRATION_STATE },
  history: [],
  recoveryRuns: [],
  vocabulary: [],
  usageSummary: {
    today: { ...EMPTY_USAGE_TOTALS },
    month: { ...EMPTY_USAGE_TOTALS },
    recent: []
  },
  healthSummary: { ...EMPTY_HEALTH_SUMMARY },
  historySearch: '',
  settingsSavedAt: null,
  setActiveView: (view) => set({ activeView: view }),
  applyRecorderSnapshot: (snapshot) =>
    set((current) => ({
      recorderState: snapshot.recorderState,
      message: snapshot.message,
      processingPhase: snapshot.processingPhase,
      recordingCleanupStyle:
        snapshot.recorderState === 'recording'
          ? snapshot.cleanupStyle ?? current.recordingCleanupStyle
          : snapshot.recorderState === 'processing'
            ? current.recordingCleanupStyle
            : null,
      ...(snapshot.timer !== undefined ? { timer: snapshot.timer } : {}),
      ...(snapshot.lastRecordingDuration !== undefined
        ? { lastRecordingDuration: snapshot.lastRecordingDuration }
        : {})
    })),
  setTimer: (timer) => set({ timer }),
  setMessage: (message) => set({ message }),
  setCleanedText: (cleanedText, reveal = false) =>
    set((current) => ({
      cleanedText,
      revealKey: reveal ? current.revealKey + 1 : current.revealKey
    })),
  setSettings: (settings, cleanupShortcutRegistered) =>
    set(() => ({
      settings,
      cleanupShortcutRegistered
    })),
  setHistory: (history) => set({ history }),
  setRecoveryRuns: (recoveryRuns) => set({ recoveryRuns }),
  setVocabulary: (vocabulary) => set({ vocabulary }),
  setUsageSummary: (usageSummary) => set({ usageSummary }),
  setHealthSummary: (healthSummary) => set({ healthSummary }),
  setHistorySearch: (historySearch) => set({ historySearch }),
  markSettingsSaved: () => set({ settingsSavedAt: Date.now() })
}));
