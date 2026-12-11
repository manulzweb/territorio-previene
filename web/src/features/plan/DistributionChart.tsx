import { useId } from 'react';
import { formatInt } from '@/config/format';
import { RISK_LEVELS } from '@/lib/api/types';
import styles from './Planning.module.css';

type Row = { label: string; color: string; actual: number; projected?: number | undefined };

const W = 480;
const H = 224;
const PAD = { top: 28, right: 8, bottom: 32, left: 8 };
const BASE = H - PAD.bottom;
const PLOT_H = BASE - PAD.top;

/** Round up to a 1/2/5 step so the baseline and the top grid line read cleanly. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** Top corners rounded, bottom square: reads as a column rising from the baseline. */
function columnPath(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + radius}Q${x} ${y} ${x + radius} ${y}H${x + w - radius}Q${x + w} ${y} ${x + w} ${y + radius}V${y + h}Z`;
}

/**
 * Brand column chart. Hand-drawn SVG instead of a chart library: every bar gets its direct value label
 * (no tooltip needed), projected values use a hatch pattern so "before" and "after" never rely on hue alone.
 */
export default function DistributionChart({ rows }: { rows: Row[] }) {
  const uid = useId().replace(/:/g, '');
  const hasProjection = rows.some((row) => row.projected !== undefined);
  const max = niceMax(Math.max(1, ...rows.flatMap((row) => [row.actual, row.projected ?? 0])));
  const slot = (W - PAD.left - PAD.right) / rows.length;
  const barW = hasProjection ? Math.min(34, slot * 0.34) : Math.min(64, slot * 0.56);
  const gap = 4;
  const y = (value: number) => BASE - (value / max) * PLOT_H;
  const ticks = [0, 0.5, 1];

  return (
    <figure className={styles.chart} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} role="presentation" focusable="false" className={styles.chartSvg}>
        <defs>
          {rows.map((row, i) => (
            <pattern
              key={row.label}
              id={`${uid}-hatch-${i}`}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="6" height="6" fill="var(--civic-surface)" />
              <rect width="2.4" height="6" fill={row.color} />
            </pattern>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(max * t)}
              y2={y(max * t)}
              className={t === 0 ? styles.chartBase : styles.chartGrid}
            />
            {t > 0 && (
              <text x={PAD.left} y={y(max * t) - 5} className={styles.chartTick}>
                {formatInt(max * t)}
              </text>
            )}
          </g>
        ))}
        {rows.map((row, i) => {
          const center = PAD.left + slot * i + slot / 2;
          const level = RISK_LEVELS[i];
          const bars = hasProjection
            ? [
                { value: row.actual, x: center - barW - gap / 2, projected: false },
                { value: row.projected ?? 0, x: center + gap / 2, projected: true },
              ]
            : [{ value: row.actual, x: center - barW / 2, projected: false }];
          return (
            <g key={row.label}>
              {bars.map((bar) => {
                const h = Math.max(bar.value > 0 ? 2 : 0, BASE - y(bar.value));
                return (
                  <g key={String(bar.projected)}>
                    <path
                      d={columnPath(bar.x, BASE - h, barW, h, 7)}
                      fill={bar.projected ? `url(#${uid}-hatch-${i})` : row.color}
                      stroke={bar.projected ? row.color : 'none'}
                      strokeWidth={bar.projected ? 1.5 : 0}
                    />
                    <text x={bar.x + barW / 2} y={BASE - h - 7} className={styles.chartValue}>
                      {formatInt(bar.value)}
                    </text>
                  </g>
                );
              })}
              <text x={center} y={H - 9} className={styles.chartLabel} data-level={level}>
                {row.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hasProjection && (
        <figcaption className={styles.chartKey}>
          <span>
            <i className={styles.keySolid} /> Antes
          </span>
          <span>
            <i className={styles.keyHatch} /> Proyección
          </span>
        </figcaption>
      )}
    </figure>
  );
}
