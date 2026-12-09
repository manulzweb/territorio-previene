import { describe, expect, it } from "vitest";
import { CONFIG_PLAN_1 } from "../../src/plan/config.js";
import { costearZona, leerCostosCsv, sumarCostos } from "../../src/plan/costos.js";
import { derivarRRef } from "../../src/plan/pg-riesgo.adapter.js";
import { construirPlan, indicePrioridad } from "../../src/plan/plan.engine.js";
import { asignarMedidasZona } from "../../src/plan/reglas.js";
import { aplicarEfectos, nivelDe, puntajeDe, verificarConsistencia } from "../../src/plan/simulacion.js";
import { ALTO, BAJO, CRITICO, MEDIO, PERFIL, edicion, inmueble } from "./fabrica.js";
import { readFileSync } from "node:fs";

const cfg = CONFIG_PLAN_1;

describe("fórmula y niveles (misma que OFICIAL-1)", () => {
  it("calcula a mano 68.4 para el inmueble crítico de prueba", () => {
    expect(puntajeDe(CRITICO, PERFIL)).toBeCloseTo(68.4, 10);
    expect(nivelDe(68.4, PERFIL)).toBe("critico");
  });
  it("respeta los cortes en el límite inferior de cada nivel", () => {
    expect([19.99, 20, 39.99, 40, 59.99, 60].map((p) => nivelDe(p, PERFIL))).toEqual(["bajo", "medio", "medio", "alto", "alto", "critico"]);
  });
  it("topa el puntaje en 100", () => {
    expect(puntajeDe({ A: 1, VF: 1, VS: 1, E: 1 }, { ...PERFIL, rRef: 0.5 })).toBe(100);
  });
  it("mitigar (A×0.6, VF×0.5) lleva 68.4 a 28.08", () => {
    const c = aplicarEfectos(CRITICO, ["amenaza_reducida", "vulnerabilidad_fisica_reducida"], cfg.coeficientes);
    expect(puntajeDe(c, PERFIL)).toBeCloseTo(28.08, 10);
  });
  it("reubicar lleva E a 0 y el puntaje a 0", () => {
    expect(puntajeDe(aplicarEfectos(CRITICO, ["exposicion_cero"], cfg.coeficientes), PERFIL)).toBe(0);
  });
  it("verificarConsistencia detecta un puntaje guardado que no coincide", () => {
    const i = inmueble("I", "Z", CRITICO);
    expect(verificarConsistencia(edicion([i]))).toEqual([]);
    expect(verificarConsistencia(edicion([{ ...i, puntaje: 50 }]))).toHaveLength(1);
  });
  it("derivarRRef recupera R_ref ignorando filas con tope", () => {
    const filas = [inmueble("a", "Z", CRITICO), inmueble("b", "Z", MEDIO), inmueble("c", "Z", { A: 1, VF: 1, VS: 1, E: 1 })];
    expect(derivarRRef(filas, 0.6, 0.4)).toBeCloseTo(1, 10);
  });
});

