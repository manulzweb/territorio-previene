import type { Provenance } from '@/lib/api/types';
import { PROVENANCE_LABEL } from '@/lib/labels';
import { cx } from './cx';

const TONE: Record<Provenance, string> = {
  synthetic_challenge: 'border-ink-500 text-ink-200',
  open_external: 'border-sky-400/40 text-sky-200',
  calculated: 'border-accent-500/50 text-accent-300',
  projected_scenario: 'border-violet-400/50 text-violet-200',
  notification_simulation: 'border-amber-400/50 text-amber-200',
};

/** Data origin label (RF provenance): every figure says where it comes from. */
export function ProvenanceTag({
  provenance,
  methodId,
  className,
}: {
  provenance: Provenance;
  methodId?: string;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded border whitespace-nowrap px-1.5 py-0.5 font-mono text-[10px] tracking-wide uppercase',
        TONE[provenance],
        className,
      )}
    >
      {PROVENANCE_LABEL[provenance]}
      {methodId && <span className="text-ink-400">· {methodId}</span>}
    </span>
  );
}
