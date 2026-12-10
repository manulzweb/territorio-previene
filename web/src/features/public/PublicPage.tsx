import { DownOutlined, SearchOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Empty, Input, Segmented } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Layer, Source } from 'react-map-gl/maplibre';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { PublicUnit } from '@/lib/api/types';
import { MAP_HEX, RISK_HEX } from '@/lib/tokens';
import { boundsOf } from '@/map/geo';
import { Legend } from '@/map/Legend';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary, LoadingState } from '@/ui/states';
import styles from './PublicPage.module.css';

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
  level,
}: {
  units: PublicUnit[];
  selected?: string | undefined;
  onSelect: (code: string) => void;
  level: 'zone' | 'neighborhood';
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
        ariaLabel={
          level === 'zone' ? 'Mapa de riesgo agregado por zona' : 'Mapa de riesgo agregado por barrio'
        }
        fitBounds={fit}
        fitKey={`${level}:${units.length}`}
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
            paint={{ 'line-color': MAP_HEX.selection, 'line-width': 2.5 }}
          />
        </Source>
      </MapView>
    </Suspense>
  );
}

const RISK_ORDER = ['critical', 'high', 'medium', 'low'];
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function UnitResult({ unit, open, onToggle }: { unit: PublicUnit; open: boolean; onToggle: () => void }) {
  return (
    <li className={styles.result} data-open={open}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={styles.resultButton}>
        <span className={styles.resultName}>
          <strong>{unit.name}</strong>
          <span>≈ {formatInt(unit.propertyCount)} viviendas</span>
          {unit.activeAlert && (
            <span className={styles.alertLabel}>
              <WarningOutlined aria-hidden /> Alerta por lluvia
            </span>
          )}
        </span>
        <RiskBadge level={unit.level} />
        <DownOutlined className={styles.chevron} aria-hidden />
      </button>
      {open && (
        <div className={styles.recommendations}>
          {unit.activeAlert && (
            <Alert type="warning" title="Alerta por lluvia activa en esta zona." showIcon />
          )}
          <p>Recomendaciones generales</p>
          <ul>
            {(unit.recommendations ?? []).map((recommendation) => (
              <li key={recommendation}>{recommendation}</li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/** Public view: the API aggregates and suppresses small cells before returning any areas. */
export default function PublicPage() {
  const [level, setLevel] = useState<'zone' | 'neighborhood'>('zone');
  // `?zone=ZI-04`: opened from the QR printed on a zone report.
  const [selected, setSelected] = useState<string | undefined>(
    () => new URLSearchParams(window.location.search).get('zone') ?? undefined,
  );
  const [search, setSearch] = useState('');
  const q = useQuery(queries.publicAggregates(level));
  const searchLabel = level === 'zone' ? 'Buscar por zona' : 'Buscar por barrio';
  const units = useMemo(() => {
    const term = normalize(search.trim());
    return (q.data?.units ?? [])
      .filter((unit) => normalize(unit.name).includes(term))
      .sort(
        (a, b) =>
          RISK_ORDER.indexOf(a.level) - RISK_ORDER.indexOf(b.level) || b.propertyCount - a.propertyCount,
      );
  }, [q.data, search]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Riesgo {level === 'zone' ? 'por zona' : 'por barrio'}</h1>
          <p>Nivel predominante y recomendaciones generales. No muestra viviendas ni datos de hogares.</p>
        </div>
        <div className={styles.options}>
          <Segmented<'zone' | 'neighborhood'>
            name="public-area-level"
            aria-label="Nivel territorial"
            value={level}
            onChange={(value) => {
              setLevel(value);
              setSelected(undefined);
              setSearch('');
            }}
            options={[
              { value: 'zone', label: 'Zonas de amenaza' },
              { value: 'neighborhood', label: 'Barrios' },
            ]}
          />
        </div>
      </header>
      <div className={styles.workspace}>
        <div className={styles.map} data-available={Boolean(q.data)}>
          {q.data ? (
            <>
              <UnitsMap units={units} selected={selected} onSelect={setSelected} level={level} />
              <div className={styles.legend}>
                <Legend showHazards={false} />
              </div>
            </>
          ) : (
            <p className={styles.mapStatus}>
              {q.isPending ? 'Cargando mapa…' : 'El mapa se mostrará cuando haya datos disponibles.'}
            </p>
          )}
        </div>
        <section className={styles.results} aria-labelledby="public-results">
          <div className={styles.resultsHeader}>
            <h2 id="public-results">{level === 'zone' ? 'Zonas de amenaza' : 'Barrios'}</h2>
            <div className={styles.searchField}>
              <label htmlFor="public-area-search">{searchLabel}</label>
              <Input
                id="public-area-search"
                className={styles.searchInput}
                allowClear
                prefix={<SearchOutlined aria-hidden />}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          <div className={styles.resultList}>
            <QueryBoundary query={q}>
              {(data) => (
                <>
                  {units.length ? (
                    <ul aria-label="Unidades territoriales">
                      {units.map((unit) => (
                        <UnitResult
                          key={unit.code}
                          unit={unit}
                          open={selected === unit.code}
                          onToggle={() => setSelected(selected === unit.code ? undefined : unit.code)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="No hay resultados para mostrar."
                    />
                  )}
                  <div className={styles.source}>
                    <ProvenanceTag provenance={data.provenance} />
                  </div>
                </>
              )}
            </QueryBoundary>
          </div>
        </section>
      </div>
    </div>
  );
}
