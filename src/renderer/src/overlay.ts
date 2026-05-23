import './overlay.css';
import type { OverlayState } from '../../shared/overlay';

const root = document.querySelector<HTMLDivElement>('#overlay');

if (!root) {
  throw new Error('Overlay root is missing.');
}

root.innerHTML = `
  <section class="overlay-card" data-state="idle">
    <div class="state-row">
      <span class="state-dot"></span>
      <div class="state-copy">
        <strong id="overlayLabel">Idle</strong>
        <span id="overlayMessage">Ready</span>
      </div>
      <span id="overlayTimer">00:00</span>
    </div>
    <div class="overlay-actions">
      <button id="overlayCancelButton" type="button" disabled>Cancel</button>
    </div>
  </section>
`;

const card = document.querySelector<HTMLElement>('.overlay-card');
const label = getElement<HTMLElement>('overlayLabel');
const message = getElement<HTMLElement>('overlayMessage');
const timer = getElement<HTMLElement>('overlayTimer');
const cancelButton = getElement<HTMLButtonElement>('overlayCancelButton');

cancelButton.addEventListener('click', () => {
  window.wisper.cancelFromOverlay();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') {
    return;
  }

  if (!cancelButton.disabled) {
    window.wisper.cancelFromOverlay();
    return;
  }

  window.wisper.hideOverlay();
});

window.wisper.onOverlayState((state) => {
  renderOverlayState(state);
});

function renderOverlayState(state: OverlayState): void {
  card?.setAttribute('data-state', state.state);
  label.textContent = state.label;
  message.textContent = state.message;
  timer.textContent = state.timer;
  cancelButton.disabled = !state.canCancel;
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);

  if (!element) {
    throw new Error(`Missing element #${id}`);
  }

  return element as T;
}
