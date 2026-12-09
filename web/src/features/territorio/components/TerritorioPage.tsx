import { DoubleLeftOutlined, DoubleRightOutlined, FilterOutlined, TableOutlined } from '@ant-design/icons';
import { Alert, Button, Popover, Segmented, Space } from 'antd';
import { lazy, Suspense, useMemo, useState } from 'react';
import { LayerManager } from '@/map/LayerManager';
import { Legend } from '@/map/Legend';
import { useMapUi, type LayerId } from '@/map/store';
import { PartialDataAlert, QueryBoundary, LoadingState } from '@/shared/ui/states';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { useEstaciones, useEventos, useInmuebles, useVisitas, useZonas } from '../queries/inmuebles';
import type { TerritorioSearch } from '../model/filters';
import { around, boundsOf, inBounds } from '../model/geo';
import { FilterBar } from './FilterBar';
import { InmuebleDrawer } from './InmuebleDrawer';
import { PriorityTable } from './PriorityTable';
import styles from './TerritorioPage.module.css';

const MapView = lazy(() => import('./TerritorioMap'));

export function TerritorioPage({
  search,
  onSearchChange,
  canSimulate,
  mapOnly = false,
}: {
  search: TerritorioSearch;
  onSearchChange: (s: TerritorioSearch) => void;
  canSimulate: boolean;
  mapOnly?: boolean;
}) {
  const inm = useInmuebles(search);
  const bounds = useMapUi((s) => s.bounds);
  const visibility = useMapUi((s) => s.visibility);
  const [panelOpen, setPanelOpen] = useState(!mapOnly);
  const [scope, setScope] = useState<'todos' | 'vista'>('todos');
  const features = inm.data?.features;
  const rows = useMemo(() => {
    const f = features ?? [];
    return scope === 'vista' && bounds ? f.filter((x) => inBounds(x.geometry.coordinates, bounds)) : f;
  }, [features, scope, bounds]);

  const zonas = useZonas();
  const estaciones = useEstaciones(visibility.rainStations);
  const eventos = useEventos(visibility.historicalEvents);
  const visitas = useVisitas(visibility.inspections);

  const selected = features?.find((x) => x.properties.id_inmueble === search.sel);
  const fitBounds = selected
    ? around(selected.geometry.coordinates as [number, number])
    : features
      ? boundsOf(features)
      : null;
  const fitKey = selected
    ? `sel:${search.sel}`
    : `f:${search.localidad}|${search.barrio}|${search.zona}|${search.amenaza}|${search.nivel}|${features?.length ?? 0}`;
  const layers: LayerId[] = [
    'threatZones',
    'waterways',
    'propertyRisk',
    'rainStations',
    'historicalEvents',
    'newConstruction',
    'inspections',
  ];

  return (
    <div className={styles.root}>
      <Suspense fallback={<LoadingState rows={2} />}>
        <MapView
          inmuebles={features ?? []}
          zonas={zonas.data}
          estaciones={estaciones.data?.features ?? []}
          eventos={eventos.data?.features ?? []}
          visitas={visitas.data ?? []}
          selectedId={search.sel}
          onSelect={(id) => onSearchChange({ ...search, sel: id })}
          fitBounds={fitBounds}
          fitKey={fitKey}
          fitPaddingLeft={panelOpen && window.innerWidth >= 768 ? 524 : 24}
        />
      </Suspense>

      <div className={styles.topbar}>
        <FilterBar value={search} onChange={onSearchChange} />
        <Popover
          trigger="click"
          placement="bottomRight"
          title="Capas"
          content={<LayerManager available={layers} />}
        >
          <Button icon={<FilterOutlined />}>Capas</Button>
        </Popover>
        <Button icon={<TableOutlined />} aria-expanded={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
          {panelOpen ? 'Ocultar lista' : 'Mostrar lista'}
        </Button>
      </div>

      {panelOpen && (
        <aside className={styles.panel} aria-label="Lista priorizada">
          <div className={styles.panelHead}>
            <Space>
              <Segmented
                size="small"
                value={scope}
                onChange={(v) => setScope(v as 'todos' | 'vista')}
                options={[
                  { value: 'todos', label: 'Todos' },
                  { value: 'vista', label: 'En el mapa' },
                ]}
                aria-label="Alcance de la lista"
              />
              {inm.data && (
                <ProvenanceTag kind={inm.data.methodId.startsWith('FIXTURE') ? 'fixture' : 'calculado'} />
              )}
            </Space>
            <Button
              type="text"
              size="small"
              aria-label="Contraer lista"
              icon={<DoubleLeftOutlined />}
              onClick={() => setPanelOpen(false)}
            />
          </div>
          {inm.data?.nextCursor && (
            <PartialDataAlert shown={inm.data.features.length} total={inm.data.total} />
          )}
          <QueryBoundary
            query={inm}
            isEmpty={(d) => d.features.length === 0}
            emptyText="Ningún inmueble coincide con los filtros."
          >
            {() => (
              <PriorityTable
                data={rows}
                selectedId={search.sel}
                onSelect={(id) => onSearchChange({ ...search, sel: id })}
              />
            )}
          </QueryBoundary>
        </aside>
      )}
      {!panelOpen && (
        <Button
          className={styles.expand}
          icon={<DoubleRightOutlined />}
          aria-label="Expandir lista"
          onClick={() => setPanelOpen(true)}
        />
      )}
      {(zonas.isError || estaciones.isError || eventos.isError) && (
        <Alert
          className={styles.alert}
          type="warning"
          showIcon
          title="Algunas capas no se pudieron cargar."
        />
      )}
      <div className={styles.legend}>
        <Legend />
      </div>
      <InmuebleDrawer
        id={search.sel}
        canSimulate={canSimulate}
        onClose={() => onSearchChange({ ...search, sel: undefined })}
      />
    </div>
  );
}
