import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Layer, Source } from 'react-map-gl/maplibre';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { PublicUnit } from '@/lib/api/types';
import { RISK_HEX } from '@/lib/tokens';
import { boundsOf } from '@/map/geo';
import { Legend } from '@/map/Legend';
import { cx } from '@/ui/cx';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { Segmented } from '@/ui/Segmented';
import { QueryBoundary, LoadingState } from '@/ui/states';

const MapView = lazy(() => import('@/map/MapView'));

const levelColor = [
  'match',
  ['get', 'level'],
  'low',
  RISK_HEX.low,
  'medium',
  RISK_HEX.medium,
  'high',
  RISK_HEX.high,
  RISK_HEX.critical,
] as unknown as string;

function UnitsMap({
  units,
  selected,
  onSelect,
}: {
  units: PublicUnit[];
  selected?: string | undefined;
  onSelect: (code: string) => void;
}) {
  const fc = useMemo(
    () =>
      ({
        type: 'FeatureCollection',
        features: units
          .filter((u) => u.geometry)
          .map((u) => ({
            type: 'Feature',
            geometry: u.geometry,
            properties: { code: u.code, name: u.name, level: u.level },
          })),
      }) as unknown as GeoJSON.FeatureCollection,
    [units],
  );
  const fit = useMemo(
    () => boundsOf(units.map((u) => u.geometry as { coordinates: unknown } | null)),
    [units],
  );
  return (
    <Suspense fallback={<LoadingState label="Cargando mapa…" />}>
      <MapView
        ariaLabel="Mapa de riesgo agregado por zona"
        fitBounds={fit}
        fitKey={String(units.length)}
        interactiveLayerIds={['units-fill']}
        onFeatureClick={(p) => onSelect(String(p.code))}
      >
        <Source id="units" type="geojson" data={fc}>
          <Layer id="units-fill" type="fill" paint={{ 'fill-color': levelColor, 'fill-opacity': 0.28 }} />
          <Layer id="units-line" type="line" paint={{ 'line-color': levelColor, 'line-width': 1.2 }} />
          <Layer
            id="units-selected"
            type="line"
            filter={['==', ['get', 'code'], selected ?? '']}
            paint={{ 'line-color': '#ffffff', 'line-width': 2.5 }}
          />
        </Source>
      </MapView>
    </Suspense>
  );
}

/** Public view: aggregates only (no property ids or household data; small cells grouped by the API). */
export default function PublicPage() {
  const [level, setLevel] = useState<'zone' | 'neighborhood'>('zone');
  const [selected, setSelected] = useState<string | undefined>();
  const q = useQuery(queries.publicAggregates(level));
  return (
    <div className="flex h-full min-h-[640px] flex-col lg:flex-row">
      <aside className="flex shrink-0 flex-col border-ink-700/80 bg-ink-950/70 lg:w-[24rem] lg:border-r">
        <div className="space-y-3 border-b border-ink-700/70 p-4">
          <p className="eyebrow">Consulta pública</p>
          <h1 className="text-lg font-semibold tracking-tight">Riesgo por zona</h1>
          <p className="text-sm text-ink-300">
            Nivel predominante y recomendaciones generales. No muestra viviendas ni datos de hogares.
          </p>
          <Segmented
            label="Nivel territorial"
            value={level}
            onChange={(v) => {
              setLevel(v);
              setSelected(undefined);
            }}
            options={[
              { value: 'zone', label: 'Zonas de amenaza' },
              { value: 'neighborhood', label: 'Barrios' },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <QueryBoundary query={q}>
            {(d) => (
              <>
                <ul aria-label="Unidades territoriales" className="divide-y divide-ink-800">
                  {[...d.units]
                    .sort(
                      (a, b) =>
                        ['critical', 'high', 'medium', 'low'].indexOf(a.level) -
                          ['critical', 'high', 'medium', 'low'].indexOf(b.level) ||
                        b.propertyCount - a.propertyCount,
                    )
                    .map((u) => {
                      const open = selected === u.code;
                      return (
                        <li key={u.code}>
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setSelected(open ? undefined : u.code)}
                            className={cx(
                              'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ink-850',
                              open && 'bg-ink-850',
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2 text-sm text-ink-100">
                                {u.activeAlert && (
                                  <span
                                    className="size-1.5 animate-pulse rounded-full bg-risk-critical"
                                    title="Alerta por lluvia activa"
                                  />
                                )}
                                {u.name}
                              </span>
                              <span className="text-xs text-ink-400">
                                ≈ {formatInt(u.propertyCount)} viviendas
                              </span>
                            </span>
                            <RiskBadge level={u.level} />
                          </button>
                          {open && (
                            <div className="space-y-2 bg-ink-900/60 px-4 pt-1 pb-4">
                              {u.activeAlert && (
                                <p className="rounded border border-risk-critical/40 bg-risk-critical/10 px-2 py-1 text-xs text-rose-200">
                                  Alerta por lluvia activa en esta zona.
                                </p>
                              )}
                              <p className="eyebrow">Recomendaciones generales</p>
                              <ul className="list-disc space-y-1 pl-4 text-sm text-ink-200">
                                {(u.recommendations ?? []).map((r) => (
                                  <li key={r}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </li>
                      );
                    })}
                </ul>
                <div className="p-4">
                  <ProvenanceTag provenance={d.provenance} />
                </div>
              </>
            )}
          </QueryBoundary>
        </div>
      </aside>
      <div className="relative min-h-[420px] flex-1">
        {q.data && <UnitsMap units={q.data.units} selected={selected} onSelect={setSelected} />}
        <div className="panel absolute bottom-8 left-3 w-48 p-3">
          <Legend showHazards={false} />
        </div>
      </div>
    </div>
  );
}
