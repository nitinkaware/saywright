import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import './EmptyState.css';

export function EmptyState({ icon: Icon, title, children }: {
  icon?: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={Icon ? "empty-state empty-state--illustrated" : "empty-state"}>
      {Icon && <Icon size={22} strokeWidth={1.75} aria-hidden="true" />}
      <p className="empty-state__title">{title}</p>
      {children && <div className="empty-state__detail">{children}</div>}
    </div>
  );
}
