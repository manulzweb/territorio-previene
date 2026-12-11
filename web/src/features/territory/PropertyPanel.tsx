import { SHOW_PEOPLE } from '@/config/privacy';
import { Alert, Button, Drawer, Grid, Tag } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { formatFactor, formatInt, formatScore } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { PropertyDetail } from '@/lib/api/types';
import {
  COMPONENT_LABEL,
  FLAG_LABEL,
  HAZARD_LABEL,
  NATURE_LABEL,
  SOURCE_COLUMN_LABEL,
  VARIABLE_LABEL,
  label,
} from '@/lib/labels';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary } from '@/ui/states';
import styles from './PropertyPanel.module.css';

type Factors = {
  hazard: number;
  physicalVulnerability: number;
  socialVulnerability: number;
  exposure: number;
};
const NEUTRAL: Factors = { hazard: 1, physicalVulnerability: 1, socialVulnerability: 1, exposure: 1 };

/** Presets mirror the plan's declared assumptions (SDD-10): coefficients are hypotheses, not measurements. */
const PRESETS: { id: string; label: string; detail: string; factors: Partial<Factors> }[] = [
  { id: 'mitigate', label: 'Obra de mitigación', detail: 'Reduce el peligro 40 %', factors: { hazard: 0.6 } },
  {
    id: 'retrofit',
    label: 'Mejoramiento estructural',
    detail: 'Reduce el daño 50 %',
    factors: { physicalVulnerability: 0.5 },
  },
  {
    id: 'both',
    label: 'Mitigación + mejoramiento',
    detail: 'Las dos medidas juntas',
    factors: { hazard: 0.6, physicalVulnerability: 0.5 },
  },
  { id: 'relocate', label: 'Reubicación', detail: 'La familia se muda', factors: { exposure: 0 } },
];

