import type { ComponentProps } from 'react';
import './Switch.css';

export function Switch(props: Omit<ComponentProps<'input'>, 'type' | 'role' | 'className'>) {
  return <input {...props} className="switch" type="checkbox" role="switch" />;
}
