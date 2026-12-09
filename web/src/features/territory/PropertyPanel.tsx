import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { formatInt, formatScore } from '@/config/format';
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
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary } from '@/ui/states';

type Factors = {
  hazard: number;
  physicalVulnerability: number;
  socialVulnerability: number;
  exposure: number;
};
const NEUTRAL: Factors = { hazard: 1, physicalVulnerability: 1, socialVulnerability: 1, exposure: 1 };

/** Presets mirror the plan's declared assumptions (SDD-10): coefficients are hypotheses, not measurements. */
const PRESETS: { id: string; label: string; detail: string; factors: Partial<Factors> }[] = [
  { id: 'mitigate', label: 'Obra de mitigación', detail: 'Amenaza × 0,6', factors: { hazard: 0.6 } },
  {
    id: 'retrofit',
    label: 'Mejoramiento estructural',
    detail: 'Vuln. física × 0,5',
    factors: { physicalVulnerability: 0.5 },
  },
  {
    id: 'both',
    label: 'Mitigación + mejoramiento',
    detail: 'A × 0,6 · VF × 0,5',
    factors: { hazard: 0.6, physicalVulnerability: 0.5 },
  },
  { id: 'relocate', label: 'Reubicación', detail: 'Exposición = 0', factors: { exposure: 0 } },
];

