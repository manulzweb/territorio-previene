/** Characters that make spreadsheets evaluate a cell as a formula (CSV/formula injection, AUDIT-2026-12-09 M-07). */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Escapes one CSV cell: text starting with = + - @ tab or CR gets a leading apostrophe so spreadsheets
 * show it as text; then RFC 4180 quoting. Numbers are written as-is (they are never formulas).
 */
export function csvCell(v: string | number): string {
  let t = String(v);
  if (typeof v === "string" && FORMULA_PREFIX.test(t)) t = `'${t}`;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
