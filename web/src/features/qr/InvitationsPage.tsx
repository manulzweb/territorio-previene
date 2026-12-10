import { CopyOutlined, PrinterOutlined, QrcodeOutlined, StopOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, message, Popconfirm, Select, Table, Tabs, Tag, type TableColumnsType } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { useZones } from '@/features/compliance/api';
import { ApiError } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { sessionQuery } from '@/lib/auth/session';
import { Dialog } from '@/ui/Dialog';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import {
  STATUS_LABEL,
  type InvitationCard,
  type ZoneInvitationItem,
  useIssueBatch,
  useIssueInvitation,
  useRevokeInvitation,
  useZoneInvitations,
} from './api';
import { InvitationSheet, LabelSheet, type PropertyLabelData } from './Cards';
import { PrintSheet } from './PrintSheet';
import { propertyQrUrl, qrDataUrl } from './qr';
import styles from './InvitationsPage.module.css';

const MAX_BATCH = 100;

function messageOf(error: unknown) {
  return error instanceof ApiError || error instanceof Error
    ? error.message
    : 'No se pudo completar la acción.';
}

function ZonePicker({ value, onChange }: { value?: string; onChange: (zoneId: string) => void }) {
  const zones = useZones();
  useEffect(() => {
    const first = zones.data?.[0];
    if (!value && first) onChange(first.zoneId);
  }, [value, zones.data, onChange]);
  return (
    <div className={styles.zonePicker}>
      <label htmlFor="qr-zone">Zona</label>
      <Select
        id="qr-zone"
        value={value}
        loading={zones.isPending}
        onChange={onChange}
        placeholder="Elija una zona"
        showSearch={{ optionFilterProp: 'label' }}
        options={(zones.data ?? []).map((z) => ({
          value: z.zoneId,
          label: `${z.zoneName ?? z.zoneId} (${z.zoneId})`,
        }))}
        style={{ minWidth: 'min(100%, 20rem)' }}
      />
    </div>
  );
}

