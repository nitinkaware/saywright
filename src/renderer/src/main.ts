import './styles.css';
import type { DictationHistoryEntry } from '../../shared/history';
import { DEFAULT_HISTORY_LIMIT, MAX_HISTORY_LIMIT, clampHistoryLimit, type AppSettings } from '../../shared/settings';
import type { RecorderState } from '../../shared/overlay';

const EMPTY_CLEANED_TEXT = 'Cleaned text appears here after processing.';

let recorder: MediaRecorder | null = null;
let chunks: BlobPart[] = [];
let recordingStartedAt = 0;
let timerHandle: number | undefined;
let state: RecorderState = 'idle';
let shouldProcessRecording = false;
let activeMimeType = '';
let currentHistoryLimit = DEFAULT_HISTORY_LIMIT;

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('App root is missing.');
}

app.innerHTML = `
  <main class="shell">
    <section class="hero">
      <div>
        <p class="eyebrow">Technical spike</p>
        <h1>Wisper</h1>
        <p class="lede">Press the shortcut, speak naturally, and return cleaned dictation text to your active workflow.</p>
      </div>
      <div class="status" data-state="idle">
        <span class="status-dot"></span>
        <span id="statusLabel">Idle</span>
      </div>
    </section>

    <section class="panel controls-panel">
      <div class="recording-meta">
        <span id="shortcutLabel">Loading shortcut...</span>
        <span id="timerLabel">00:00</span>
      </div>
      <div class="actions">
        <button id="recordButton" class="primary" type="button">Start Recording</button>
        <button id="cancelButton" type="button" disabled>Cancel</button>
      </div>
      <p id="message" class="message">Enter an API key or set OPENAI_API_KEY, then start a recording.</p>
    </section>

    <section class="grid">
      <label class="field">
        <span>OpenAI API key</span>
        <input id="apiKeyInput" type="password" autocomplete="off" placeholder="sk-..." />
        <small>Saved locally in plain app settings for this prototype.</small>
      </label>
      <label class="field">
        <span>Transcription model</span>
        <input id="transcriptionModelInput" value="whisper-1" />
      </label>
      <label class="field">
        <span>Cleanup model</span>
        <input id="cleanupModelInput" value="gpt-5.4-mini" />
      </label>
      <label class="field">
        <span>Global shortcut</span>
        <input id="shortcutInput" value="CommandOrControl+Shift+Space" />
      </label>
      <label class="field">
        <span>Return behavior</span>
        <select id="returnBehaviorInput">
          <option value="copy">Copy only</option>
          <option value="autoPaste">Auto-paste</option>
        </select>
      </label>
      <label class="field">
        <span>History entries to keep</span>
        <input id="historyLimitInput" type="number" min="1" max="${MAX_HISTORY_LIMIT}" step="1" value="${DEFAULT_HISTORY_LIMIT}" />
        <small>Stores cleaned text only. Maximum ${MAX_HISTORY_LIMIT} entries.</small>
      </label>
    </section>

    <section class="panel">
      <div class="settings-actions">
        <button id="saveSettingsButton" type="button">Save Settings</button>
        <span id="settingsMessage">API key, models, shortcut, return behavior, and history limit are saved locally.</span>
      </div>
    </section>

    <section class="results">
      <article class="panel">
        <div class="panel-heading">
          <h2>Cleaned text</h2>
          <button id="copyButton" type="button" disabled>Copy</button>
        </div>
        <div id="cleanedOutput" class="cleaned-output" aria-live="polite">${EMPTY_CLEANED_TEXT}</div>
      </article>
      <article class="panel">
        <div class="panel-heading">
          <h2>Recent</h2>
        </div>
        <div id="historyList" class="history-list">
          <p class="history-empty">No saved entries yet.</p>
        </div>
      </article>
    </section>
  </main>
`;

const recordButton = getElement<HTMLButtonElement>('recordButton');
const cancelButton = getElement<HTMLButtonElement>('cancelButton');
const copyButton = getElement<HTMLButtonElement>('copyButton');
const saveSettingsButton = getElement<HTMLButtonElement>('saveSettingsButton');
const statusElement = document.querySelector<HTMLDivElement>('.status');
const statusLabel = getElement<HTMLSpanElement>('statusLabel');
const shortcutLabel = getElement<HTMLSpanElement>('shortcutLabel');
const timerLabel = getElement<HTMLSpanElement>('timerLabel');
const message = getElement<HTMLParagraphElement>('message');
const settingsMessage = getElement<HTMLSpanElement>('settingsMessage');
const apiKeyInput = getElement<HTMLInputElement>('apiKeyInput');
const transcriptionModelInput = getElement<HTMLInputElement>('transcriptionModelInput');
const cleanupModelInput = getElement<HTMLInputElement>('cleanupModelInput');
const shortcutInput = getElement<HTMLInputElement>('shortcutInput');
const returnBehaviorInput = getElement<HTMLSelectElement>('returnBehaviorInput');
const historyLimitInput = getElement<HTMLInputElement>('historyLimitInput');
const cleanedOutput = getElement<HTMLDivElement>('cleanedOutput');
const historyList = getElement<HTMLDivElement>('historyList');

