import { describe, expect, it } from "vitest";
import { PlanService } from "../../src/plan/plan.service.js";
import type { RiesgoPort } from "../../src/plan/riesgo.port.js";
import { RiesgoNoDisponibleError } from "../../src/plan/riesgo.port.js";
import type { EdicionRiesgo } from "../../src/plan/tipos.js";
import { ALTO, CRITICO, edicion, inmueble } from "./fabrica.js";

const ed = edicion([inmueble("A", "ZA", CRITICO), inmueble("B", "ZB", ALTO)]);
const servicio = (puerto: RiesgoPort) => new PlanService(puerto);
const con = (e: EdicionRiesgo | null): RiesgoPort => ({ edicionVigente: async () => e });

describe("PlanService", () => {
  it("devuelve 409 si no hay edición publicada", async () => {
    await expect(servicio(con(null)).plan()).rejects.toMatchObject({ status: 409 });
  });
  it("devuelve 503 si el Risk Engine aún no tiene resultados", async () => {
    const p: RiesgoPort = { edicionVigente: async () => { throw new RiesgoNoDisponibleError("sin riesgo"); } };
    await expect(servicio(p).plan()).rejects.toMatchObject({ status: 503 });
  });
  it("devuelve 409 si el perfil no reproduce los puntajes guardados", async () => {
    const mala = edicion([{ ...inmueble("A", "ZA", CRITICO), puntaje: 10 }]);
    await expect(servicio(con(mala)).plan()).rejects.toMatchObject({ status: 409 });
  });
  it("rechaza zonas desconocidas y coeficientes fuera de [0,1]", async () => {
    const s = servicio(con(ed));
    await expect(s.simular({ zonas: ["ZZ"] })).rejects.toMatchObject({ status: 400 });
    await expect(s.simular({ coeficientes: { A: 1.5 } })).rejects.toMatchObject({ status: 400 });
    await expect(s.simular({ coeficientes: { VF: "0.5" } })).rejects.toMatchObject({ status: 400 });
    await expect(s.simular({ cantidadesObra: { ZA: { metrosLineales: -1 } } })).rejects.toMatchObject({ status: 400 });
  });
  it("simula con coeficientes y zonas editables sin tocar la edición", async () => {
    const r = await servicio(con(ed)).simular({ zonas: ["ZA"], coeficientes: { A: 0.5, VF: 0.4 } });
    expect(r.zonas.map((z) => z.id_zona)).toEqual(["ZA"]);
    expect(r.supuestos.coeficientes).toEqual({ A: 0.5, VF: 0.4 });
    expect(ed.inmuebles[0].puntaje).toBeCloseTo(68.4, 10);
  });
  it("zona inexistente da 404", async () => {
    await expect(servicio(con(ed)).zona("ZZ")).rejects.toMatchObject({ status: 404 });
  });
});
