import { DownloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { Button, Empty, Table, type TableColumnsType } from 'antd';
import { PageContainer } from '@/app/Shell';
import { SHOW_PEOPLE } from '@/config/privacy';
import { formatCop, formatInt, formatPct, formatScore } from '@/config/format';
import { downloadFile } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { PlanZone } from '@/lib/api/types';
import { HAZARD_LABEL } from '@/lib/labels';
import { PageHeader } from '@/ui/PageHeader';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary } from '@/ui/states';
import { PlanAiAsk, ZoneAiBrief } from './AiAssistant';
import { BudgetScenario } from './BudgetScenario';
import { CostTable } from './CostTable';
import { MeasureTag } from './MeasureTag';
import { Metric, PlanningSection, ScrollTable } from './PlanningSection';
import { ReductionTargetView } from './ReductionTarget';
import styles from './Planning.module.css';

const route = getRouteApi('/planner/plan');

function InterventionComparison({
  comparison,
}: {
  comparison: NonNullable<PlanZone['interventionComparison']>;
}) {
  const { criticalProperties, mitigate, relocate } = comparison;
  const costLabel = ({ cost, propertiesTreated }: typeof mitigate) => {
    if (propertiesTreated === 0) return 'No aplica';
    if (!cost) return 'Sin estimación';
    if (cost.complete) return formatCop(cost.knownTotalCop);
    return cost.knownTotalCop > 0
      ? `${formatCop(cost.knownTotalCop)} (parcial)`
      : 'Faltan cantidades o tarifas';
  };

  return (
    <PlanningSection title="Mitigar o reubicar" actions={<ProvenanceTag provenance="projected_scenario" />}>
      {criticalProperties === 0 ? (
        <p className={styles.muted}>Esta zona no tiene inmuebles en nivel crítico.</p>
      ) : (
        <div className={styles.stack}>
          <p className={styles.muted}>
            Ambas alternativas parten de los mismos {formatInt(criticalProperties)} inmuebles críticos. La
            mitigación solo se proyecta donde la regla del plan admite obras en el sitio.
          </p>
          <table className={styles.table} aria-label="Comparación de mitigar y reubicar">
            <thead>
              <tr>
                <th scope="col">Indicador</th>
                <th scope="col">Mitigar</th>
                <th scope="col">Reubicar</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Inmuebles intervenidos</th>
                <td>{formatInt(mitigate.propertiesTreated)}</td>
                <td>{formatInt(relocate.propertiesTreated)}</td>
              </tr>
              <tr>
                <th scope="row">Inmuebles que salen de crítico</th>
                <td>{formatInt(mitigate.criticalLowered)}</td>
                <td>{formatInt(relocate.criticalLowered)}</td>
              </tr>
              {SHOW_PEOPLE && (
                <tr>
                  <th scope="row">Personas que salen de crítico</th>
                  <td>{formatInt(mitigate.peopleProtected)}</td>
                  <td>{formatInt(relocate.peopleProtected)}</td>
                </tr>
              )}
              <tr>
                <th scope="row">Costo de referencia</th>
                <td>{costLabel(mitigate)}</td>
                <td>{costLabel(relocate)}</td>
              </tr>
            </tbody>
          </table>
          <p className={styles.metadata}>
            La reubicación reduce la exposición de las personas. El riesgo físico persiste en el sitio
            original.
          </p>
        </div>
      )}
    </PlanningSection>
  );
}

