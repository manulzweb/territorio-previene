/** Contract `QualityReport` (docs/contracts/openapi.yaml), written by the pipeline as quality_report.json. */
export interface QualityStep {
  step: number;
  name: string;
  rule: string;
  affected: number;
  rowsAfter: number;
  ids?: string[];
  unresolved?: string[];
  noCanonicalForm?: string[];
  details?: Record<string, number>;
  propertiesWithImputedData?: number;
  unvisited?: number;
  propertiesWithoutValidZone?: string[];
  propertiesWithInconsistentPeople?: string[];
}

export interface QualityReport {
  summary: {
    propertiesReceived: number; propertiesValid: number; households: number; people: number; zones: number;
    duplicates: number; coordinatesCorrected: number; neighborhoodsNormalized: number; blanksHandled: number;
    newConstructions2026: number; newConstructions2026Unvisited: number;
  };
  steps: QualityStep[];
}

const step = (r: QualityReport | null | undefined, n: number): QualityStep | undefined => r?.steps?.find((s) => s.step === n);

/** Severe issues that require a justification to publish in production (D-031). They never block publishing. */
export function severeIssues(report: QualityReport | null | undefined): string[] {
  const valid = report?.summary?.propertiesValid || 1;
  const imputed = step(report, 5)?.propertiesWithImputedData ?? 0;
  const final = step(report, 7);
  const unresolved = step(report, 3)?.unresolved ?? [];
  const out: string[] = [];
  // Messages are shown to the user: Spanish.
  if (imputed / valid > 0.1) out.push(`Más del 10 % de inmuebles con dato imputado (${imputed} de ${valid})`);
  if (final?.propertiesWithoutValidZone?.length) out.push(`${final.propertiesWithoutValidZone.length} inmuebles con zona inexistente`);
  if (final?.propertiesWithInconsistentPeople?.length) {
    out.push(`${final.propertiesWithInconsistentPeople.length} inmuebles con personas inconsistentes con sus hogares`);
  }
  if (unresolved.length) out.push(`${unresolved.length} coordenadas fuera de rango sin resolver`);
  return out;
}

/** Duplicated property ids discarded by the pipeline (step 2). */
export const discardedDuplicates = (report: QualityReport | null | undefined): string[] => step(report, 2)?.ids ?? [];
