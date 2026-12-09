# 09 · Motor de riesgo explicable

> **Actualización 2026-12-09 (reto oficial).** El perfil **OFICIAL-1** de esta sección reemplaza a DEMO-1 (`R = 100·H·(1+F+S)/3`, retirado). Se basa en la fórmula que propone el reto y se calcula sobre el sample (`24-reto-oficial-y-sample.md`). El resto del documento (lo que sigue a esta sección) describe la versión anterior y se conserva solo como referencia para la Capa 2 con datos reales.

## Perfil OFICIAL-1 (fórmula ponderada explicable, sin ML)

```
R_bruto = A × (w1·VF + w2·VS) × E          todas las variables en [0, 1]
Puntaje = min(100, 100 × R_bruto / R_ref)  R_ref = percentil 99 del R_bruto del sample
Valores iniciales: w1 = 0.6 (física), w2 = 0.4 (social). Pesos, escalas y cortes viven en un perfil versionado (`method_id`).
```
Por qué no ML: con 910 inmuebles sintéticos no existe verdad terreno para entrenar ni validar un modelo supervisado, y el jurado evalúa que cada puntaje se explique. La IA puede quedar como extra (P2) para redactar explicaciones sin alterar el puntaje.

| Componente | Variables del sample | Regla inicial (hipotética, editable) |
|---|---|---|
| **A · Amenaza** | `nivel_amenaza`; variable específica por tipo; eventos históricos de la zona | `A = 0.4·nivel + 0.4·específica + 0.2·historial`. nivel: baja 1/3, media 2/3, alta 1. Específica: inundación `1 − distancia_cauce_m/200`; deslizamiento `pendiente_terreno_pct/60`; incendio `1 − distancia_vegetacion_m/100` (todas recortadas a [0,1]). Historial: eventos de la zona / máximo entre zonas. |
| **VF · Vulnerabilidad física** | `material_predominante`, `estado_estructural`, `tipo_ocupacion`, `eventos_previos`, `tiene_alcantarillado` (inundación), `tiene_muro_contencion` (deslizamiento) | `0.30·material + 0.30·estado + 0.15·informal + 0.15·min(1, eventos/4) + 0.10·sin obra`. Material: bloque/concreto 0.2, mixto 0.5, bahareque 0.7, madera 0.8, recuperados 1.0. Estado: bueno 0.1, regular 0.5, malo 1.0. Incendio: «sin obra» = 0.5 fijo. |
| **VS · Vulnerabilidad social** | `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` (de `hogares.csv`) | `0.5·proporción de población vulnerable + 0.3·SISBÉN + 0.2·tenencia`. SISBÉN: A 1.0, B 0.75, C 0.4, D 0.1, sin encuesta 0.6. Tenencia: posesión sin título 1.0, familiar/cedida 0.6, arriendo 0.5, propia 0.2. Promedio de los hogares del inmueble. |
| **E · Exposición** | `num_personas` (y `num_hogares`) | `min(1, personas / percentil 95)`; en el sample el p95 es 11 personas. |

**Imputación (D-020).** Material o estado vacíos toman un valor conservador (0.6) y el inmueble queda con `dato_imputado = true`; la explicación lo muestra.
**Construcción 2026 sin visita.** No cambia el puntaje: se marca `construccion_nueva_sin_visita` y se recomienda "vigilar y controlar la ocupación" y visita técnica (los vigilar/comunicar no bajan el puntaje, D-010).

### Niveles
Cortes iniciales sobre el puntaje reescalado: **bajo < 20, medio 20–40, alto 40–60, crítico ≥ 60**. Calibración preliminar hecha el 2026-12-09 con un cálculo de prueba sobre los 910 inmuebles únicos: bajo 409, medio 314, alto 121, crítico 66. Son números ilustrativos de un prototipo, no resultados: los pesos y cortes finales se definen al implementar y se justifican en el entregable 2. Sin reescalar, el máximo bruto del prototipo fue 63, por eso se reescala con R_ref.

### Explicación por inmueble
Cada inmueble devuelve `A, VF, VS, E`, el puntaje, el nivel, y el aporte de cada variable. Como la fórmula es multiplicativa, la explicación usa el aporte marginal (valor con la variable real frente al valor con la variable en su mínimo) o Shapley exacto, que con pocos factores es barato. Debe reconstruir el puntaje y mostrar banderas (`dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`).

### Efecto de las medidas (para la meta de reducción)
Se recalcula el puntaje con la medida aplicada: obra de control o muro baja A (coeficiente hipotético por tipo); mejoramiento estructural baja VF (material/estado pasan a un valor mejorado); reubicación lleva E a 0; vigilar y comunicar no modifican el puntaje. Ver `10-intervention-optimizer.md`.

### Archivo de resultados (entregable 2)
`resultados_riesgo.csv`: `id_inmueble, puntaje, nivel, posicion` (1 = mayor prioridad). Más columnas auxiliares permitidas.

### Pruebas mínimas
Determinismo (mismos datos y `method_id` → mismo resultado); 10 inmuebles verificados a mano; monotonía (más cerca del cauce no baja A; peor material no baja VF); el explicador recompone el puntaje; los 5 duplicados no se cuentan dos veces.

> La versión anterior de este documento (DEMO-1, datos reales) está en `_previo-2026-12-09/09-risk-engine.md`.
