import { DownOutlined, SearchOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Empty, Input, Segmented } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Layer, Source } from 'react-map-gl/maplibre';
import { RiskLandscape, StateArt } from '@/brand/Illustrations';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { PublicUnit, RiskLevel } from '@/lib/api/types';
import { MAP_HEX, RISK_HEX } from '@/lib/tokens';
import { boundsOf } from '@/map/geo';
import { Legend } from '@/map/Legend';
import { RiskBadge } from '@/ui/RiskBadge';
import { LoadingState } from '@/ui/states';
import { CitizenError, CitizenLoading } from '@/features/family/CitizenState';
import { mapUnavailableText } from './mapUnavailable';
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

/** 3D view: taller blocks mean higher risk (metres, exaggerated so the difference reads at city scale). */
const levelHeight = [
  'match',
  ['get', 'level'],
  'low',
  120,
  'medium',
  350,
  'high',
  700,
  1100,
] as unknown as number;

function UnitsMap({
  units,
  selected,
  onSelect,
  level,
  threeD,
}: {
  units: PublicUnit[];
  selected?: string | undefined;
  onSelect: (code: string) => void;
  level: 'zone' | 'neighborhood';
  threeD: boolean;
}) {
  const fc = useMemo(
    () =>
      ({
        type: 'FeatureCollection',
        features: units
          .filter((u) => u.geometry)
          .map((u) => ({
            type: 'Feature',
            geometry: outerParts(u.geometry),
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
        interactiveLayerIds={[threeD ? 'units-3d' : 'units-fill']}
        pitch={threeD ? 55 : 0}
        onFeatureClick={(p) => onSelect(String(p.code))}
      >
        <Source id="units" type="geojson" data={fc}>
          <Layer
            id="units-fill"
            type="fill"
            layout={{ visibility: threeD ? 'none' : 'visible' }}
            paint={{ 'fill-color': levelColor, 'fill-opacity': 0.35 }}
          />
          <Layer
            id="units-3d"
            type="fill-extrusion"
            layout={{ visibility: threeD ? 'visible' : 'none' }}
            paint={{
              'fill-extrusion-color': levelColor,
              'fill-extrusion-height': levelHeight,
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.8,
            }}
          />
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

type Ring = number[][];
type PolygonCoords = Ring[];

const bbox = (polygon: PolygonCoords) => {
  const ring = polygon[0] ?? [];
  const xs = ring.map((p) => p[0] ?? 0);
  const ys = ring.map((p) => p[1] ?? 0);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
};

/**
 * A hazard zone arrives as a MultiPolygon whose parts overlap (the high-hazard core sits inside the
 * medium-hazard band). Drawn as is, the overlap paints twice: darker "rings" in 2D and flickering
 * blocks in 3D. The public map shows one level per area, so parts nested inside another are dropped.
 */
function outerParts(geometry: unknown): GeoJSON.Geometry | null {
  const g = geometry as { type?: string; coordinates?: unknown } | null;
  if (!g || g.type !== 'MultiPolygon' || !Array.isArray(g.coordinates)) return g as GeoJSON.Geometry | null;
  const parts = g.coordinates as PolygonCoords[];
  const boxes = parts.map(bbox);
  const kept = parts.filter((_, i) => {
    const [x0, y0, x1, y1] = boxes[i]!;
    return !boxes.some(
      ([a0, b0, a1, b1], j) =>
        j !== i &&
        a0 <= x0 &&
        b0 <= y0 &&
        a1 >= x1 &&
        b1 >= y1 &&
        // identical boxes: keep the first one only
        (a0 !== x0 || b0 !== y0 || a1 !== x1 || b1 !== y1 || j < i),
    );
  });
  return kept.length === 1
    ? { type: 'Polygon', coordinates: kept[0]! }
    : { type: 'MultiPolygon', coordinates: kept };
}

const RISK_ORDER = ['critical', 'high', 'medium', 'low'];
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Reserved unit codes from the API get names a citizen understands. */
const RESERVED_NAMES: Record<string, string> = {
  grouped: 'Otros sectores pequeños (se agrupan para proteger la privacidad)',
  'no-zone': 'Viviendas fuera de las zonas de riesgo identificadas',
  'no-data': 'Viviendas sin barrio registrado',
};
const unitName = (unit: PublicUnit) => RESERVED_NAMES[unit.code] ?? unit.name;

const LEVEL_SUMMARY: Record<RiskLevel, string> = {
  low: 'En este lugar predomina el riesgo bajo.',
  medium: 'En este lugar predomina el riesgo medio: conviene estar preparado.',
  high: 'En este lugar predomina el riesgo alto: prepárese y esté atento a las alertas.',
  critical: 'En este lugar predomina el riesgo crítico: siga las indicaciones de las autoridades.',
};

/** General advice by level, used when the API sends no recommendations for the area. */
const LEVEL_ADVICE: Record<RiskLevel, string[]> = {
  low: [
    'Manténgase informado sobre las alertas por lluvia.',
    'Conozca la ruta de evacuación y el punto de encuentro de su barrio.',
  ],
  medium: [
    'Conozca la ruta de evacuación y el punto de encuentro de su barrio.',
    'Tenga a mano documentos, agua y linterna por si debe salir.',
    'Esté atento a las alertas por lluvia.',
  ],
  high: [
    'Prepare un morral con documentos, agua, linterna, radio y medicamentos.',
    'Conozca la ruta de evacuación y el punto de encuentro de su barrio.',
    'Cuando llueva fuerte, esté atento a las alertas y a las indicaciones de las autoridades.',
  ],
  critical: [
    'Prepare un morral con documentos, agua, linterna, radio y medicamentos.',
    'Acuerde con su familia dónde encontrarse si deben salir de la casa.',
    'Ante una alerta, siga de inmediato las indicaciones de las autoridades.',
  ],
};

function UnitResult({ unit, open, onToggle }: { unit: PublicUnit; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // Selecting an area on the map opens it here; bring it into view (the list is below the map on phones).
    if (open) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [open]);
  const advice = unit.recommendations?.length ? unit.recommendations : LEVEL_ADVICE[unit.level];
  return (
    <li ref={ref} className={styles.result} data-open={open}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={styles.resultButton}>
        <span className={styles.resultName}>
          <strong>{unitName(unit)}</strong>
          <span>Unas {formatInt(unit.propertyCount)} viviendas</span>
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
            <Alert
              type="warning"
              title="Hay una alerta por lluvia en este lugar. Siga las indicaciones de las autoridades."
              showIcon
            />
          )}
          <p className={styles.summary}>{LEVEL_SUMMARY[unit.level]}</p>
          <p>Recomendaciones generales</p>
          <ul>
            {advice.map((recommendation) => (
              <li key={recommendation}>{recommendation}</li>
            ))}
          </ul>
          <p className={styles.emergency}>
            En una emergencia llame al <a href="tel:123">123</a>.
          </p>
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
  const [threeD, setThreeD] = useState(true);
  const q = useQuery(queries.publicAggregates(level));
  const searchLabel = level === 'zone' ? 'Buscar por zona' : 'Buscar por barrio';
  const placeholder = level === 'zone' ? 'Ej.: San Isidro' : 'Ej.: Loma Verde';
  const units = useMemo(() => {
    const term = normalize(search.trim());
    return (q.data?.units ?? [])
      .filter((unit) => normalize(unit.name).includes(term))
      .sort(
        (a, b) =>
          RISK_ORDER.indexOf(a.level) - RISK_ORDER.indexOf(b.level) || b.propertyCount - a.propertyCount,
      );
  }, [q.data, search]);

  const dominant = useMemo(() => {
    const tally = new Map<PublicUnit['level'], number>();
    for (const unit of q.data?.units ?? []) tally.set(unit.level, (tally.get(unit.level) ?? 0) + 1);
    return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'low';
  }, [q.data]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <RiskLandscape level={dominant} className={styles.headerArt} />
        <div className={styles.headerText}>
          <h1>Riesgo {level === 'zone' ? 'por zona' : 'por barrio'}</h1>
          <p>
            Busque su {level === 'zone' ? 'zona' : 'barrio'} para ver qué tan expuesto está a inundaciones,
            deslizamientos o incendios y qué puede hacer. Para proteger la privacidad no mostramos viviendas
            ni datos de las familias.
          </p>
        </div>
        <div className={`${styles.options} ${styles.headerText}`}>
          <Segmented<'zone' | 'neighborhood'>
            name="public-area-level"
            aria-label="Ver por"
            value={level}
            onChange={(value) => {
              setLevel(value);
              setSelected(undefined);
              setSearch('');
            }}
            options={[
              { value: 'zone', label: 'Por zona de riesgo' },
              { value: 'neighborhood', label: 'Por barrio' },
            ]}
          />
        </div>
      </header>
      <div className={styles.workspace}>
        <div className={styles.map} data-available={Boolean(q.data)}>
          {q.data ? (
            <>
              <UnitsMap
                units={units}
                selected={selected}
                onSelect={setSelected}
                level={level}
                threeD={threeD}
              />
              <button
                type="button"
                className={styles.viewToggle}
                aria-pressed={threeD}
                onClick={() => setThreeD((v) => !v)}
              >
                {threeD ? 'Ver mapa plano' : 'Ver en 3D'}
              </button>
              <div className={styles.legend}>
                <Legend showHazards={false} />
                {threeD && <p className={styles.legendNote}>Más alto = más riesgo</p>}
              </div>
            </>
          ) : (
            <p className={styles.mapStatus}>
              {q.isPending ? 'Cargando el mapa…' : mapUnavailableText(q.error)}
            </p>
          )}
        </div>
        <section className={styles.results} aria-labelledby="public-results">
          <div className={styles.resultsHeader}>
            <h2 id="public-results">{level === 'zone' ? 'Zonas de riesgo' : 'Barrios'}</h2>
            <div className={styles.searchField}>
              <label htmlFor="public-area-search">{searchLabel}</label>
              <Input
                id="public-area-search"
                className={styles.searchInput}
                allowClear
                prefix={<SearchOutlined aria-hidden />}
                placeholder={placeholder}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          <div className={styles.resultList}>
            {q.isPending ? (
              <CitizenLoading label="Cargando la información de riesgo…" />
            ) : q.error || !q.data ? (
              <CitizenError
                error={q.error}
                onRetry={() => void q.refetch()}
                notFound={{
                  title: 'La consulta aún no está disponible',
                  text: 'Estamos preparando la información de riesgo de la ciudad. Vuelva más tarde.',
                }}
              />
            ) : (
              <>
                {units.length ? (
                  <ul aria-label={level === 'zone' ? 'Zonas de riesgo' : 'Barrios'}>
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
                    image={<StateArt style={{ inlineSize: '11rem' }} />}
                    description={
                      search.trim()
                        ? `No encontramos «${search.trim()}». Revise cómo lo escribió o pruebe con otro nombre.`
                        : 'Todavía no hay lugares para mostrar.'
                    }
                  >
                    {search.trim() && (
                      <button type="button" className={styles.clear} onClick={() => setSearch('')}>
                        Ver todos
                      </button>
                    )}
                  </Empty>
                )}
                <p className={styles.source}>
                  Los niveles son una estimación con los datos disponibles y pueden cambiar. Si recibió una
                  invitación para ver la información de su vivienda, ábrala con el enlace o el código QR que
                  le entregaron.
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
