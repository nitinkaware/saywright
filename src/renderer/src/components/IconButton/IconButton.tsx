import clsx from 'clsx';
import { Button, type ButtonProps } from '../Button/Button';
import './IconButton.css';

interface IconButtonProps extends Omit<ButtonProps, 'children' | 'size'> {
  'aria-label': string;
  icon: NonNullable<ButtonProps['icon']>;
}

export function IconButton({ className, title, variant = 'plain', ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      variant={variant}
      title={title ?? props['aria-label']}
      className={clsx('icon-button', className)}
    />
  );
}