describe("reglas por inmueble (docs/sdd/10)", () => {
  // Zona con 2 de 4 inmuebles críticos/altos (50 % ≥ 15 %) → mitiga.
  const zonaAlta = (extraCritico = {}) => [
    inmueble("C1", "Z", CRITICO, extraCritico),
    inmueble("A1", "Z", ALTO),
    inmueble("M1", "Z", MEDIO),
    inmueble("B1", "Z", BAJO),
  ];
  const por = (xs: ReturnType<typeof asignarMedidasZona>, id: string) => xs.find((a) => a.idInmueble === id);

  it("R2 mitiga críticos y altos en zonas con ≥ 15 % y comunica los medios", () => {
    const a = asignarMedidasZona(zonaAlta(), cfg);
    expect(por(a, "C1")?.medidas).toEqual(["mitigar"]);
    expect(por(a, "A1")?.medidas).toEqual(["mitigar"]);
    expect(por(a, "M1")?.medidas).toEqual(["comunicar"]);
    expect(por(a, "B1")).toBeUndefined();
  });
  it("no mitiga bajo el umbral (1 de 8 = 12.5 %): el crítico solo se comunica", () => {
    const z = [inmueble("C1", "Z", CRITICO), ...Array.from({ length: 7 }, (_, k) => inmueble(`B${k}`, "Z", BAJO))];
    expect(por(asignarMedidasZona(z, cfg), "C1")?.medidas).toEqual(["comunicar"]);
  });
  it("R1 reubica un crítico a ≤ 30 m del cauce (inundación) y deja E=0", () => {
    const a = por(asignarMedidasZona(zonaAlta({ distanciaCauceM: 30 }), cfg), "C1");
    expect(a?.medidaPrincipal).toBe("reubicar");
    expect(a?.efectos).toEqual(["exposicion_cero"]);
  });
  it("R1 no reubica a 31 m, ni a un alto aunque esté pegado al cauce", () => {
    expect(por(asignarMedidasZona(zonaAlta({ distanciaCauceM: 31 }), cfg), "C1")?.medidaPrincipal).toBe("mitigar");
    const alto = [inmueble("A1", "Z", ALTO, { distanciaCauceM: 5 })];
    expect(por(asignarMedidasZona(alto, cfg), "A1")?.medidaPrincipal).toBe("mitigar");
  });
  it("R1 usa la variable de cada amenaza: pendiente ≥ 45 % en deslizamiento, vegetación ≤ 15 m en incendio", () => {
    const d = asignarMedidasZona([inmueble("D", "Z", CRITICO, { tipoAmenaza: "deslizamiento", pendientePct: 45 })], cfg);
    const f = asignarMedidasZona([inmueble("F", "Z", CRITICO, { tipoAmenaza: "incendio_forestal", distanciaVegetacionM: 15 })], cfg);
    const noAplica = asignarMedidasZona([inmueble("N", "Z", CRITICO, { tipoAmenaza: "deslizamiento", distanciaCauceM: 5, pendientePct: 10 })], cfg);
    expect(d[0].medidaPrincipal).toBe("reubicar");
    expect(f[0].medidaPrincipal).toBe("reubicar");
    expect(noAplica[0].medidaPrincipal).toBe("mitigar");
  });
  it("R1 reubica con ≥ 4 eventos previos sea cual sea la amenaza", () => {
    expect(por(asignarMedidasZona(zonaAlta({ eventosPrevios: 4 }), cfg), "C1")?.medidaPrincipal).toBe("reubicar");
    expect(por(asignarMedidasZona(zonaAlta({ eventosPrevios: 3 }), cfg), "C1")?.medidaPrincipal).toBe("mitigar");
  });
  it("el mejoramiento (VF×0.5) solo aplica a estado malo/regular y no a datos imputados", () => {
    const efectos = (extra: object) => por(asignarMedidasZona(zonaAlta(extra), cfg), "C1")?.efectos;
    expect(efectos({ estadoEstructural: "Malo" })).toEqual(["amenaza_reducida", "vulnerabilidad_fisica_reducida"]);
    expect(efectos({ estadoEstructural: "Regular" })).toContain("vulnerabilidad_fisica_reducida");
    expect(efectos({ estadoEstructural: "Bueno" })).toEqual(["amenaza_reducida"]);
    expect(efectos({ estadoEstructural: "Sin dato", banderas: ["dato_imputado"] })).not.toContain("vulnerabilidad_fisica_reducida");
  });
  it("R3 vigila construcción nueva sin visita, informal ≥ medio e imputados ≥ alto; sin cambio de puntaje", () => {
    const z = [
      inmueble("N", "Z", BAJO, { banderas: ["construccion_nueva_sin_visita"] }),
      inmueble("I", "Z", MEDIO, { tipoOcupacion: "Informal" }),
      inmueble("IB", "Z", BAJO, { tipoOcupacion: "Informal" }),
      inmueble("D", "Z", ALTO, { banderas: ["dato_imputado"] }),
      inmueble("DM", "Z", MEDIO, { banderas: ["dato_imputado"] }),
    ];
    const a = asignarMedidasZona(z, cfg);
    expect(por(a, "N")?.medidas).toEqual(["vigilar_controlar"]);
    expect(por(a, "N")?.efectos).toEqual([]);
    expect(por(a, "I")?.medidas).toEqual(["vigilar_controlar", "comunicar"]);
    expect(por(a, "IB")).toBeUndefined();
    expect(por(a, "D")?.medidas).toContain("vigilar_controlar");
    expect(por(a, "DM")?.medidas).toEqual(["comunicar"]);
  });
});

