import { RISK_LEVELS } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL, MEASURE_LABEL } from '@/lib/labels';
import { HAZARD_HEX, RISK_HEX } from '@/lib/tokens';
import styles from './Map.module.css';
import { MAP_INTERVENTION_COLOR } from './palette';

export function Legend({
  showHazards = true,
  showRisk = true,
  plan = false,
}: {
  showHazards?: boolean;
  showRisk?: boolean;
  plan?: boolean;
}) {
  return (
    <div className={styles.legend}>
      {showRisk && (
        <section>
          <p className={styles.legendTitle}>Nivel de riesgo</p>
          <ul>
            {RISK_LEVELS.map((level) => (
              <li key={level}>
                <span
                  className={styles.riskDot}
                  data-level={level}
                  style={{ backgroundColor: RISK_HEX[level] }}
                  aria-hidden
                />
                {LEVEL_LABEL[level]}
              </li>
            ))}
          </ul>
        </section>
      )}
      {showHazards && (
        <section>
          <p className={styles.legendTitle}>Amenaza · Contorno discontinuo</p>
          <ul>
            {(Object.keys(HAZARD_HEX) as (keyof typeof HAZARD_HEX)[]).map((hazard) => (
              <li key={hazard}>
                <span className={styles.hazardLine} style={{ borderColor: HAZARD_HEX[hazard] }} aria-hidden />
                {HAZARD_LABEL[hazard]}
              </li>
            ))}
          </ul>
        </section>
      )}
      {plan && (
        <section>
          <p className={styles.legendTitle}>Intervención · Plan de prevención</p>
          <ul>
            {(Object.keys(MAP_INTERVENTION_COLOR) as (keyof typeof MAP_INTERVENTION_COLOR)[]).map(
              (measure) => (
                <li key={measure}>
                  <span
                    className={styles.measureDot}
                    style={{ backgroundColor: MAP_INTERVENTION_COLOR[measure] }}
                    aria-hidden
                  />
                  {MEASURE_LABEL[measure]}
                </li>
              ),
            )}
          </ul>
          <p>Contorno más grueso en las zonas de mayor prioridad.</p>
        </section>
      )}
      {!showRisk && !showHazards && !plan && <p>Activa una capa para ver sus símbolos.</p>}
    </div>
  );
}