recordButton.addEventListener('click', () => {
  void toggleRecording();
});

cancelButton.addEventListener('click', () => {
  cancelRecording();
});

copyButton.addEventListener('click', () => {
  void copyCleanedText();
});

saveSettingsButton.addEventListener('click', () => {
  void saveCurrentSettings();
});

window.wisper.onToggleFromShortcut(() => {
  void toggleRecording();
});

window.wisper.onCancelFromOverlay(() => {
  if (state === 'recording') {
    cancelRecording();
  }
});

window.wisper.onSettingsChanged((settings) => {
  applySettings(settings);
  settingsMessage.textContent = 'Settings updated from tray.';
});

void loadSettings();

async function toggleRecording(): Promise<void> {
  if (state === 'recording') {
    stopRecording();
    return;
  }

  if (state === 'processing') {
    return;
  }

  await startRecording();
}

async function startRecording(): Promise<void> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = [];
    shouldProcessRecording = true;
    activeMimeType = preferredMimeType();
    recorder = activeMimeType ? new MediaRecorder(stream, { mimeType: activeMimeType }) : new MediaRecorder(stream);

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    });

    recorder.addEventListener('stop', () => {
      stream.getTracks().forEach((track) => track.stop());

      if (shouldProcessRecording) {
        void processRecording();
      }
    });

    recorder.start();
    recordingStartedAt = Date.now();
    timerHandle = window.setInterval(updateTimer, 250);
    setState('recording', 'Recording...');
  } catch (error) {
    setError(error);
  }
}

function stopRecording(): void {
  if (!recorder || recorder.state === 'inactive') {
    return;
  }

  setState('processing', 'Processing audio...');
  recorder.stop();
  window.clearInterval(timerHandle);
}

function cancelRecording(): void {
  shouldProcessRecording = false;

  if (recorder && recorder.state !== 'inactive') {
    recorder.stop();
  }

  chunks = [];
  window.clearInterval(timerHandle);
  timerLabel.textContent = '00:00';
  setState('idle', 'Recording canceled.');
}

async function processRecording(): Promise<void> {
  try {
    const audioBlob = new Blob(chunks, { type: activeMimeType || 'audio/webm' });
    const audioBuffer = await audioBlob.arrayBuffer();

    const result = await window.wisper.processDictation({
      apiKey: apiKeyInput.value,
      audioBuffer,
      mimeType: audioBlob.type,
      transcriptionModel: transcriptionModelInput.value.trim() || 'whisper-1',
      cleanupModel: cleanupModelInput.value.trim() || 'gpt-5.4-mini'
    });

    cleanedOutput.textContent = result.cleanedText;
    const delivery = await window.wisper.deliverText(result.cleanedText, returnBehaviorInput.value === 'autoPaste' ? 'autoPaste' : 'copy');
    await window.wisper.recordHistory(result.cleanedText, delivery);
    await loadHistory();
    setState('done', delivery.message);
  } catch (error) {
    setError(error);
  }
}

async function loadSettings(): Promise<void> {
  try {
    const result = await window.wisper.getSettings();
    applySettings(result.settings);
    shortcutLabel.textContent = result.shortcutRegistered
      ? `Shortcut: ${result.settings.shortcut}`
      : `Shortcut unavailable: ${result.settings.shortcut}`;
    await loadHistory();
  } catch (error) {
    settingsMessage.textContent = error instanceof Error ? error.message : 'Unable to load settings.';
  }
}

async function saveCurrentSettings(): Promise<void> {
  const previousHistoryLimit = currentHistoryLimit;
  saveSettingsButton.disabled = true;
  settingsMessage.textContent = 'Saving settings...';

  try {
    const result = await window.wisper.saveSettings(readSettingsFromForm());
    applySettings(result.settings);
    shortcutLabel.textContent = result.shortcutRegistered
      ? `Shortcut: ${result.settings.shortcut}`
      : `Shortcut unavailable: ${result.settings.shortcut}`;
    settingsMessage.textContent = 'Settings saved locally.';

    if (result.settings.historyLimit !== previousHistoryLimit) {
      await loadHistory();
    }
  } catch (error) {
    settingsMessage.textContent = error instanceof Error ? error.message : 'Unable to save settings.';
  } finally {
    saveSettingsButton.disabled = false;
  }
}

