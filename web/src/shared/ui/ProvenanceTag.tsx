import { Tag, Tooltip } from 'antd';
import type { Procedencia } from '@/shared/api/types';

const META: Record<
  Procedencia | 'escenario_simulado' | 'fixture',
  { label: string; hint: string; color: string }
> = {
  sintetico_reto: {
    label: 'Sintético del reto',
    hint: 'Dato sintético entregado por el reto; no representa información real.',
    color: 'default',
  },
  abierto_externo: { label: 'Dato abierto externo', hint: 'Fuente abierta externa citada.', color: 'blue' },
  calculado: {
    label: 'Resultado calculado',
    hint: 'Calculado por el Risk Engine del backend.',
    color: 'geekblue',
  },
  escenario_proyectado: {
    label: 'Escenario proyectado',
    hint: 'Proyección bajo supuestos declarados; no es una medición.',
    color: 'purple',
  },
  simulacion_notificacion: {
    label: 'Simulación de notificación',
    hint: 'Mensaje simulado: no se envió a ninguna persona.',
    color: 'orange',
  },
  escenario_simulado: {
    label: 'Escenario simulado',
    hint: 'What-if hipotético calculado por el backend; no se guarda.',
    color: 'purple',
  },
  fixture: {
    label: 'Fixture de desarrollo',
    hint: 'Datos de prueba derivados del sample; no son resultados oficiales.',
    color: 'magenta',
  },
};

export function ProvenanceTag({ kind }: { kind: keyof typeof META }) {
  const m = META[kind];
  return (
    <Tooltip title={m.hint}>
      <Tag color={m.color} variant="outlined">
        {m.label}
      </Tag>
    </Tooltip>
  );
}
