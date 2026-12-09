import { RISK_LEVELS } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { HAZARD_HEX } from '@/lib/tokens';
import { cx } from '@/ui/cx';
import { riskDotClass } from '@/ui/RiskBadge';

export function Legend({ showHazards = true }: { showHazards?: boolean }) {
  return (
    <div className="space-y-3 text-xs text-ink-200">
      <div>
        <p className="eyebrow mb-1.5">Nivel de riesgo</p>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {RISK_LEVELS.map((l) => (
            <li key={l} className="flex items-center gap-2">
              <span
                className={cx('size-2', riskDotClass(l), l === 'critical' ? 'rotate-45' : 'rounded-full')}
                aria-hidden
              />
              {LEVEL_LABEL[l]}
            </li>
          ))}
        </ul>
      </div>
      {showHazards && (
        <div>
          <p className="eyebrow mb-1.5">Amenaza (contorno)</p>
          <ul className="space-y-1">
            {(Object.keys(HAZARD_HEX) as (keyof typeof HAZARD_HEX)[]).map((h) => (
              <li key={h} className="flex items-center gap-2">
                <span
                  className="h-0 w-4 border-t-2 border-dashed"
                  style={{ borderColor: HAZARD_HEX[h] }}
                  aria-hidden
                />
                {HAZARD_LABEL[h]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
