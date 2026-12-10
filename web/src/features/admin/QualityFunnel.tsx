import { formatInt } from '@/config/format';
import type { QualityReport } from '@/lib/api/types';
import styles from './Operations.module.css';

/** Plain-language text per quality step (the server sends the technical rule). Keyed by `step.name`. */
const PLAIN: Record<string, { title: string; text: string }> = {
  Recepción: { title: 'Viviendas recibidas', text: 'Filas leídas del archivo de inmuebles.' },
  Duplicados: { title: 'Repetidas', text: 'Venían dos veces: se dejó la copia más completa.' },
  'Coordenadas invertidas': {
    title: 'Ubicación corregida',
    text: 'La latitud y la longitud venían al revés y se pusieron en su lugar.',
  },
  'Barrios normalizados': {
    title: 'Nombre de barrio corregido',
    text: 'El mismo barrio venía escrito distinto (por ejemplo, en mayúsculas).',
  },
  'Vacíos tratados': {
    title: 'Datos que faltaban',
    text: 'Material o estado de la vivienda en blanco: se marcan «Sin dato» para verificarlos en campo.',
  },
  'Construcciones 2026': {
    title: 'Construcciones nuevas',
    text: 'Viviendas construidas este año que aún no tienen visita.',
  },
  'Validación final': {
    title: 'Revisión final',
    text: 'Cada vivienda está en una zona conocida y sus personas cuadran con sus hogares.',
  },
};

/** What the automatic data review fixed, step by step, in plain words (no record ids). */
export function QualityFunnel({ report }: { report: QualityReport }) {
  const steps = report.steps ?? [];
  return (
    <ol className={styles.funnel} aria-label="Qué se revisó en los datos">
      {steps.map((step) => {
        const plain = step.name ? PLAIN[step.name] : undefined;
        return (
          <li key={step.step}>
            <div>
              <p>
                <strong>{plain?.title ?? step.name}</strong>
              </p>
              <p className={styles.muted}>{plain?.text ?? step.rule}</p>
            </div>
            <div className={styles.count}>
              <p>
                <strong>{formatInt(step.affected)}</strong> {step.affected === 1 ? 'vivienda' : 'viviendas'}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
