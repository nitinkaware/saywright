import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OverlayCard } from './views/Overlay/OverlayCard';

const root = document.querySelector<HTMLDivElement>('#overlay');

if (!root) {
  throw new Error('Overlay root is missing.');
}

createRoot(root).render(
  <StrictMode>
    <OverlayCard />
  </StrictMode>
);
