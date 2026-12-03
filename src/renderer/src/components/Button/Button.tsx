import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import './Button.css';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'plain' | 'destructive';
  size?: 'regular' | 'small';
  icon?: LucideIcon;
}

export function Button({
  variant = 'secondary',
  size = 'regular',
  icon: Icon,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={clsx('button', `button--${variant}`, size === 'small' && 'button--small', className)} {...props}>
      {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </button>
  );
}
