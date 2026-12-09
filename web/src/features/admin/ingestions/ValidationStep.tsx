import { useQuery } from '@tanstack/react-query';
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
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por problema">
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
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Buscar ID…"
          aria-label="Buscar registro por ID"
          className="field ml-auto h-8 w-40 text-xs"
        />
      </div>
      <div className="overflow-x-auto">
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
                <td className={`${table.td} font-mono text-xs`}>{r.id}</td>
                <td className={`${table.td} text-xs`}>{label(PROBLEM_LABEL, r.problem)}</td>
                <td className={`${table.td} text-xs text-ink-400`}>
                  {Object.entries(r.fields ?? {})
                    .map(([k, v]) => `${k === 'zoneId' ? 'Zona' : k === 'neighborhood' ? 'Barrio' : k}: ${v}`)
                    .join(' · ') || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-ink-400">
        <span>
          {formatInt(filtered.length)} registros · página {page + 1} de {pages}
        </span>
        <div className="flex gap-1.5">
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
  const steps = ingestion.report?.steps ?? [];
  const severe = ingestion.severeIssues ?? [];
  const first = steps[0]?.rowsAfter ?? s?.propertiesReceived ?? 1;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        <div
          role="alert"
          className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-100"
        >
          <p className="font-medium">Problemas graves de calidad</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {severe.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-rose-200/80">
            No bloquean la publicación, pero en modo producción exigen una justificación que queda auditada.
          </p>
        </div>
      ) : (
        <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/5 p-3 text-sm text-emerald-100">
          Sin problemas graves de calidad.
        </p>
      )}
      <section aria-label="Pasos del pipeline de calidad">
        <p className="eyebrow mb-2">Embudo del pipeline</p>
        <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((st) => (
            <li key={st.step} className="rounded-lg border border-ink-700/60 bg-ink-850/50 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-ink-100">
                  <span className="mr-1 font-mono text-xs text-ink-400">{st.step}.</span>
                  {st.name}
                </p>
                <p className="num font-mono text-xs text-ink-300">{formatInt(st.rowsAfter)} filas</p>
              </div>
              <p className="mt-0.5 text-xs text-ink-400">{st.rule}</p>
              <div className="mt-2 h-1 rounded-full bg-ink-800" aria-hidden>
                <div
                  className="h-full rounded-full bg-accent-500/70"
                  style={{ width: `${((st.rowsAfter ?? 0) / first) * 100}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-ink-400">{formatInt(st.affected)} afectados</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Registros corregidos o marcados">
        <p className="eyebrow mb-2">Registros corregidos o marcados (solo campos mínimos)</p>
        <RecordsTable ingestionId={ingestion.id} />
      </section>
    </div>
  );
}