describe("plan por zona", () => {
  // ZA: 1 crítico reubicable + 1 crítico mitigable; ZB: 1 crítico; ZC: solo medios y bajos.
  const ed = edicion([
    inmueble("A1", "ZA", CRITICO, { distanciaCauceM: 10, personas: 5, menores5: 2 }),
    inmueble("A2", "ZA", CRITICO, { personas: 3, estadoEstructural: "Malo", adultosMayores: 1 }),
    inmueble("A3", "ZA", MEDIO),
    inmueble("B1", "ZB", CRITICO, { personas: 2 }),
    inmueble("B2", "ZB", BAJO), inmueble("B3", "ZB", BAJO), inmueble("B4", "ZB", BAJO), inmueble("B5", "ZB", BAJO),
    inmueble("C1", "ZC", MEDIO), inmueble("C2", "ZC", BAJO),
  ]);

  it("ordena zonas por índice de prioridad (docs/sdd/10) y numera la prioridad", () => {
    const p = construirPlan(ed);
    expect(p.zonas.map((z) => z.id_zona)).toEqual(["ZA", "ZB", "ZC"]);
    expect(p.zonas.map((z) => z.prioridad)).toEqual([1, 2, 3]);
    const ip = (z: string) => indicePrioridad(ed.inmuebles.filter((i) => i.idZona === z));
    // ZA: 68.4·(1+2/5) + 68.4·(1+1/3); ZB: 68.4·1; ZC: sin altos/críticos → 0.
    expect(ip("ZA")).toBeCloseTo(68.4 * 1.4 + 68.4 * (1 + 1 / 3), 8);
    expect(p.zonas[0].indicePrioridad).toBeCloseTo(ip("ZA"), 10);
    expect(p.zonas[2].indicePrioridad).toBe(0);
  });
  it("desempata por más críticos, luego más personas, luego código", () => {
    const igual = edicion([
      inmueble("X1", "ZY", CRITICO, { personas: 1 }), inmueble("X2", "ZX", CRITICO, { personas: 1 }),
      inmueble("P1", "ZP", CRITICO, { personas: 1 }),
    ]);
    expect(construirPlan(igual).zonas.map((z) => z.id_zona)).toEqual(["ZP", "ZX", "ZY"]);
    const masPersonas = edicion([inmueble("X1", "ZY", CRITICO, { personas: 1 }), inmueble("X2", "ZX", CRITICO, { personas: 9 })]);
    // IP distinto por vulnerables = 0 → igual; más personas gana.
    expect(construirPlan(masPersonas).zonas.map((z) => z.id_zona)).toEqual(["ZX", "ZY"]);
  });
  it("calcula la meta de ZA: 2 críticos bajan, 8 personas, uno por reubicación y otro por mitigación", () => {
    const za = construirPlan(ed).zonas.find((z) => z.id_zona === "ZA");
    expect(za?.meta).toMatchObject({
      criticosAntes: 2, criticosDespues: 0, inmueblesQueBajan: 2, personasQueBajan: 8,
      inmueblesQueBajanPorReubicacion: 1, inmueblesQueBajanPorMitigacion: 1,
      personasCriticasAntes: 8, personasCriticasDespues: 0,
    });
    expect(za?.meta.vulnerablesCriticosAntes).toEqual({ menores5: 2, adultosMayores: 1, personasDiscapacidad: 0 });
    expect(za?.meta.vulnerablesCriticosDespues).toEqual({ menores5: 0, adultosMayores: 0, personasDiscapacidad: 0 });
  });
  it("A2 mitigado con malo: 68.4 → 28.08; el reubicado conserva riesgo físico", () => {
    const za = construirPlan(ed).zonas.find((z) => z.id_zona === "ZA");
    const a1 = za?.detalle.find((d) => d.idInmueble === "A1");
    const a2 = za?.detalle.find((d) => d.idInmueble === "A2");
    expect(a2?.puntajeDespues).toBeCloseTo(28.08, 10);
    expect(a2?.nivelDespues).toBe("medio");
    expect(a1?.puntajeDespues).toBe(0);
    expect(a1?.riesgoFisicoPersiste).toBe(true);
    expect(a2?.riesgoFisicoPersiste).toBe(false);
  });
  it("una zona sin medida física recibe comunicación y no tiene meta de reducción", () => {
    const zc = construirPlan(ed).zonas.find((z) => z.id_zona === "ZC");
    expect(zc?.medida).toBe("comunicar");
    expect(zc?.meta.inmueblesQueBajan).toBe(0);
    expect(zc?.regla.startsWith("R4")).toBe(true);
  });
  it("la medida principal de la zona la define el riesgo alto/crítico, no el número de inmuebles medios", () => {
    const e = edicion([
      inmueble("C1", "Z", CRITICO, { distanciaCauceM: 10 }), inmueble("C2", "Z", CRITICO, { distanciaCauceM: 10 }),
      ...Array.from({ length: 6 }, (_, k) => inmueble(`M${k}`, "Z", MEDIO)),
    ]);
    // 6 medios a comunicar superan a los 2 críticos, pero la zona se define por los críticos (reubicar).
    expect(construirPlan(e).zonas[0].medida).toBe("reubicar");
  });
  it("la regla citada incluye su número y el umbral configurado, no valores fijos", () => {
    const personalizado = { ...cfg, mitigarProporcionMin: 0.3 };
    const zb = construirPlan(ed, {}, personalizado).zonas.find((z) => z.id_zona === "ZB");
    // ZB: 1 de 5 = 20 % < 30 % → no mitiga.
    expect(zb?.reglas.some((r) => r.id === "R2")).toBe(false);
    const za = construirPlan(ed, {}, personalizado).zonas.find((z) => z.id_zona === "ZA");
    expect(za?.reglas.find((r) => r.id === "R2")?.descripcion).toContain("30.0 %");
  });
  it("ordena los inmuebles de la zona por puntaje y los numera", () => {
    const za = construirPlan(ed).zonas.find((z) => z.id_zona === "ZA");
    expect(za?.detalle.map((d) => d.orden)).toEqual([1, 2, 3]);
    expect(za?.detalle.map((d) => d.idInmueble)).toEqual(["A1", "A2", "A3"]); // 68.4, 68.4 (más personas primero), 25
  });
  it("cuenta hogares comunicables y visitas técnicas", () => {
    const e = edicion([
      inmueble("M", "Z", MEDIO, { hogares: 2, hogaresAceptanNotificaciones: 1 }),
      inmueble("N", "Z", BAJO, { banderas: ["construccion_nueva_sin_visita"] }),
    ]);
    const z = construirPlan(e).zonas[0];
    expect(z.hogaresComunicables).toBe(1);
    expect(z.visitasTecnicas).toBe(1);
    expect(z.inmuebles).toBe(2);
  });
  it("es determinista", () => {
    expect(construirPlan(ed)).toEqual(construirPlan(ed));
  });
  it("coeficientes más fuertes (menores) no reducen las bajadas de nivel (monotonía) y la sensibilidad se ordena", () => {
    const fuerte = construirPlan(ed, { coeficientes: { A: 0.3, VF: 0.3 } }).resumen.meta.inmueblesQueBajan;
    const base = construirPlan(ed).resumen.meta.inmueblesQueBajan;
    const debil = construirPlan(ed, { coeficientes: { A: 0.95, VF: 0.95 } }).resumen.meta.inmueblesQueBajan;
    expect(fuerte).toBeGreaterThanOrEqual(base);
    expect(base).toBeGreaterThanOrEqual(debil);
    const [opt, b, cons] = construirPlan(ed).resumen.sensibilidad;
    expect([opt.etiqueta, b.etiqueta, cons.etiqueta]).toEqual(["optimista", "base", "conservador"]);
    expect(opt.criticosDespues).toBeLessThanOrEqual(b.criticosDespues);
    expect(b.criticosDespues).toBeLessThanOrEqual(cons.criticosDespues);
    expect(b.inmueblesQueBajan).toBe(base);
  });
  it("filtrar zonas limita el plan y la meta, pero conserva la prioridad global", () => {
    const p = construirPlan(ed, { zonas: ["ZB"] });
    expect(p.zonas).toHaveLength(1);
    expect(p.zonas[0].prioridad).toBe(2);
    expect(p.resumen.meta.criticosAntes).toBe(1);
  });
  it("el resumen suma las zonas", () => {
    const p = construirPlan(ed);
    expect(p.resumen.meta.criticosAntes).toBe(3);
    expect(p.resumen.meta.inmueblesQueBajan).toBe(p.zonas.reduce((s, z) => s + z.meta.inmueblesQueBajan, 0));
    expect(p.resumen.zonas).toBe(3);
  });
});

