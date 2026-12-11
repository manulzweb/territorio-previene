import { Alert } from 'antd';
import type { ReactNode } from 'react';
import type { RiskLevel } from '@/lib/api/types';
import { Button as CivicButton, type ButtonProps } from '@/ui/Button';
import { RiskBadge } from '@/ui/RiskBadge';
import { LoadingState } from '@/ui/states';

export function Button({ variant = 'primary', ...props }: ButtonProps) {
  return <CivicButton variant={variant} {...props} />;
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warning' | 'error' | 'success';
  children: ReactNode;
}) {
  return <Alert type={tone} title={children} role={tone === 'error' ? 'alert' : 'status'} showIcon />;
}

export function ErrorNotice({ error }: { error: unknown }) {
  return (
    <Notice tone="error">
      {error instanceof Error ? error.message : 'No se pudo completar la operación.'}
    </Notice>
  );
}

export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return <LoadingState label={label} />;
}

export function LevelBadge({ level }: { level?: RiskLevel | null }) {
  return level ? <RiskBadge level={level} /> : null;
}
