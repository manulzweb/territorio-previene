import { parse } from "csv-parse/sync";
import { COST_KEYS } from "./config.js";
import type { CostLine, CostReference, Measure, MeasureAssignment, WorkQuantities, ZoneCost } from "./types.js";

export const COST_NOTE =
  "Costos de referencia ficticios (costos_referencia.csv del sample), usados como supuestos de demostración; no son presupuestos.";

/** Reads costos_referencia.csv; its source columns (intervencion, unidad, costo_referencia_cop) are data, read as-is. */
export function parseCostReferences(content: string): CostReference[] {
  const rows = parse(content, { columns: true, skip_empty_lines: true, trim: true, bom: true }) as Record<string, string>[];
  return rows.map((r) => ({
    intervention: r.intervencion,
    unit: r.unidad,
    referenceCostCop: Number(r.costo_referencia_cop),
  }));
}

function line(refs: CostReference[], key: string, quantity: number | null, note?: string): CostLine {
  const ref = refs.find((c) => c.intervention === key);
  if (!ref || !Number.isFinite(ref.referenceCostCop)) {
    return { item: key, quantity, unit: ref?.unit ?? "", unitCostCop: null, subtotalCop: null, note: "Sin costo de referencia" };
  }
  return {
    item: key,
    quantity,
    unit: ref.unit,
    unitCostCop: ref.referenceCostCop,
    subtotalCop: quantity === null ? null : quantity * ref.referenceCostCop,
    note,
  };
}

const NO_QUANTITY = "Cantidad de obra no disponible en los datos: indíquela en la simulación para estimar el costo.";

/**
 * Zone costing. Relocation, structural improvement and visits are counted per property; slope, watercourse
 * or firebreak works depend on meters/hectares the sample does not include, so they stay unestimated
 * until whoever simulates supplies the quantity (nothing is invented).
 */
export function costZone(
  hazardType: string,
  assignments: MeasureAssignment[],
  refs: CostReference[],
  works: WorkQuantities | undefined,
): ZoneCost {
  const count = (m: Measure) => assignments.filter((a) => a.measures.includes(m)).length;
  const lines: CostLine[] = [];

  const relocations = count("relocate");
  if (relocations > 0) lines.push(line(refs, COST_KEYS.relocation, relocations, "Un costo por inmueble reubicado (una vivienda)."));

  const improvements = assignments.filter((a) => a.effects.includes("reduced_physical_vulnerability")).length;
  if (improvements > 0) lines.push(line(refs, COST_KEYS.structuralImprovement, improvements));

  if (count("mitigate") > 0) {
    const m = works?.linearMeters ?? null;
    const note = m === null ? NO_QUANTITY : undefined;
    if (hazardType === "landslide") {
      lines.push(line(refs, COST_KEYS.retainingWall, m, note), line(refs, COST_KEYS.slopeDrainage, m, note));
    } else if (hazardType === "flood") {
      lines.push(line(refs, COST_KEYS.floodControlWork, m, note), line(refs, COST_KEYS.watercourseCleaning, m, note));
    } else if (hazardType === "wildfire") {
      lines.push(line(refs, COST_KEYS.firebreak, works?.hectares ?? null, works?.hectares === undefined ? NO_QUANTITY : undefined));
    }
  }

  const visits = count("monitor_control");
  if (visits > 0) lines.push(line(refs, COST_KEYS.technicalVisit, visits, "Una visita técnica por inmueble vigilado."));

  return summarizeLines(lines);
}

export function summarizeLines(lines: CostLine[]): ZoneCost {
  return {
    knownTotalCop: lines.reduce((s, l) => s + (l.subtotalCop ?? 0), 0),
    complete: lines.every((l) => l.subtotalCop !== null),
    lines,
    note: COST_NOTE,
  };
}

export function sumCosts(costs: Array<ZoneCost | null>): ZoneCost | null {
  const valid = costs.filter((c): c is ZoneCost => c !== null);
  if (valid.length === 0) return null;
  const byItem = new Map<string, CostLine>();
  for (const c of valid) {
    for (const l of c.lines) {
      const prev = byItem.get(l.item);
      if (!prev) { byItem.set(l.item, { ...l }); continue; }
      prev.quantity = prev.quantity === null || l.quantity === null ? null : prev.quantity + l.quantity;
      prev.subtotalCop = prev.subtotalCop === null || l.subtotalCop === null ? null : prev.subtotalCop + l.subtotalCop;
    }
  }
  return summarizeLines([...byItem.values()]);
}
