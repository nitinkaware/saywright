import clsx from 'clsx';
import { ChevronsUpDown, Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps, type FocusEventHandler } from 'react';
import { IconButton } from '../IconButton/IconButton';
import './Field.css';

export function Field({ className, ...props }: ComponentProps<'input'>) {
  return <input className={clsx('field', className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={clsx('field', 'field--textarea', className)} {...props} />;
}

export function SelectField({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <div className={clsx('field-select', className)}>
      <select className="field" {...props}>{children}</select>
      <ChevronsUpDown size={13} strokeWidth={1.75} aria-hidden="true" />
    </div>
  );
}

interface PasswordFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'onBlur'> {
  onBlur?: FocusEventHandler<HTMLDivElement>;
}

export function PasswordField({ className, onBlur, ...props }: PasswordFieldProps) {
  const [revealed, setRevealed] = useState(false);

  return (
    <div
      className={clsx('password-field', className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setRevealed(false);
          onBlur?.(event);
        }
      }}
    >
      <Field {...props} type={revealed ? 'text' : 'password'} autoComplete="off" spellCheck={false} />
      <IconButton
        icon={revealed ? EyeOff : Eye}
        aria-label={revealed ? 'Hide key' : 'Show key'}
        disabled={props.disabled || !props.value}
        onClick={() => setRevealed(!revealed)}
      />
    </div>
  );
}
