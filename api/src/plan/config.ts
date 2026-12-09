import type { ConfigPlan } from "./tipos.js";

/**
 * Perfil del plan PLAN-1: umbrales y coeficientes **provisionales** de docs/sdd/10-intervention-optimizer.md
 * («a calibrar sobre el sample y validar en la mentoría 2»). Son supuestos declarados, no resultados.
 */
export const CONFIG_PLAN_1: ConfigPlan = {
  planId: "PLAN-1",
  reubicar: {
    distanciaCauceMaxM: 30,
    pendienteMinPct: 45,
    distanciaVegetacionMaxM: 15,
    eventosPreviosMin: 4,
  },
  mitigarProporcionMin: 0.15,
  estadosMejorables: ["malo", "regular"],
  ocupacionesInformales: ["informal"],
  coeficientes: { A: 0.6, VF: 0.5 },
  sensibilidad: 0.2,
};

/** Perfil de riesgo OFICIAL-1 inicial (docs/sdd/09). Solo se usa si el Risk Engine aún no expone el suyo. */
export const PESOS_OFICIAL_1 = { w1: 0.6, w2: 0.4 } as const;
export const CORTES_OFICIAL_1 = { medio: 20, alto: 40, critico: 60 } as const;

/** Claves de `costos_referencia.csv` (nombre exacto de la intervención) usadas por el costeo. */
export const CLAVES_COSTO = {
  reubicacion: "Reubicación de vivienda (VIP/VIS)",
  mejoramiento: "Mejoramiento estructural de vivienda",
  muro: "Muro de contención en ladera",
  drenaje: "Drenaje y manejo de aguas en ladera",
  obraInundacion: "Obra de control de inundaciones (canalización de cauce)",
  limpiezaCauce: "Limpieza y mantenimiento de cauce",
  cortafuego: "Franja cortafuego y limpieza de vegetación",
  visita: "Visita técnica de evaluación",
} as const;