function applySettings(settings: AppSettings): void {
  apiKeyInput.value = settings.apiKey;
  transcriptionModelInput.value = settings.transcriptionModel;
  cleanupModelInput.value = settings.cleanupModel;
  shortcutInput.value = settings.shortcut;
  returnBehaviorInput.value = settings.returnBehavior;
  historyLimitInput.value = String(settings.historyLimit);
  currentHistoryLimit = settings.historyLimit;
}

function readSettingsFromForm(): AppSettings {
  return {
    apiKey: apiKeyInput.value.trim(),
    transcriptionModel: transcriptionModelInput.value.trim(),
    cleanupModel: cleanupModelInput.value.trim(),
    shortcut: shortcutInput.value.trim(),
    returnBehavior: returnBehaviorInput.value === 'autoPaste' ? 'autoPaste' : 'copy',
    historyLimit: clampHistoryLimit(historyLimitInput.value)
  };
}

async function copyCleanedText(): Promise<void> {
  const cleanedText = cleanedOutput.textContent?.trim() ?? '';

  if (!cleanedText || cleanedText === EMPTY_CLEANED_TEXT) {
    return;
  }

  await window.wisper.writeClipboard(cleanedText);
  message.textContent = 'Cleaned text copied again.';
}

async function loadHistory(): Promise<void> {
  try {
    renderHistory(await window.wisper.getHistory());
  } catch (error) {
    console.error(error);
    historyList.replaceChildren(historyEmpty('Unable to load recent entries.'));
  }
}

function renderHistory(entries: DictationHistoryEntry[]): void {
  if (!entries.length) {
    historyList.replaceChildren(historyEmpty('No saved entries yet.'));
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const entry of entries) {
    const item = document.createElement('article');
    item.className = 'history-item';

    const header = document.createElement('div');
    header.className = 'history-item-header';

    const date = document.createElement('time');
    date.dateTime = entry.createdAt;
    date.textContent = formatHistoryDate(entry.createdAt);

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.textContent = 'Copy';
    copyButton.addEventListener('click', () => {
      void copyHistoryText(entry.cleanedText);
    });

    const text = document.createElement('p');
    text.className = 'history-text';
    text.textContent = entry.cleanedText;

    header.append(date, copyButton);
    item.append(header, text);
    fragment.append(item);
  }

  historyList.replaceChildren(fragment);
}

function historyEmpty(text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = 'history-empty';
  element.textContent = text;

  return element;
}

async function copyHistoryText(text: string): Promise<void> {
  await window.wisper.writeClipboard(text);
  message.textContent = 'History entry copied.';
}

function formatHistoryDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

function preferredMimeType(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function setState(nextState: RecorderState, nextMessage: string): void {
  state = nextState;
  statusElement?.setAttribute('data-state', nextState);
  statusLabel.textContent = labelForState(nextState);
  message.textContent = nextMessage;
  recordButton.textContent = nextState === 'recording' ? 'Stop Recording' : 'Start Recording';
  recordButton.disabled = nextState === 'processing';
  cancelButton.disabled = nextState !== 'recording';
  const cleanedText = cleanedOutput.textContent?.trim() ?? '';
  copyButton.disabled = !cleanedText || cleanedText === EMPTY_CLEANED_TEXT;

  if (nextState !== 'recording') {
    window.clearInterval(timerHandle);
  }

  window.wisper.updateOverlay({
    state: nextState,
    label: labelForState(nextState),
    message: nextMessage,
    timer: timerLabel.textContent ?? '00:00',
    canCancel: nextState === 'recording'
  });
}

function setError(error: unknown): void {
  console.error(error);
  setState('error', error instanceof Error ? error.message : 'Something went wrong.');
}

function labelForState(currentState: RecorderState): string {
  const labels: Record<RecorderState, string> = {
    idle: 'Idle',
    recording: 'Recording',
    processing: 'Processing',
    done: 'Done',
    error: 'Needs attention'
  };

  return labels[currentState];
}

function updateTimer(): void {
  const elapsedSeconds = Math.floor((Date.now() - recordingStartedAt) / 1000);
  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const seconds = String(elapsedSeconds % 60).padStart(2, '0');
  timerLabel.textContent = `${minutes}:${seconds}`;

  window.wisper.updateOverlay({
    state,
    label: labelForState(state),
    message: state === 'recording' ? 'Recording...' : (message.textContent ?? ''),
    timer: timerLabel.textContent,
    canCancel: state === 'recording'
  });
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);

  if (!element) {
    throw new Error(`Missing element #${id}`);
  }

  return element as T;
}
