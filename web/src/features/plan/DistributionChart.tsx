import { Column } from '@ant-design/charts';
import { formatInt } from '@/config/format';
import { civic, provenanceColors } from '@/theme/tokens';
import styles from './Planning.module.css';

type Row = { label: string; color: string; actual: number; projected?: number | undefined };

export default function DistributionChart({ rows }: { rows: Row[] }) {
  const hasProjection = rows.some((row) => row.projected !== undefined);
  const data = rows.flatMap((row) => [
    { label: row.label, value: row.actual, series: 'Antes' },
    ...(row.projected === undefined
      ? []
      : [{ label: row.label, value: row.projected, series: 'Proyección' }]),
  ]);
  const config = {
    data,
    xField: 'label',
    yField: 'value',
    ...(hasProjection ? { group: true, colorField: 'series' } : { colorField: 'label' }),
    scale: {
      y: { domainMin: 0, nice: true },
      color: hasProjection
        ? { domain: ['Antes', 'Proyección'], range: [civic.muted, provenanceColors.projected_scenario] }
        : { domain: rows.map((row) => row.label), range: rows.map((row) => row.color) },
    },
    axis: {
      x: { title: false, labelAutoHide: false, labelAutoRotate: false },
      y: { title: false, labelFormatter: (value: number) => formatInt(value) },
    },
    legend: hasProjection ? { color: { position: 'bottom' } } : (false as const),
    tooltip: false as const,
    animate: false as const,
    autoFit: true,
    height: 206,
  };

  return (
    <div className={styles.chart} aria-hidden="true">
      <Column {...config} />
    </div>
  );
}
