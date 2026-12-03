import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';

document.documentElement.dataset.platform = window.saywright.platform;

const root = document.querySelector<HTMLDivElement>('#app');

if (!root) {
  throw new Error('App root is missing.');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
