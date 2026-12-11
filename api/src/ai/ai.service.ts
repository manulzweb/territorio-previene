import { BadRequestException, HttpException, Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { showPeople } from "../common/privacy.js";
import { PlanService } from "../plan/plan.service.js";
import type { PlanZone } from "../plan/types.js";
import { MEASURE_LABEL } from "../plan/plan.engine.js";
import {
  QvacNotConfiguredError, QvacUnavailableError,
  type ChatMessage, type ChatTool, type QvacClient,
} from "./qvac.client.js";

export const QVAC_CLIENT = Symbol("QVAC_CLIENT");

export const BRIEF_KINDS = ["explain", "notice"] as const;
export type BriefKind = (typeof BRIEF_KINDS)[number];

export interface AiAnswer {
  text: string;
  model: string;
  /** Herramientas del plan que el modelo consultó (trazabilidad). */
  toolsUsed: string[];
  provenance: "local_inference";
}

const MAX_TOOL_ROUNDS = 4;
const MAX_CONCURRENT = 2;

const SYSTEM = [
  "Eres PrevIA, asistente de prevención de riesgo del territorio para la Alcaldía de Barranquilla.",
  "Responde siempre en español claro, sin jerga técnica y en pocas frases.",
  "Usa EXCLUSIVAMENTE las cifras que recibes de las herramientas o del contexto; si falta un dato, dilo.",
  "Nunca inventes cifras, nombres de personas ni direcciones. No des instrucciones médicas ni legales.",
  "La reubicación reduce la exposición de las personas, pero el riesgo físico del sitio original persiste.",
].join(" ");

/** Hechos agregados de una zona: nunca incluye datos personales ni identificadores de hogares. */
export function zoneFacts(z: PlanZone) {
  return {
    zona: z.zoneId,
    nombre: z.zoneName ?? z.zoneId,
    amenaza: z.hazardType ?? null,
    prioridad: z.priority,
    medida_principal: MEASURE_LABEL[z.measure],
    regla: z.rule,
    inmuebles: z.propertyCount,
    ...(showPeople() ? { personas: z.peopleCount, personas_que_salen_de_critico: z.target.criticalPeopleLowered } : {}),
    altos_y_criticos: z.highCriticalProperties,
    porcentaje_altos_y_criticos: Math.round(z.highCriticalShare * 1000) / 10,
    criticos_antes: z.target.criticalBefore,
    criticos_despues: z.target.criticalAfter,
    criticos_se_mitigan: z.target.criticalMitigated,
    criticos_se_reubican: z.target.criticalRelocated,
    hogares_alcanzables_por_aviso: z.reachableHouseholds,
    visitas_tecnicas_pendientes: z.technicalVisits,
    costo_conocido_cop: z.cost?.knownTotalCop ?? null,
    costo_completo: z.cost?.complete ?? null,
  };
}

const TOOLS: ChatTool[] = [
  {
    type: "function",
    function: {
      name: "get_priority_zones",
      description: "Lista las zonas del plan de prevención ordenadas por prioridad, con su medida principal y sus cifras agregadas.",
      parameters: { type: "object", properties: { limit: { type: "integer", description: "Cuántas zonas devolver (por defecto 5)" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "get_zone_plan",
      description: "Devuelve el plan de una zona (por ejemplo ZI-01): medida, críticos que se mitigan o reubican y costo.",
      parameters: { type: "object", properties: { zone_id: { type: "string", description: "Código de la zona, p. ej. ZI-01" } }, required: ["zone_id"] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_plan_totals",
      description: "Totales del plan completo: zonas, inmuebles, críticos antes y después, cuántos se mitigan y cuántos se reubican.",
      parameters: { type: "object", properties: {} },
    },
  },
];

@Injectable()
export class AiService {
  private active = 0;

  constructor(private readonly plan: PlanService, @Inject(QVAC_CLIENT) private readonly qvac: QvacClient) {}

  status() {
    return { configured: this.qvac.configured, model: this.qvac.configured ? this.qvac.model : null, provenance: "local_inference" as const };
  }

  /** Texto para una zona: explicación para el equipo técnico o borrador de aviso comunitario (siempre revisado por una persona). */
  async brief(zoneId: string, kind: unknown): Promise<AiAnswer> {
    if (!BRIEF_KINDS.includes(kind as BriefKind)) {
      throw new BadRequestException({ code: "VALIDATION_ERROR", message: "kind debe ser 'explain' o 'notice'." });
    }
    const zone = await this.plan.zone(zoneId);
    const { details: _details, ...summary } = zone;
    const facts = JSON.stringify(zoneFacts(summary));
    const task =
      kind === "explain"
        ? "Explica en máximo 6 frases por qué esta zona tiene esa prioridad y qué medida se recomienda, para un funcionario que no es técnico. Termina con la advertencia sobre el riesgo físico si hay reubicaciones."
        : "Redacta un borrador de aviso para las familias de esta zona (máximo 60 palabras, tono calmado y claro, sin alarmar, sin cifras de riesgo individuales). Indica que es un borrador para revisión humana antes de enviarse.";
    return this.run([{ role: "system", content: SYSTEM }, { role: "user", content: `${task}\n\nDatos de la zona (JSON): ${facts}` }], false);
  }

  /** Pregunta libre sobre el plan: el modelo decide qué herramienta de solo lectura consultar (tool calling). */
  async ask(question: unknown): Promise<AiAnswer> {
    if (typeof question !== "string" || question.trim().length < 3 || question.length > 500) {
      throw new BadRequestException({ code: "VALIDATION_ERROR", message: "La pregunta debe tener entre 3 y 500 caracteres." });
    }
    return this.run([{ role: "system", content: SYSTEM }, { role: "user", content: question.trim() }], true);
  }

  private async run(messages: ChatMessage[], withTools: boolean): Promise<AiAnswer> {
    if (!this.qvac.configured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "La inferencia local QVAC no está configurada (QVAC_BASE_URL y QVAC_API_KEY)." });
    }
    if (this.active >= MAX_CONCURRENT) {
      throw new HttpException({ code: "AI_BUSY", message: "El asistente está ocupado; intente de nuevo en unos segundos." }, 429);
    }
    this.active += 1;
    const toolsUsed: string[] = [];
    try {
      const convo = [...messages];
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const last = round === MAX_TOOL_ROUNDS;
        const out = await this.qvac.chat(convo, withTools && !last ? { tools: TOOLS } : {});
        if (out.toolCalls.length === 0) {
          if (!out.content) throw new QvacUnavailableError("El modelo no devolvió texto.");
          return { text: out.content, model: out.model, toolsUsed, provenance: "local_inference" };
        }
        convo.push({ role: "assistant", content: out.content || null, tool_calls: out.toolCalls });
        for (const call of out.toolCalls) {
          toolsUsed.push(call.function.name);
          convo.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(await this.runTool(call.function.name, call.function.arguments)) });
        }
      }
      throw new QvacUnavailableError("El modelo no terminó de responder.");
    } catch (err) {
      if (err instanceof QvacNotConfiguredError) {
        throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: err.message });
      }
      if (err instanceof QvacUnavailableError) {
        throw new HttpException({ code: "AI_UNAVAILABLE", message: err.message }, 502);
      }
      throw err;
    } finally {
      this.active -= 1;
    }
  }

  /** Herramientas de solo lectura sobre el plan; los errores vuelven al modelo como texto, no rompen la conversación. */
  private async runTool(name: string, rawArgs: string): Promise<unknown> {
    let args: Record<string, unknown> = {};
    try {
      args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
    } catch {
      return { error: "Argumentos inválidos." };
    }
    try {
      const result = await this.plan.plan();
      if (name === "get_priority_zones") {
        const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 14);
        return result.zones.slice(0, limit).map((z) => zoneFacts(z));
      }
      if (name === "get_zone_plan") {
        const zone = result.zones.find((z) => z.zoneId.toLowerCase() === String(args.zone_id ?? "").toLowerCase());
        return zone ? zoneFacts(zone) : { error: `No existe la zona ${String(args.zone_id)}.` };
      }
      if (name === "get_plan_totals") {
        const s = result.summary;
        return {
          zonas: s.zoneCount, inmuebles: s.propertyCount, ...(showPeople() ? { personas: s.peopleCount, personas_que_salen_de_critico: s.target.criticalPeopleLowered } : {}),
          criticos_antes: s.target.criticalBefore, criticos_despues: s.target.criticalAfter,
          criticos_se_mitigan: s.target.criticalMitigated, criticos_se_reubican: s.target.criticalRelocated,
        };
      }
      return { error: `Herramienta desconocida: ${name}.` };
    } catch (err) {
      return { error: err instanceof HttpException ? String((err.getResponse() as { message?: string }).message ?? err.message) : "Plan no disponible." };
    }
  }
}