function ZoneDetail({ zoneId }: { zoneId: string }) {
  const q = useQuery(queries.planZone(zoneId));
  return (
    <div id="plan-zone-detail">
      <QueryBoundary query={q}>
        {(zone) => (
          <div className={styles.stack}>
            <section
              className={`${styles.section} ${styles.detail} ${styles.stack}`}
              aria-label={`Medida en ${zone.zoneName ?? zone.zoneId}`}
            >
              <div className={styles.detailHeader}>
                <div>
                  <p className={styles.metadata}>
                    Prioridad {zone.priority}
                    {zone.hazardType && ` · ${HAZARD_LABEL[zone.hazardType]}`}
                  </p>
                  <h2>{zone.zoneName ?? zone.zoneId}</h2>
                  <p className={styles.muted}>{zone.rule}</p>
                </div>
                <Link
                  to="/planner/territory"
                  search={{ zoneId: zone.zoneId }}
                  className={styles.titleLink}
                  aria-label={`Ver en el mapa: zona ${zone.zoneId}`}
                >
                  Ver en el mapa
                </Link>
              </div>
              {zone.rules && zone.rules.length > 0 && (
                <ul className={styles.rules}>
                  {zone.rules.map((rule) => (
                    <li key={rule.id}>
                      <div className={styles.line}>
                        <span className={styles.code}>{rule.id}</span>
                        <MeasureTag measure={rule.measure} />
                        <span className={styles.metadata}>
                          {formatInt(rule.propertyCount)} inmuebles
                          {SHOW_PEOPLE && ` · ${formatInt(rule.peopleCount)} personas`}
                        </span>
                      </div>
                      <p className={styles.muted}>{rule.description}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {zone.interventionComparison && (
              <InterventionComparison comparison={zone.interventionComparison} />
            )}
            {zone.target && (
              <ReductionTargetView target={zone.target} title={`Meta de reducción en ${zone.zoneId}`} />
            )}
            <PlanningSection title={`Inmuebles cubiertos en ${zone.zoneId}`} flush>
              <ScrollTable
                className={styles.detailTable}
                label={`Orden de intervención de inmuebles en ${zone.zoneId}`}
              >
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Orden</th>
                      <th scope="col">Inmueble</th>
                      <th scope="col">Medida</th>
                      <th scope="col">Antes</th>
                      <th scope="col">Proyección</th>
                      {SHOW_PEOPLE && (
                        <th scope="col" className={styles.right}>
                          Personas
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {zone.details.map((detail) => (
                      <tr key={detail.propertyId}>
                        <td>{detail.order}</td>
                        <td>
                          <Link
                            to="/planner/territory"
                            search={{ zoneId: zone.zoneId, sel: detail.propertyId }}
                            className={styles.titleLink}
                            aria-label={`Ver ${detail.propertyId} en el mapa`}
                          >
                            {detail.propertyId}
                          </Link>
                          {detail.physicalRiskPersists && (
                            <div className={styles.metadata}>Persiste el riesgo físico del sitio</div>
                          )}
                        </td>
                        <td>
                          <MeasureTag measure={detail.mainMeasure} />
                        </td>
                        <td>
                          <div className={styles.line}>
                            <RiskBadge level={detail.levelBefore} />
                            {formatScore(detail.scoreBefore)}
                          </div>
                        </td>
                        <td>
                          <div className={styles.line}>
                            <RiskBadge level={detail.levelAfter} />
                            {formatScore(detail.scoreAfter)}
                          </div>
                        </td>
                        {SHOW_PEOPLE && <td className={styles.right}>{formatInt(detail.people)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            </PlanningSection>
            <ZoneAiBrief zoneId={zone.zoneId} />
            {zone.cost && (
              <PlanningSection title="Costo estimado de la zona">
                <CostTable cost={zone.cost} />
              </PlanningSection>
            )}
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}

function ZoneTable({
  zones,
  selected,
  onSelect,
}: {
  zones: PlanZone[];
  selected?: string | undefined;
  onSelect: (id: string) => void;
}) {
  const columns: TableColumnsType<PlanZone> = [
    { title: 'Prioridad', dataIndex: 'priority', width: 75 },
    {
      title: 'Zona',
      key: 'zone',
      width: 230,
      render: (_, zone) => (
        <>
          <button
            type="button"
            className={styles.sortLabel}
            onClick={() => onSelect(zone.zoneId)}
            aria-expanded={selected === zone.zoneId}
            aria-controls={selected === zone.zoneId ? 'plan-zone-detail' : undefined}
            aria-label={`${zone.zoneName ?? zone.zoneId}: ver plan de la zona ${zone.zoneId}`}
          >
            {zone.zoneName ?? zone.zoneId}
          </button>
          <div className={styles.metadata}>
            {zone.zoneId}
            {zone.hazardType && ` · ${HAZARD_LABEL[zone.hazardType]}`}
          </div>
        </>
      ),
    },
    {
      title: 'Medida',
      dataIndex: 'measure',
      width: 136,
      render: (measure: PlanZone['measure']) => <MeasureTag measure={measure} />,
    },
    { title: 'Inmuebles', dataIndex: 'propertyCount', align: 'right', width: 83, render: formatInt },
    ...(SHOW_PEOPLE
      ? ([
          { title: 'Personas', dataIndex: 'peopleCount', align: 'right', width: 75, render: formatInt },
        ] as TableColumnsType<PlanZone>)
      : []),
    {
      title: 'Alto + crítico',
      key: 'highCritical',
      align: 'right',
      width: 108,
      render: (_, zone) => (
        <>
          {formatInt(zone.highCriticalProperties)}{' '}
          <span className={styles.metadata}>({formatPct(zone.highCriticalShare)})</span>
        </>
      ),
    },
    {
      title: 'Críticos que bajan',
      key: 'criticalLowered',
      align: 'right',
      width: 108,
      render: (_, zone) => formatInt(zone.target?.criticalLowered),
    },
    {
      title: 'Costo de referencia',
      key: 'cost',
      align: 'right',
      width: 155,
      render: (_, zone) =>
        zone.cost
          ? `${formatCop(zone.cost.knownTotalCop)}${zone.cost.complete ? '' : ' (parcial)'}`
          : 'Sin estimación',
    },
  ];
  return (
    <Table
      rowKey="zoneId"
      dataSource={zones}
      columns={columns}
      size="small"
      scroll={{ x: 970 }}
      rowClassName={(zone) => (selected === zone.zoneId ? (styles.selected ?? '') : '')}
      pagination={false}
      locale={{
        emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sin zonas priorizadas" />,
      }}
      rootClassName={styles.numeric}
    />
  );
}

export default function PlanPage() {
  const { zoneId } = route.useSearch();
  const navigate = route.useNavigate();
  const plan = useQuery(queries.plan());
  const summary = useQuery(queries.planSummary());
  const select = (id: string) => void navigate({ search: { zoneId: id === zoneId ? undefined : id } });

  return (
    <PageContainer>
      <PageHeader
        title="Plan de prevención por zona"
        description="Qué hacer en cada zona y en qué orden, según el nivel de riesgo de sus viviendas."
        actions={
          <Button
            icon={<DownloadOutlined />}
            onClick={() => void downloadFile('/plan.csv', 'plan_prevencion.csv')}
          >
            Descargar plan (CSV)
          </Button>
        }
      />
      <QueryBoundary query={summary}>
        {(data) => (
          <dl className={`${styles.kpis} ${SHOW_PEOPLE ? styles.three : styles.two} ${styles.statStrip}`}>
            <Metric label="Zonas con medida" value={formatInt(data.zoneCount)} />
            <Metric label="Inmuebles en el plan" value={formatInt(data.propertyCount)} />
            {SHOW_PEOPLE && <Metric label="Personas cubiertas" value={formatInt(data.peopleCount)} />}
          </dl>
        )}
      </QueryBoundary>
      {summary.data && <ReductionTargetView target={summary.data.target} />}
      <PlanningSection title="Zonas priorizadas" actions={<ProvenanceTag provenance="calculated" />} flush>
        <QueryBoundary query={plan}>
          {(zones) => <ZoneTable zones={zones} selected={zoneId} onSelect={select} />}
        </QueryBoundary>
      </PlanningSection>
      <PlanAiAsk />
      {zoneId && <ZoneDetail zoneId={zoneId} />}
      {plan.data && <BudgetScenario zones={plan.data} />}
      {summary.data && (
        <>
          {summary.data.assumptions?.note && (
            <p className={styles.note}>
              <strong>Supuestos declarados.</strong> {summary.data.assumptions.note}
            </p>
          )}
          {summary.data.cost && (
            <PlanningSection title="Costo estimado del plan">
              <CostTable cost={summary.data.cost} />
            </PlanningSection>
          )}
        </>
      )}
    </PageContainer>
  );
}