function ComponentBars({
  components,
  after,
}: {
  components: PropertyDetail['components'];
  after?: PropertyDetail['components'] | undefined;
}) {
  return (
    <ul className={styles.bars}>
      {(Object.keys(COMPONENT_LABEL) as (keyof PropertyDetail['components'])[]).map((k) => {
        const v = components[k];
        const a = after?.[k];
        return (
          <li key={k}>
            <div className={styles.spread}>
              <span className={styles.muted}>{COMPONENT_LABEL[k]}</span>
              <span className={styles.numeric}>
                {formatFactor(v)}
                {a !== undefined && a !== v && <span className={styles.action}> → {formatFactor(a)}</span>}
              </span>
            </div>
            <div className={styles.bar}>
              <div className={styles.barValue} style={{ width: `${Math.min(v, 1) * 100}%` }} />
              {a !== undefined && a !== v && (
                <div className={styles.barProjected} style={{ width: `${Math.min(a, 1) * 100}%` }} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Contributions({ items }: { items: PropertyDetail['contributions'] }) {
  const sorted = [...items].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).slice(0, 8);
  const max = Math.max(...sorted.map((c) => Math.abs(c.contribution)), 1);
  return (
    <ul className={styles.bars} aria-label="Aporte de cada variable al puntaje">
      {sorted.map((c) => (
        <li key={c.variable} className={styles.contribution}>
          <span className={styles.contributionName}>{label(VARIABLE_LABEL, c.variable)}</span>
          <span className={styles.contributionValue}>
            <span className={styles.contributionTrack}>
              <span
                className={styles.contributionBar}
                data-negative={c.contribution < 0 || undefined}
                style={{ width: `${(Math.abs(c.contribution) / max) * 100}%` }}
              />
            </span>
            <span className={styles.contributionNumber}>
              {c.contribution >= 0 ? '+' : '−'}
              {formatScore(Math.abs(c.contribution))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function WhatIf({ detail }: { detail: PropertyDetail }) {
  const [factors, setFactors] = useState<Factors>(NEUTRAL);
  const sim = useMutation({
    mutationFn: async (f: Factors) =>
      unwrap(
        await api.POST('/properties/{propertyId}/simulation', {
          params: { path: { propertyId: detail.propertyId } },
          body: { factors: f },
        }),
      ),
  });
  const run = (f: Factors) => {
    setFactors(f);
    sim.mutate(f);
  };
  const r = sim.data;
  return (
    <section aria-label="Qué pasa si se interviene" className={styles.section}>
      <div className={styles.spread}>
        <h3 className={styles.heading}>¿Qué pasa si se interviene?</h3>
        <span className={styles.caption}>Solo es una prueba: no se guarda</span>
      </div>
      <div className={styles.presets}>
        {PRESETS.map((p) => (
          <Button key={p.id} onClick={() => run({ ...NEUTRAL, ...p.factors })} className={styles.preset}>
            <span className={styles.presetTitle}>{p.label}</span>
            <span className={styles.caption}>{p.detail}</span>
          </Button>
        ))}
      </div>
      <details className={styles.details}>
        <summary className={styles.summary}>Ajuste fino (avanzado)</summary>
        <div className={styles.controlGroup}>
          {(Object.keys(NEUTRAL) as (keyof Factors)[]).map((k) => (
            <label key={k} className={styles.rangeLabel}>
              <span className={styles.spread}>
                {COMPONENT_LABEL[k]}
                <span className={styles.numeric}>× {formatFactor(factors[k])}</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={factors[k]}
                className={styles.range}
                onChange={(e) => setFactors({ ...factors, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <Button type="primary" block loading={sim.isPending} onClick={() => sim.mutate(factors)}>
            Simular con estos valores
          </Button>
        </div>
      </details>
      {sim.error && <Alert type="error" title={sim.error.message} showIcon />}
      {r && (
        <div data-testid="property-sim-result" className={styles.scenario} aria-live="polite">
          <div className={styles.spread}>
            <span className={styles.heading}>Escenario simulado</span>
            <ProvenanceTag provenance="projected_scenario" />
          </div>
          <div className={styles.compare}>
            <div className={styles.compareScore}>
              <p className={styles.comparisonNumber}>{formatScore(r.scoreBefore)}</p>
              <RiskBadge level={r.levelBefore} />
            </div>
            <span className={styles.muted} aria-hidden>
              →
            </span>
            <div className={styles.compareScore}>
              <p className={styles.comparisonNumber}>{formatScore(r.scoreAfter)}</p>
              <RiskBadge level={r.levelAfter} />
            </div>
            <p className={styles.compareNote}>
              {r.levelBefore === r.levelAfter
                ? 'El nivel no cambia con esta medida.'
                : 'La medida baja el nivel de riesgo.'}
            </p>
          </div>
          {factors.exposure === 0 && (
            <p className={styles.caption}>
              Reubicar baja la exposición; el riesgo físico del sitio original persiste.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** Property sheet: score, level, components, contributions and input variables, all from the engine. */
export function PropertyPanel({
  propertyId,
  total,
  canSimulate,
  onClose,
}: {
  propertyId: string | undefined;
  total: number;
  canSimulate: boolean;
  onClose: () => void;
}) {
  const [previousProperty, setPreviousProperty] = useState(propertyId);
  const { md } = Grid.useBreakpoint();
  const titleRef = useRef<HTMLHeadingElement>(null);
  if (propertyId && propertyId !== previousProperty) setPreviousProperty(propertyId);
  const shownProperty = propertyId ?? previousProperty;

  return (
    <Drawer
      open={Boolean(propertyId)}
      destroyOnHidden
      title={
        shownProperty && (
          <h2 ref={titleRef} tabIndex={-1} className={styles.drawerTitle}>
            Ficha del inmueble {shownProperty}
          </h2>
        )
      }
      onClose={onClose}
      afterOpenChange={(open) => {
        if (open) titleRef.current?.focus({ preventScroll: true });
        else setPreviousProperty(undefined);
      }}
      placement={md ? 'right' : 'bottom'}
      size={md ? 'min(400px, 42vw)' : 'min(58dvh, 32rem)'}
      classNames={{ section: styles.glassSheet }}
      styles={{
        body: { padding: 0 },
        mask: { background: md ? 'rgb(11 46 58 / 0.035)' : 'rgb(11 46 58 / 0.12)' },
      }}
    >
      {shownProperty && (
        <PropertyDetails propertyId={shownProperty} total={total} canSimulate={canSimulate} />
      )}
    </Drawer>
  );
}

function PropertyDetails({
  propertyId,
  total,
  canSimulate,
}: {
  propertyId: string;
  total: number;
  canSimulate: boolean;
}) {
  const q = useQuery(queries.property(propertyId));
  return (
    <QueryBoundary query={q}>
      {(d) => (
        <div className={styles.body}>
          <div className={styles.scoreRow}>
            <div>
              <p className={styles.heading}>Puntaje</p>
              <p className={styles.score}>{formatScore(d.score)}</p>
              <p className={styles.caption}>
                Puesto <span className={styles.numeric}>{d.rank}</span> de {total} en riesgo
              </p>
            </div>
            <RiskBadge level={d.level} className={styles.leadBadge} />
          </div>
          <dl className={styles.propertyData}>
            <dt className={styles.muted}>Dirección aprox.</dt>
            <dd className={styles.readable}>{d.approxAddress}</dd>
            <dt className={styles.muted}>Barrio</dt>
            <dd className={styles.readable}>{d.neighborhood}</dd>
            <dt className={styles.muted}>Zona</dt>
            <dd>
              {d.zoneId} <span className={styles.muted}>· {HAZARD_LABEL[d.hazardType]}</span>
            </dd>
            {SHOW_PEOPLE && (
              <>
                <dt className={styles.muted}>Personas</dt>
                <dd className={styles.numeric}>
                  {formatInt(d.people)}
                  <span className={styles.muted}>
                    {' '}
                    ({d.childrenUnder5 ?? 0} &lt;5 · {d.olderAdults ?? 0} mayores ·{' '}
                    {d.peopleWithDisability ?? 0} disc.)
                  </span>
                </dd>
              </>
            )}
          </dl>
          {canSimulate && (
            <Link to="/planner/plan" search={{ zoneId: d.zoneId }} className={styles.link}>
              Ver el plan de esta zona
            </Link>
          )}
          {d.flags.length > 0 && (
            <div className={styles.flags}>
              {d.flags.map((f) => (
                <Tag key={f}>{label(FLAG_LABEL, f)}</Tag>
              ))}
            </div>
          )}
          <section aria-label="Componentes del riesgo">
            <h3 className={styles.heading}>Componentes del riesgo</h3>
            <ComponentBars components={d.components} />
          </section>
          <section aria-label="Qué más subió el puntaje">
            <h3 className={styles.heading}>Qué explica el puntaje</h3>
            <Contributions items={d.contributions} />
          </section>
          {canSimulate && <WhatIf key={d.propertyId} detail={d} />}
          <details className={styles.details}>
            <summary className={styles.summary}>Variables de entrada ({d.variables.length})</summary>
            <table className={styles.variableTable}>
              <tbody>
                {d.variables.map((v) => (
                  <tr key={v.name} className={styles.variableRow}>
                    <td className={styles.muted}>{label(SOURCE_COLUMN_LABEL, v.name)}</td>
                    <td className={styles.readable}>{v.value}</td>
                    <td className={styles.nature} data-imputed={v.nature === 'imputed' || undefined}>
                      {NATURE_LABEL[v.nature]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      )}
    </QueryBoundary>
  );
}