describe("costeo (costos de referencia ficticios)", () => {
  const costos = leerCostosCsv(readFileSync(new URL("../../data/costos_referencia.csv", import.meta.url), "utf-8"));
  const ed = edicion([
    inmueble("A1", "Z", CRITICO, { distanciaCauceM: 10 }),
    inmueble("A2", "Z", CRITICO, { estadoEstructural: "Malo" }),
    inmueble("N", "Z", BAJO, { banderas: ["construccion_nueva_sin_visita"] }),
  ]);

  it("lee las 8 filas del CSV", () => {
    expect(costos).toHaveLength(8);
    expect(costos[0].costoReferenciaCop).toBe(135000000);
  });
  it("costea reubicación, mejoramiento y visita; la obra queda sin estimar sin metros", () => {
    const z = construirPlan(ed, { costos }).zonas[0];
    const por = (c: string) => z.costo?.lineas.find((l) => l.concepto.startsWith(c));
    expect(por("Reubicación")?.subtotalCop).toBe(135000000);
    expect(por("Mejoramiento")?.subtotalCop).toBe(28000000);
    expect(por("Visita")?.subtotalCop).toBe(350000);
    expect(por("Obra de control")?.subtotalCop).toBeNull();
    expect(z.costo?.completo).toBe(false);
    expect(z.costo?.totalConocidoCop).toBe(135000000 + 28000000 + 350000);
  });
  it("con metros lineales aportados, estima la obra y el costo queda completo", () => {
    const z = construirPlan(ed, { costos, cantidadesObra: { Z: { metrosLineales: 10 } } }).zonas[0];
    const obra = z.costo?.lineas.find((l) => l.concepto.startsWith("Obra de control"));
    expect(obra?.subtotalCop).toBe(10 * 18000000);
    expect(z.costo?.completo).toBe(true);
  });
  it("no inventa costos si no se entregan referencias", () => {
    expect(construirPlan(ed).zonas[0].costo).toBeNull();
    expect(construirPlan(ed).resumen.costo).toBeNull();
  });
  it("suma costos de varias zonas por concepto", () => {
    const a = costearZona("inundacion", [{ idInmueble: "1", medidaPrincipal: "reubicar", medidas: ["reubicar"], reglas: ["R1"], efectos: ["exposicion_cero"] }], costos, undefined);
    const total = sumarCostos([a, a]);
    expect(total?.totalConocidoCop).toBe(270000000);
    expect(total?.lineas[0].cantidad).toBe(2);
  });
});
