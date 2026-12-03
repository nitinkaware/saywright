import clsx from 'clsx';
import type { ReactNode } from 'react';
import './Group.css';

interface GroupProps {
  title?: string;
  footer?: ReactNode;
  actions?: ReactNode;
  tone?: 'warning';
  className?: string;
  children: ReactNode;
}

export function Group({ title, footer, actions, tone, className, children }: GroupProps) {
  return (
    <section className={clsx('group', tone && `group--${tone}`, className)}>
      {(title || actions) && (
        <header className="group__header">
          {title && <h2>{title}</h2>}
          {actions && <div className="group__actions">{actions}</div>}
        </header>
      )}
      <div className="group__body">{children}</div>
      {footer && <div className="group__footer">{footer}</div>}
    </section>
  );
}

interface RowProps {
  label: ReactNode;
  description?: ReactNode;
  control: ReactNode;
  htmlFor?: string;
  leading?: ReactNode;
  stacked?: boolean;
  className?: string;
}

export function Row({ label, description, control, htmlFor, leading, stacked, className }: RowProps) {
  const Label = htmlFor ? 'label' : 'div';

  return (
    <div className={clsx('group-row', stacked && 'group-row--stacked', className)}>
      <div className="group-row__main">
        {leading}
        <div className="group-row__info">
          <Label className="group-row__label" htmlFor={htmlFor}>{label}</Label>
          {description && <div className="group-row__description">{description}</div>}
        </div>
      </div>
      <div className="group-row__control">{control}</div>
    </div>
  );
}
