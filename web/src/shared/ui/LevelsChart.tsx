import { Column } from '@ant-design/charts';
import type { ConteoNivel } from '@/shared/api/types';
import { RISK_LEVELS, risk } from '@/theme/tokens';

/** Gráfico de barras por nivel. La misma información está disponible en texto (Statistic/tabla) junto al gráfico. */
export default function LevelsChart({ series }: { series: { serie: string; conteo: ConteoNivel }[] }) {
  const data = series.flatMap((s) =>
    RISK_LEVELS.map((n) => ({ nivel: risk[n].label, serie: s.serie, valor: s.conteo[n] })),
  );
  return (
    <Column
      data={data}
      xField="nivel"
      yField="valor"
      colorField="serie"
      group
      height={260}
      axis={{ y: { title: 'Cantidad' } }}
      scale={{ color: { range: series.length > 1 ? ['#8C8C8C', '#123B5D'] : ['#123B5D'] } }}
      label={{ text: 'valor', position: 'top', style: { fontSize: 11 } }}
      legend={series.length > 1 ? { position: 'top' } : false}
      animate={false}
    />
  );
}
