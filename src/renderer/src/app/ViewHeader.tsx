import type { ReactNode } from 'react';

export function ViewHeader({ title, accessory }: { title: string; accessory?: ReactNode }) {
  return (
    <header className="view-header">
      <h1 id="view-title">{title}</h1>
      {accessory && <div className="view-header__accessory">{accessory}</div>}
    </header>
  );
}
