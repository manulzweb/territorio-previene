/** Tailwind class helpers and formatters shared by the compliance screens. */
const BUTTON = {
  primary: 'bg-[#123B5D] text-white hover:bg-[#0d2c46] focus-visible:outline-[#123B5D]',
  secondary:
    'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:outline-slate-500',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 focus-visible:outline-red-600',
} as const;

export function buttonClass(variant: keyof typeof BUTTON = 'primary') {
  return `inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON[variant]}`;
}

export type ButtonVariant = keyof typeof BUTTON;

export const inputClass =
  'min-h-10 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#123B5D] focus:outline-none focus:ring-2 focus:ring-[#123B5D]/30';

/** "9 dic 2026, 17:05" in Bogotá time. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}