function ComponentBars({
  components,
  after,
}: {
  components: PropertyDetail['components'];
  after?: PropertyDetail['components'] | undefined;
}) {
  return (
    <ul className="space-y-2.5">
      {(Object.keys(COMPONENT_LABEL) as (keyof PropertyDetail['components'])[]).map((k) => {
        const v = components[k];
        const a = after?.[k];
        return (
          <li key={k}>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-ink-300">{COMPONENT_LABEL[k]}</span>
              <span className="num font-mono text-ink-100">
                {v.toFixed(2)}
                {a !== undefined && a !== v && <span className="text-accent-300"> → {a.toFixed(2)}</span>}
              </span>
            </div>
            <div className="relative h-1.5 rounded-full bg-ink-800">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-ink-400"
                style={{ width: `${Math.min(v, 1) * 100}%` }}
              />
              {a !== undefined && a !== v && (
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-accent-400"
                  style={{ width: `${Math.min(a, 1) * 100}%` }}
                />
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
    <ul className="space-y-1.5" aria-label="Aporte de cada variable al puntaje">
      {sorted.map((c) => (
        <li key={c.variable} className="grid grid-cols-[1fr_7rem] items-center gap-3 text-xs">
          <span className="truncate text-ink-200">{label(VARIABLE_LABEL, c.variable)}</span>
          <span className="flex items-center gap-2">
            <span className="relative h-1.5 flex-1 rounded-full bg-ink-800">
              <span
                className={cx(
                  'absolute inset-y-0 rounded-full',
                  c.contribution >= 0 ? 'left-0 bg-risk-high' : 'right-0 bg-risk-low',
                )}
                style={{ width: `${(Math.abs(c.contribution) / max) * 100}%` }}
              />
            </span>
            <span
              className={cx(
                'num w-10 text-right font-mono',
                c.contribution >= 0 ? 'text-orange-200' : 'text-emerald-200',
              )}
            >
              {c.contribution >= 0 ? '+' : '−'}
              {Math.abs(c.contribution).toFixed(1)}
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
    <section aria-label="Simulación what-if" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="eyebrow">Simular medida (what-if)</h3>
        <span className="text-[11px] text-ink-400">Calcula el motor · no se guarda</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => run({ ...NEUTRAL, ...p.factors })}
            className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-left transition-colors hover:border-accent-500/60 hover:bg-ink-800"
          >
            <span className="block text-xs font-medium text-ink-100">{p.label}</span>
            <span className="block font-mono text-[10px] text-ink-400">{p.detail}</span>
          </button>
        ))}
      </div>
      <details className="rounded-lg border border-ink-700 px-3 py-2">
        <summary className="cursor-pointer text-xs text-ink-300">Ajustar multiplicadores</summary>
        <div className="mt-3 space-y-3">
          {(Object.keys(NEUTRAL) as (keyof Factors)[]).map((k) => (
            <label key={k} className="block text-xs">
              <span className="flex justify-between text-ink-300">
                {COMPONENT_LABEL[k]}
                <span className="num font-mono text-ink-100">× {factors[k].toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={factors[k]}
                className="mt-1 w-full"
                onChange={(e) => setFactors({ ...factors, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <Button
            size="sm"
            variant="primary"
            className="w-full"
            loading={sim.isPending}
            onClick={() => sim.mutate(factors)}
          >
            Simular con estos valores
          </Button>
        </div>
      </details>
      {sim.error && (
        <p role="alert" className="text-xs text-rose-300">
          {sim.error.message}
        </p>
      )}
      {r && (
        <div
          data-testid="property-sim-result"
          className="rounded-lg border border-violet-400/40 bg-violet-500/5 p-3"
          aria-live="polite"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-violet-200">Escenario simulado</span>
            <ProvenanceTag provenance="projected_scenario" />
          </div>
          <div className="flex items-center gap-3">
            <div className="text-center">
              <p className="num font-mono text-lg text-ink-100">{formatScore(r.scoreBefore)}</p>
              <RiskBadge level={r.levelBefore} />
            </div>
            <span className="text-ink-400" aria-hidden>
              →
            </span>
            <div className="text-center">
              <p className="num font-mono text-lg text-accent-300">{formatScore(r.scoreAfter)}</p>
              <RiskBadge level={r.levelAfter} />
            </div>
            <p className="ml-auto max-w-[9rem] text-right text-xs text-ink-300">
              {r.levelBefore === r.levelAfter
                ? 'El nivel no cambia con esta medida.'
                : 'La medida baja el nivel de riesgo.'}
            </p>
          </div>
          {factors.exposure === 0 && (
            <p className="mt-2 text-[11px] text-ink-400">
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
  canSimulate,
  onClose,
}: {
  propertyId: string;
  canSimulate: boolean;
  onClose: () => void;
}) {
  const q = useQuery(queries.property(propertyId));
  return (
    <aside
      role="dialog"
      aria-label={`Ficha del inmueble ${propertyId}`}
      className="flex max-h-full shrink-0 flex-col border-ink-700/80 bg-ink-950/95 lg:w-[24rem] lg:border-l"
    >
      <header className="flex items-center justify-between border-b border-ink-700/70 px-4 py-3">
        <div>
          <p className="eyebrow">Ficha del inmueble</p>
          <h2 className="font-mono text-sm text-ink-100">{propertyId}</h2>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar ficha">
          ✕
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <QueryBoundary query={q}>
          {(d) => (
            <div className="space-y-5 p-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Puntaje</p>
                  <p className="num font-mono text-4xl font-semibold tracking-tight text-ink-100">
                    {formatScore(d.score)}
                  </p>
                  <p className="text-xs text-ink-400">
                    Posición <span className="num text-ink-200">#{d.rank}</span> de 910 · {d.methodId}
                  </p>
                </div>
                <RiskBadge level={d.level} className="px-3 py-1 text-sm" />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-ink-700/70 bg-ink-900/60 p-3 text-xs">
                <dt className="text-ink-400">Dirección aprox.</dt>
                <dd className="text-ink-100">{d.approxAddress}</dd>
                <dt className="text-ink-400">Barrio</dt>
                <dd className="text-ink-100">{d.neighborhood}</dd>
                <dt className="text-ink-400">Zona</dt>
                <dd>
                  <Link
                    to="/planner/plan"
                    search={{ zoneId: d.zoneId }}
                    className="text-accent-300 hover:underline"
                  >
                    {d.zoneId}
                  </Link>{' '}
                  <span className="text-ink-300">· {HAZARD_LABEL[d.hazardType]}</span>
                </dd>
                <dt className="text-ink-400">Personas</dt>
                <dd className="num text-ink-100">
                  {formatInt(d.people)}
                  <span className="text-ink-400">
                    {' '}
                    ({d.childrenUnder5 ?? 0} &lt;5 · {d.olderAdults ?? 0} mayores ·{' '}
                    {d.peopleWithDisability ?? 0} disc.)
                  </span>
                </dd>
              </dl>
              {d.flags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {d.flags.map((f) => (
                    <span
                      key={f}
                      className="rounded border border-amber-400/40 bg-amber-400/5 px-1.5 py-0.5 text-[11px] text-amber-200"
                    >
                      {label(FLAG_LABEL, f)}
                    </span>
                  ))}
                </div>
              )}
              <section aria-label="Componentes del riesgo">
                <h3 className="eyebrow mb-2">Componentes del riesgo</h3>
                <ComponentBars components={d.components} />
              </section>
              <section aria-label="Qué más subió el puntaje">
                <h3 className="eyebrow mb-2">Qué explica el puntaje</h3>
                <Contributions items={d.contributions} />
              </section>
              {canSimulate && <WhatIf key={d.propertyId} detail={d} />}
              <details className="rounded-lg border border-ink-700 px-3 py-2">
                <summary className="cursor-pointer text-xs text-ink-300">
                  Variables de entrada ({d.variables.length})
                </summary>
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {d.variables.map((v) => (
                      <tr key={v.name} className="border-t border-ink-800">
                        <td className="py-1 pr-2 text-ink-400">{label(SOURCE_COLUMN_LABEL, v.name)}</td>
                        <td className="py-1 pr-2 text-ink-100">{v.value}</td>
                        <td
                          className={cx(
                            'py-1 text-right',
                            v.nature === 'imputed' ? 'text-amber-200' : 'text-ink-400',
                          )}
                        >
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
      </div>
    </aside>
  );
}
