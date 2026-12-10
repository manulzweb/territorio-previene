import { Button as AntButton, type ButtonProps as AntButtonProps } from 'antd';
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const types = {
  primary: 'primary',
  secondary: 'default',
  ghost: 'text',
  danger: 'default',
} satisfies Record<Variant, AntButtonProps['type']>;

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  loading,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <AntButton
      {...rest}
      type={types[variant]}
      htmlType={type}
      danger={variant === 'danger'}
      size={size === 'sm' ? 'small' : 'middle'}
      loading={loading}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    />
  );
}
