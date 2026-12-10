const int = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const factor = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const pct = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 1 });
const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

export const formatInt = (n: number | null | undefined) => (n == null ? '—' : int.format(n));
export const formatScore = (n: number | null | undefined) => (n == null ? '—' : dec.format(n));
/** Risk components and factors in 0–1, with two decimals and the Colombian decimal comma. */
export const formatFactor = (n: number | null | undefined) => (n == null ? '—' : factor.format(n));
export const formatPct = (share: number | null | undefined) => (share == null ? '—' : pct.format(share));
export const formatCop = (n: number | null | undefined) => (n == null ? '—' : cop.format(n));
export const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateTime.format(d);
};
