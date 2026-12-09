import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCostReferences } from "./costs.js";
import { buildPlan, zoneIdsOf } from "./plan.engine.js";
import { RISK_PORT, RiskProfileMismatchError, RiskUnavailableError, type RiskPort } from "./risk.port.js";
import { checkConsistency } from "./simulation.js";
import type {
  CostReference, PlanOptions, PlanResult, PlanSimulationResult, PlanZone, PlanZoneDetail, RiskEdition, RiskFactors, WorkQuantities,
} from "./types.js";

/** Raw body of `POST /simulations` (validated here; see PlanSimulationRequest in openapi.yaml). */
export interface PlanSimulationRequest {
  zoneIds?: unknown;
  factors?: unknown;
  workQuantities?: unknown;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function invalid(message: string): BadRequestException {
  return new BadRequestException({ code: "VALIDATION_ERROR", message });
}

export function withoutDetails(z: PlanZoneDetail): PlanZone {
  const { details: _details, ...rest } = z;
  return rest;
}

@Injectable()
export class PlanService {
  private readonly log = new Logger(PlanService.name);
  private readonly costReferences: CostReference[] | undefined;

  constructor(@Inject(RISK_PORT) private readonly risk: RiskPort) {
    const path = process.env.COST_REFERENCES_CSV ?? join(process.cwd(), "data", "costos_referencia.csv");
    try {
      this.costReferences = parseCostReferences(readFileSync(path, "utf-8"));
    } catch {
      this.log.warn(`Could not read ${path}: plan is returned without costing.`);
    }
  }

  private async edition(): Promise<RiskEdition> {
    let e: RiskEdition | null;
    try {
      e = await this.risk.publishedEdition();
    } catch (err) {
      if (err instanceof RiskUnavailableError) throw new ServiceUnavailableException({ code: "RISK_UNAVAILABLE", message: err.message });
      if (err instanceof RiskProfileMismatchError) throw new ConflictException({ code: "INCONSISTENT_RISK_PROFILE", message: err.message });
      throw err;
    }
    if (!e) throw new ConflictException({ code: "NO_PUBLISHED_EDITION", message: "No hay una edición de datos publicada." });
    const issues = checkConsistency(e);
    if (issues.length > 0) {
      throw new ConflictException({
        code: "INCONSISTENT_RISK_PROFILE",
        message: `El perfil de riesgo del plan no reproduce el puntaje del Risk Engine en ${issues.length} inmueble(s).`,
        details: { examples: issues.slice(0, 3) },
      });
    }
    return e;
  }

  async plan(options: PlanOptions = {}): Promise<PlanResult> {
    return buildPlan(await this.edition(), { costReferences: this.costReferences, ...options });
  }

  async zone(zoneId: string): Promise<PlanZoneDetail> {
    const zone = (await this.plan()).zones.find((z) => z.zoneId === zoneId);
    if (!zone) throw new NotFoundException({ code: "NOT_FOUND", message: `La zona ${zoneId} no existe en la edición vigente.` });
    return zone;
  }

  /** What-if simulation of the plan: persists nothing; assumptions are editable. */
  async simulate(req: PlanSimulationRequest): Promise<PlanSimulationResult> {
    const e = await this.edition();
    const options: PlanOptions = { costReferences: this.costReferences };

    if (req.zoneIds !== undefined) {
      if (!Array.isArray(req.zoneIds) || !req.zoneIds.every((z): z is string => typeof z === "string")) {
        throw invalid("`zoneIds` debe ser una lista de códigos de zona.");
      }
      const known = new Set(zoneIdsOf(e));
      const unknown = req.zoneIds.filter((z) => !known.has(z));
      if (unknown.length > 0) throw invalid(`Zonas desconocidas: ${unknown.join(", ")}`);
      options.zoneIds = req.zoneIds;
    }

    if (req.factors !== undefined) {
      if (!isObject(req.factors)) throw invalid("`factors` debe ser un objeto {hazard, physicalVulnerability}.");
      const partial: Partial<RiskFactors> = {};
      for (const key of ["hazard", "physicalVulnerability"] as const) {
        const v = req.factors[key];
        if (v === undefined) continue;
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
          throw invalid(`El factor ${key} debe ser un número entre 0 y 1 (multiplicador de reducción).`);
        }
        partial[key] = v;
      }
      options.factors = partial;
    }

    if (req.workQuantities !== undefined) {
      if (!isObject(req.workQuantities)) throw invalid("`workQuantities` debe ser un objeto por zona.");
      const quantities: Record<string, WorkQuantities> = {};
      for (const [zoneId, q] of Object.entries(req.workQuantities)) {
        if (!isObject(q)) throw invalid(`workQuantities.${zoneId} debe ser {linearMeters?, hectares?}.`);
        const w: WorkQuantities = {};
        for (const key of ["linearMeters", "hectares"] as const) {
          const v = q[key];
          if (v === undefined) continue;
          if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw invalid(`workQuantities.${zoneId}.${key} debe ser un número ≥ 0.`);
          w[key] = v;
        }
        quantities[zoneId] = w;
      }
      options.workQuantities = quantities;
    }

    const { peopleByLevelBefore: _peopleByLevelBefore, zones, ...result } = buildPlan(e, options);
    return { ...result, label: "hypothetical_simulation", zones: zones.map(withoutDetails) };
  }
}
