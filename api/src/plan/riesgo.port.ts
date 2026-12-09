import type { EdicionRiesgo } from "./tipos.js";

export const RIESGO_PORT = "RIESGO_PORT";

/**
 * Puerto por el que el plan consume el Risk Engine (contrato en BOARD.md, *Contratos vigentes*).
 * Devuelve la edición publicada con su riesgo calculado, o null si no hay edición publicada.
 * Lanza `RiesgoNoDisponibleError` si la edición no tiene resultados de riesgo.
 */
export interface RiesgoPort {
  edicionVigente(): Promise<EdicionRiesgo | null>;
}

export class RiesgoNoDisponibleError extends Error {}
