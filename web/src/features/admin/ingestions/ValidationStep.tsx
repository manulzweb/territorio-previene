import styles from '../Operations.module.css';
import { useQuery } from '@tanstack/react-query';
import { Alert, Input } from 'antd';
import { QualityFunnel } from '../QualityFunnel';
import { useMemo, useState } from 'react';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { Ingestion } from '@/lib/api/types';
import { label } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { Stat } from '@/ui/Stat';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { PROBLEM_LABEL } from './model';

const PAGE = 15;

function RecordsTable({ ingestionId }: { ingestionId: string }) {
  const q = useQuery(queries.ingestionErrors(ingestionId));
  const [problem, setProblem] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  return (
    <QueryBoundary query={q}>
      {(d) => (
        <RecordsView
          records={d.records}
          problem={problem}
          search={search}
          page={page}
          onProblem={(p) => {
            setProblem(p);
            setPage(0);
          }}
          onSearch={(s) => {
            setSearch(s);
            setPage(0);
          }}
          onPage={setPage}
        />
      )}
    </QueryBoundary>
  );
}

function RecordsView({
  records,
  problem,
  search,
  page,
  onProblem,
  onSearch,
  onPage,
}: {
  records: { id: string; table: string; problem: string; fields?: Record<string, string> }[];
  problem: string;
  search: string;
  page: number;
  onProblem: (p: string) => void;
  onSearch: (s: string) => void;
  onPage: (p: number) => void;
}) {
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of records) m.set(r.problem, (m.get(r.problem) ?? 0) + 1);
    return m;
  }, [records]);
  const filtered = records.filter(
    (r) =>
      (problem === 'all' || r.problem === problem) &&
      (!search || r.id.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);
  if (!records.length) return <EmptyState title="Ningún registro requirió corrección" />;
  return (
    <div className={styles.stack}>
      <div className={styles.controlRow} role="group" aria-label="Filtrar por problema">
        <Button size="sm" variant={problem === 'all' ? 'primary' : 'ghost'} onClick={() => onProblem('all')}>
          Todos ({formatInt(records.length)})
        </Button>
        {[...counts].map(([p, n]) => (
          <Button
            key={p}
            size="sm"
            variant={problem === p ? 'primary' : 'ghost'}
            onClick={() => onProblem(p)}
          >
            {label(PROBLEM_LABEL, p)} ({formatInt(n)})
          </Button>
        ))}
        <Input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Buscar ID…"
          aria-label="Buscar registro por ID"
          className={styles.search}
        />
      </div>
      <div className={styles.overflow}>
        <table className={table.root}>
          <thead>
            <tr>
              <th className={table.th}>ID</th>
              <th className={table.th}>Problema</th>
              <th className={table.th}>Datos mínimos</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={`${r.id}-${r.problem}-${n}`} className={table.tr}>
                <td className={`${table.td} ${styles.numeric} ${styles.muted}`}>{r.id}</td>
                <td className={`${table.td} ${styles.muted}`}>{label(PROBLEM_LABEL, r.problem)}</td>
                <td className={`${table.td} ${styles.muted}`}>
                  {Object.entries(r.fields ?? {})
                    .map(([k, v]) => `${k === 'zoneId' ? 'Zona' : k === 'neighborhood' ? 'Barrio' : k}: ${v}`)
                    .join(' · ') || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.actionBar}>
        <span>
          {formatInt(filtered.length)} registros · página {page + 1} de {pages}
        </span>
        <div className={styles.controlRow}>
          <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => onPage(page - 1)}>
            Anterior
          </Button>
          <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>
            Siguiente
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Step 2: pipeline result (915 → 910 on the sample), severe issues and the records it corrected. */
export function ValidationStep({ ingestion }: { ingestion: Ingestion }) {
  const s = ingestion.report?.summary;
  const severe = ingestion.severeIssues ?? [];
  return (
    <div className={styles.stack}>
      <div className={styles.metrics}>
        <Stat
          label="Inmuebles válidos"
          value={formatInt(s?.propertiesValid)}
          hint={`de ${formatInt(s?.propertiesReceived)} recibidos`}
          tone="accent"
        />
        <Stat
          label="Duplicados descartados"
          value={formatInt(s?.duplicates)}
          hint="Se conserva un registro"
        />
        <Stat
          label="Correcciones marcadas"
          value={formatInt((s?.coordinatesCorrected ?? 0) + (s?.neighborhoodsNormalized ?? 0))}
          hint={`${formatInt(s?.coordinatesCorrected)} coordenadas · ${formatInt(s?.neighborhoodsNormalized)} barrios`}
        />
        <Stat
          label="Vacíos imputados"
          value={formatInt(s?.blanksHandled)}
          hint={`${formatInt(s?.households)} hogares · ${formatInt(s?.zones)} zonas`}
        />
      </div>
      {severe.length > 0 ? (
        <Alert
          type="error"
          showIcon
          title="Problemas graves de calidad"
          description={
            <>
              <ul className={styles.notes}>
                {severe.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
              <p>
                No bloquean la publicación, pero en modo producción exigen una justificación que queda
                auditada.
              </p>
            </>
          }
        />
      ) : (
        <Alert type="success" showIcon title="Sin problemas graves de calidad." />
      )}
      <section aria-label="Pasos del pipeline de calidad">
        <h3 className={styles.subheading}>Embudo del pipeline</h3>
        {ingestion.report && <QualityFunnel report={ingestion.report} />}
      </section>
      <section aria-label="Registros corregidos o marcados">
        <p className={styles.subheading}>Registros corregidos o marcados (solo campos mínimos)</p>
        <RecordsTable ingestionId={ingestion.id} />
      </section>
    </div>
  );
}
