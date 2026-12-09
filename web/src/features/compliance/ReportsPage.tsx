import { allZonesReportUrl, useZones, zoneReportUrl } from './api';
import { Card, ErrorNotice, Loading, PageHeader } from './ui';
import { buttonClass } from './styles';

const MEASURE_LABEL = {
  relocate: 'Reubicar',
  mitigate: 'Mitigar',
  monitor_control: 'Vigilar y controlar',
  communicate: 'Comunicar',
} as const;

/** PDF reports per zone for the challenge presentation (planner and admin). */
export default function ReportsPage() {
  const zones = useZones();
  return (
    <div className="mx-auto max-w-5xl p-4">
      <PageHeader
        title="Reportes PDF por zona"
        subtitle="Distribución del riesgo y plan de prevención (reubicar, mitigar, vigilar y controlar, comunicar) de cada zona, listos para presentar. Cada descarga queda en la bitácora."
        actions={
          <a className={buttonClass()} href={allZonesReportUrl()} download>
            Descargar todas las zonas
          </a>
        }
      />
      {zones.isPending ? (
        <Loading />
      ) : zones.isError ? (
        <ErrorNotice error={zones.error} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Zonas en orden de intervención">
          {[...zones.data]
            .sort((a, b) => a.priority - b.priority)
            .map((z) => (
              <li key={z.zoneId}>
                <Card className="flex h-full flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Prioridad {z.priority}
                      </p>
                      <h2 className="text-base font-semibold text-slate-900">{z.zoneName ?? z.zoneId}</h2>
                      <p className="text-xs text-slate-500">{z.zoneId}</p>
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {MEASURE_LABEL[z.measure]}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">
                    {z.target?.criticalBefore ?? 0} inmuebles críticos hoy → {z.target?.criticalAfter ?? 0}{' '}
                    con el plan · {Math.round((z.highCriticalShare ?? 0) * 100)} % altos o críticos
                  </p>
                  <a
                    className={`${buttonClass('secondary')} mt-auto`}
                    href={zoneReportUrl(z.zoneId)}
                    download
                  >
                    Descargar PDF de {z.zoneId}
                  </a>
                </Card>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
