import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  InfoCircleFilled,
  WarningFilled,
} from '@ant-design/icons';
import { Tag } from 'antd';
import type { ReactNode } from 'react';
import { risk, type RiskLevel } from '@/theme/tokens';
import styles from './RiskBadge.module.css';

const ICONS: Record<RiskLevel, ReactNode> = {
  bajo: <CheckCircleFilled aria-hidden />,
  medio: <InfoCircleFilled aria-hidden />,
  alto: <WarningFilled aria-hidden />,
  critico: <ExclamationCircleFilled aria-hidden />,
};

/** El nivel se comunica con texto + icono de forma distinta + color (nunca solo color). */
export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const t = risk[level];
  return (
    <Tag
      icon={ICONS[level]}
      className={styles.badge}
      style={{ background: t.fill, color: t.onFill, borderColor: level === 'medio' ? '#1F2937' : t.fill }}
      variant="solid"
    >
      {t.label}
      {score !== undefined ? ` · ${score.toLocaleString('es-CO', { maximumFractionDigits: 1 })}` : ''}
    </Tag>
  );
}
