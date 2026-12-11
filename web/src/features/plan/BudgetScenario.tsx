import { useState } from 'react';
import { formatCop, formatInt } from '@/config/format';
import type { PlanZone } from '@/lib/api/types';
import { MeasureTag } from './MeasureTag';
import { PlanningSection } from './PlanningSection';
import styles from './BudgetScenario.module.css';

export function BudgetScenario({ zones }: { zones: PlanZone[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [budget, setBudget] = useState<number | null>(null);
  if (zones.length === 0) return null;

  const chosen = zones.filter((zone) => selected.includes(zone.zoneId));
  const cost = chosen.reduce((sum, zone) => sum + (zone.cost?.knownTotalCop ?? 0), 0);
  const missingCosts = chosen.filter((zone) => !zone.cost?.complete).length;
  const canProject = chosen.every((zone) => zone.target != null);
  const criticalLowered = chosen.reduce((sum, zone) => sum + (zone.target?.criticalLowered ?? 0), 0);

  function toggle(zoneId: string, checked: boolean) {
    setSelected((current) => (checked ? [...current, zoneId] : current.filter((id) => id !== zoneId)));
  }

  return (
    <PlanningSection title="Comparar zonas con un presupuesto">
      <div className={styles.scenario}>
        <p>Seleccione las zonas que quiere atender. Se aplican las medidas y supuestos del plan vigente.</p>
        <label className={styles.budget}>
          Presupuesto disponible (COP)
          <input
            type="number"
            min={0}
            step={1}
            value={budget ?? ''}
            onChange={(event) => {
              const amount = event.currentTarget.valueAsNumber;
              setBudget(Number.isSafeInteger(amount) && amount >= 0 ? amount : null);
            }}
          />
        </label>
        <div aria-live="polite" aria-atomic="true" className={styles.result}>
          {chosen.length === 0 ? (
            <p>Seleccione al menos una zona para ver el costo y la reducción proyectada.</p>
          ) : (
            <>
              <p>
                <strong>{formatCop(cost)}</strong> de costo {missingCosts ? 'conocido' : 'estimado'}
              </p>
              {canProject && (
                <p>
                  <strong>{formatInt(criticalLowered)}</strong> viviendas saldrían de riesgo crítico
                </p>
              )}
              {budget !== null && cost > budget && (
                <p>El costo conocido supera el presupuesto en {formatCop(cost - budget)}.</p>
              )}
              {budget !== null && cost <= budget && missingCosts === 0 && (
                <p>Quedarían {formatCop(budget - cost)} del presupuesto disponible.</p>
              )}
              {missingCosts > 0 && (
                <p>
                  Faltan costos en {formatInt(missingCosts)} zonas. Complete la estimación para saber si caben
                  en el presupuesto.
                </p>
              )}
            </>
          )}
        </div>
        <fieldset>
          <legend>Zonas a incluir</legend>
          <ul className={styles.zones}>
            {[...zones]
              .sort((a, b) => a.priority - b.priority)
              .map((zone) => (
                <li key={zone.zoneId}>
                  <label className={styles.zone}>
                    <input
                      type="checkbox"
                      checked={selected.includes(zone.zoneId)}
                      onChange={(event) => toggle(zone.zoneId, event.currentTarget.checked)}
                    />
                    <span>{zone.zoneName || zone.zoneId}</span>
                    <MeasureTag measure={zone.measure} />
                    <span className={styles.cost}>
                      {zone.cost ? formatCop(zone.cost.knownTotalCop) : 'Sin estimación'}
                      {zone.cost && !zone.cost.complete && ' (parcial)'}
                    </span>
                  </label>
                </li>
              ))}
          </ul>
        </fieldset>
      </div>
    </PlanningSection>
  );
}