function InvitationsTab({ zoneId, canIssue }: { zoneId: string; canIssue: boolean }) {
  const query = useZoneInvitations(zoneId);
  const issue = useIssueInvitation(zoneId);
  const batch = useIssueBatch(zoneId);
  const revoke = useRevokeInvitation(zoneId);
  const [selected, setSelected] = useState<string[]>([]);
  const [single, setSingle] = useState<InvitationCard | null>(null);
  const [cards, setCards] = useState<InvitationCard[]>([]);
  const [printing, setPrinting] = useState(false);
  const donePrinting = useCallback(() => setPrinting(false), []);

  useEffect(() => setSelected([]), [zoneId]);

  const generate = (householdId: string) =>
    issue.mutate(householdId, {
      onSuccess: (card) => setSingle(card),
      onError: (e) => void message.error(messageOf(e)),
    });

  const generateBatch = () =>
    batch.mutate(selected, {
      onSuccess: (result) => {
        setCards(result.cards);
        setSelected([]);
        setPrinting(true);
      },
      onError: (e) => void message.error(messageOf(e)),
    });

  const columns: TableColumnsType<ZoneInvitationItem> = [
    {
      title: 'Hogar',
      key: 'household',
      render: (_, item) => (
        <>
          <strong>{item.householdId}</strong>
          <span className={styles.sub}>Inmueble {item.propertyId}</span>
        </>
      ),
    },
    {
      title: 'Ubicación',
      key: 'place',
      responsive: ['md'],
      render: (_, item) => (
        <>
          {item.neighborhood ?? '—'}
          <span className={styles.sub}>{item.approxAddress ?? ''}</span>
        </>
      ),
    },
    {
      title: 'Invitación',
      key: 'status',
      render: (_, item) => {
        const status = item.invitation?.status ?? 'none';
        return (
          <>
            <Tag className={styles.status} data-status={status}>
              {STATUS_LABEL[status]}
            </Tag>
            {item.invitation && (
              <span className={styles.sub}>
                {status === 'used' && item.invitation.usedAt
                  ? `Usada ${formatDateTime(item.invitation.usedAt)}`
                  : `${status === 'expired' ? 'Venció' : 'Vence'} ${formatDateTime(item.invitation.expiresAt)}`}
              </span>
            )}
          </>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      render: (_, item) => {
        const status = item.invitation?.status ?? 'none';
        return (
          <div className={styles.actions}>
            {canIssue && status !== 'used' && (
              <Button
                size="small"
                icon={<QrcodeOutlined />}
                loading={issue.isPending && issue.variables === item.householdId}
                onClick={() => generate(item.householdId)}
                aria-label={`${status === 'none' ? 'Generar' : 'Regenerar'} QR del hogar ${item.householdId}`}
              >
                {status === 'none' ? 'Generar QR' : 'Regenerar'}
              </Button>
            )}
            {status === 'active' && item.invitation && (
              <Popconfirm
                title="¿Revocar esta invitación?"
                description="El código impreso dejará de funcionar."
                okText="Revocar"
                cancelText="Cancelar"
                onConfirm={() =>
                  revoke.mutate(item.invitation!.id, {
                    onSuccess: () => void message.success('Invitación revocada.'),
                    onError: (e) => void message.error(messageOf(e)),
                  })
                }
              >
                <Button
                  size="small"
                  danger
                  icon={<StopOutlined />}
                  aria-label={`Revocar invitación del hogar ${item.householdId}`}
                >
                  Revocar
                </Button>
              </Popconfirm>
            )}
          </div>
        );
      },
    },
  ];

  if (query.isPending) return <LoadingState label="Cargando hogares de la zona…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const { summary, items } = query.data;
  if (items.length === 0) return <EmptyState title="Esta zona no tiene hogares en la edición vigente" />;

  return (
    <div className={styles.stack}>
      <ul className={styles.summary} aria-label="Resumen de invitaciones">
        {(['none', 'active', 'used', 'expired', 'revoked'] as const).map((status) => (
          <li key={status}>
            <strong>{summary[status]}</strong>
            <span>{STATUS_LABEL[status]}</span>
          </li>
        ))}
      </ul>
      {!canIssue && (
        <Alert
          type="info"
          showIcon
          title="Su rol puede consultar y revocar invitaciones. Planeación genera los códigos."
        />
      )}
      {canIssue && (
        <div className={styles.batchBar}>
          <span aria-live="polite">
            {selected.length === 0
              ? 'Marque los hogares para imprimir sus tarjetas en lote (hasta 100).'
              : `${selected.length} hogar${selected.length === 1 ? '' : 'es'} seleccionado${selected.length === 1 ? '' : 's'}`}
          </span>
          <Button
            type="primary"
            icon={<PrinterOutlined />}
            disabled={selected.length === 0 || selected.length > MAX_BATCH}
            loading={batch.isPending}
            onClick={generateBatch}
          >
            Generar e imprimir tarjetas
          </Button>
          <Button
            onClick={() =>
              setSelected(
                items
                  .filter((i) => !i.invitation || ['expired', 'revoked'].includes(i.invitation.status))
                  .slice(0, MAX_BATCH)
                  .map((i) => i.householdId),
              )
            }
          >
            Marcar los pendientes
          </Button>
        </div>
      )}
      <Table<ZoneInvitationItem>
        size="small"
        rowKey="householdId"
        columns={columns}
        dataSource={items}
        pagination={{ pageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
        scroll={{ x: 'max-content' }}
        rowSelection={
          canIssue
            ? {
                selectedRowKeys: selected,
                onChange: (keys) => setSelected(keys.map(String).slice(0, MAX_BATCH)),
                getCheckboxProps: (item) => ({
                  disabled: item.invitation?.status === 'used',
                  'aria-label': `Seleccionar hogar ${item.householdId}`,
                }),
              }
            : undefined
        }
      />
      <Dialog
        open={Boolean(single)}
        onClose={() => setSingle(null)}
        title="Invitación familiar generada"
        footer={
          single && (
            <>
              <Button
                icon={<CopyOutlined />}
                onClick={() => {
                  void navigator.clipboard?.writeText(single.url);
                  void message.success('Enlace copiado.');
                }}
              >
                Copiar enlace
              </Button>
              <Button
                type="primary"
                icon={<PrinterOutlined />}
                onClick={() => {
                  setCards([single]);
                  setPrinting(true);
                }}
              >
                Imprimir tarjeta
              </Button>
            </>
          )
        }
      >
        {single && (
          <>
            <Alert
              type="warning"
              showIcon
              title="Este código se muestra una sola vez. Imprímalo o entréguelo ahora; si lo pierde, regenere uno nuevo."
            />
            <div className={styles.preview}>
              <InvitationSheet cards={[single]} preview />
            </div>
          </>
        )}
      </Dialog>
      {printing && cards.length > 0 && (
        <PrintSheet onDone={donePrinting}>
          <InvitationSheet cards={cards} />
        </PrintSheet>
      )}
      {cards.length > 0 && !printing && !single && (
        <Panel
          title="Tarjetas generadas"
          actions={
            <Button icon={<PrinterOutlined />} onClick={() => setPrinting(true)}>
              Imprimir de nuevo
            </Button>
          }
        >
          <p className={styles.sub}>
            {cards.length} tarjeta{cards.length === 1 ? '' : 's'} listas. Los códigos solo existen en esta
            pantalla: imprímalas antes de salir.
          </p>
          <div className={styles.preview}>
            <InvitationSheet cards={cards} preview />
          </div>
        </Panel>
      )}
    </div>
  );
}

function PropertyLabelsTab({ zoneId }: { zoneId: string }) {
  const query = useQuery(queries.properties({ zoneId }));
  const [selected, setSelected] = useState<string[]>([]);
  const [labels, setLabels] = useState<PropertyLabelData[]>([]);
  const [printing, setPrinting] = useState(false);
  const donePrinting = useCallback(() => setPrinting(false), []);
  useEffect(() => setSelected([]), [zoneId]);

  async function prepare(ids: string[]) {
    const byId = new Map((query.data?.features ?? []).map((f) => [f.properties.propertyId, f.properties]));
    const next = await Promise.all(
      ids.map(async (propertyId) => ({
        propertyId,
        neighborhood: byId.get(propertyId)?.neighborhood ?? '',
        qr: await qrDataUrl(propertyQrUrl(propertyId)),
      })),
    );
    setLabels(next);
    setPrinting(true);
  }

  if (query.isPending) return <LoadingState label="Cargando inmuebles…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const rows = query.data.features.map((f) => f.properties).sort((a, b) => a.rank - b.rank);
  if (rows.length === 0) return <EmptyState title="Esta zona no tiene inmuebles" />;

  return (
    <div className={styles.stack}>
      <Alert
        type="info"
        showIcon
        title="El código del inmueble solo contiene su identificador. Al escanearlo, el equipo de campo abre el formulario de visita, con su sesión."
      />
      <div className={styles.batchBar}>
        <span aria-live="polite">
          {selected.length === 0
            ? 'Marque los inmuebles para imprimir sus etiquetas.'
            : `${selected.length} seleccionados`}
        </span>
        <Button
          type="primary"
          icon={<PrinterOutlined />}
          disabled={selected.length === 0 || selected.length > 120}
          onClick={() => void prepare(selected)}
        >
          Imprimir etiquetas
        </Button>
        <Button onClick={() => setSelected(rows.slice(0, 40).map((r) => r.propertyId))}>
          Marcar los 40 más prioritarios
        </Button>
      </div>
      <Table
        size="small"
        rowKey="propertyId"
        dataSource={rows}
        pagination={{ pageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
        scroll={{ x: 'max-content' }}
        rowSelection={{
          selectedRowKeys: selected,
          onChange: (keys) => setSelected(keys.map(String).slice(0, 120)),
          getCheckboxProps: (r) => ({ 'aria-label': `Seleccionar inmueble ${r.propertyId}` }),
        }}
        columns={[
          { title: 'Prioridad', dataIndex: 'rank', width: 90, align: 'right' },
          { title: 'Inmueble', dataIndex: 'propertyId' },
          { title: 'Barrio', dataIndex: 'neighborhood', responsive: ['md'] },
        ]}
      />
      {printing && labels.length > 0 && (
        <PrintSheet onDone={donePrinting}>
          <LabelSheet labels={labels} />
        </PrintSheet>
      )}
      {labels.length > 0 && !printing && (
        <Panel
          title="Etiquetas listas"
          actions={
            <Button icon={<PrinterOutlined />} onClick={() => setPrinting(true)}>
              Imprimir de nuevo
            </Button>
          }
        >
          <div className={styles.preview}>
            <LabelSheet labels={labels} preview />
          </div>
        </Panel>
      )}
    </div>
  );
}

/** Planner/admin: family invitation QR per household (issue, print, revoke) and property labels for field visits. */
export default function InvitationsPage() {
  const session = useQuery(sessionQuery);
  const [zoneId, setZoneId] = useState<string>();
  const canIssue = session.data?.role === 'planner';
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Planeación territorial"
        title="Códigos QR e invitaciones"
        description="Genere el código de invitación de cada hogar, imprima tarjetas por zona, siga su estado y prepare las etiquetas QR de los inmuebles para las visitas."
        actions={<ZonePicker value={zoneId} onChange={setZoneId} />}
      />
      {zoneId ? (
        <Tabs
          items={[
            {
              key: 'families',
              label: 'Invitaciones familiares',
              children: <InvitationsTab zoneId={zoneId} canIssue={canIssue} />,
            },
            {
              key: 'properties',
              label: 'Etiquetas de inmuebles',
              children: <PropertyLabelsTab zoneId={zoneId} />,
            },
          ]}
        />
      ) : (
        <LoadingState label="Cargando zonas…" />
      )}
    </PageContainer>
  );
}
