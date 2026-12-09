import { RISK_LEVELS, risk, mapColors, hazard } from '@/theme/tokens';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import styles from './Legend.module.css';
import { useMapUi } from './store';

export function Legend() {
  const v = useMapUi((s) => s.visibility);
  return (
    <section className={styles.legend} aria-label="Leyenda del mapa">
      <h2 className={styles.title}>Leyenda</h2>
      {v.propertyRisk && (
        <ul className={styles.list}>
          {RISK_LEVELS.map((l) => (
            <li key={l} className={styles.item}>
              <RiskBadge level={l} />
              <span className={styles.hint}>{l === 'critico' ? 'borde oscuro' : ''}</span>
            </li>
          ))}
        </ul>
      )}
      <ul className={styles.list}>
        {v.threatZones &&
          Object.values(hazard).map((h) => (
            <li key={h.label} className={styles.item}>
              <span
                className={styles.swatch}
                style={{ borderColor: h.color, background: `${h.color}24` }}
                aria-hidden
              />
              {h.label}
            </li>
          ))}
        {v.waterways && (
          <li className={styles.item}>
            <span className={styles.line} style={{ background: mapColors.waterway }} aria-hidden />
            Cauce
          </li>
        )}
        {v.newConstruction && (
          <li className={styles.item}>
            <span className={styles.ring} style={{ borderColor: mapColors.newConstruction }} aria-hidden />
            Construcción nueva sin visita
          </li>
        )}
        {v.inspections && (
          <li className={styles.item}>
            <span className={styles.ring} style={{ borderColor: mapColors.inspection }} aria-hidden />
            Visita
          </li>
        )}
        {v.rainStations && (
          <li className={styles.item}>
            <span className={styles.dot} style={{ background: mapColors.rainStation }} aria-hidden />
            Estación de lluvia
          </li>
        )}
        {v.historicalEvents && (
          <li className={styles.item}>
            <span className={styles.dot} style={{ background: mapColors.historicalEvent }} aria-hidden />
            Evento histórico
          </li>
        )}
      </ul>
      <p className={styles.hint}>Nivel de riesgo: {RISK_LEVELS.map((l) => risk[l].label).join(' · ')}.</p>
    </section>
  );
}
