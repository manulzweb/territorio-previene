import dayjs from 'dayjs';
import 'dayjs/locale/es';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);
dayjs.locale('es');

export const LOCALE = 'es-CO';
export const TIME_ZONE = 'America/Bogota';

const nf = new Intl.NumberFormat(LOCALE);
const nf1 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pf = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 });

export const formatInt = (n: number): string => nf.format(n);
export const formatScore = (n: number): string => nf1.format(n);
export const formatPercent = (ratio: number): string => pf.format(ratio);

export function formatDateTime(iso: string): string {
  return dayjs(iso).tz(TIME_ZONE).format('DD/MM/YYYY HH:mm');
}
export function formatDate(iso: string): string {
  return dayjs(iso).tz(TIME_ZONE).format('DD/MM/YYYY');
}
