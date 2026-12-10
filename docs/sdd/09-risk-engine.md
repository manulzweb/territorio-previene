# 09 · Motor de riesgo explicable

> **Revisión vigente: OFICIAL-1 `1.4.0-matrix-cuts` (2026-12-10).** El perfil **OFICIAL-1** reemplaza a DEMO-1 (`R = 100·H·(1+F+S)/3`, retirado). Parte de la fórmula que propone el reto y se calcula sobre el sample (`24-reto-oficial-y-sample.md`). Esta página es la fuente de verdad de los pesos y cortes; el código está en `api/src/risk/risk-profile.ts`. Los valores son **supuestos del equipo para el reto**, no una metodología validada por una autoridad.

## Perfil OFICIAL-1 (fórmula ponderada explicable, sin ML)

```
R_bruto = A × (w1·VF + w2·VS) × E          todas las variables en [0, 1]
Puntaje = min(100, 100 × R_bruto / R_ref)  R_ref = percentil 99 del R_bruto del sample
Valores vigentes: w1 = 0.65 (física), w2 = 0.35 (social). Pesos, escalas y cortes viven en un perfil versionado (`method_id` + `revision`).
```
Por qué no ML: con 910 inmuebles sintéticos no existe verdad terreno para entrenar ni validar un modelo supervisado, y el jurado evalúa que cada puntaje se explique. La IA puede quedar como extra (P2) para redactar explicaciones sin alterar el puntaje.

| Componente | Variables del sample | Regla vigente (1.4.0; hipotética, editable) |
|---|---|---|
| **A · Amenaza** | `nivel_amenaza`; variable específica por tipo; eventos históricos de la zona | `A = 0.4·nivel + 0.4·específica + 0.2·historial`. nivel: baja 1/3, media 2/3, alta 1. Específica: inundación `1 − distancia_cauce_m/200`; deslizamiento `pendiente_terreno_pct/60`; incendio `1 − distancia_vegetacion_m/100` (todas recortadas a [0,1]). Historial: eventos de la zona / máximo entre zonas. |
| **VF · Vulnerabilidad física** | `material_predominante`, `estado_estructural`, `tipo_ocupacion`, `eventos_previos`, `tiene_alcantarillado` (inundación), `tiene_muro_contencion` (deslizamiento) | `0.25·material + 0.40·estado + 0.10·informal + 0.15·min(1, eventos/4) + 0.10·sin obra`. Material: bloque/concreto 0.2, mixto 0.5, bahareque 0.7, madera 0.8, recuperados 1.0. Estado: bueno 0.1, regular 0.5, malo 1.0. Incendio: «sin obra» = 0.5 fijo. |
| **VS · Vulnerabilidad social** | `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` (de `hogares.csv`) | `0.65·proporción de población vulnerable + 0.25·SISBÉN + 0.10·tenencia`. La proporción vulnerable (menores de 5, adultos mayores y personas con discapacidad, tope 1) se reparte en tres aportes, uno por grupo, para que la explicación nombre al grupo. SISBÉN: A 1.0, B 0.75, C 0.4, D 0.1, sin encuesta 0.6. Tenencia: posesión sin título 1.0, familiar/cedida 0.6, arriendo 0.5, propia 0.2. Promedio de los hogares del inmueble. |
| **E · Exposición** | `num_personas` (y `num_hogares`) | `0.75 + 0.25·min(1, personas / percentil 95)` si el inmueble está ocupado, y 0 si no hay residentes; en el sample el p95 es 11 personas. El piso de 0.75 evita que la cantidad de residentes decida por sí sola el nivel: una vivienda con 1–2 personas en amenaza alta y mal estado sigue pudiendo ser crítica. |

**Imputación (D-020).** Material o estado vacíos toman un valor conservador (0.6) y el inmueble queda con `dato_imputado = true`; la explicación lo muestra.
**Construcción 2026 sin visita.** No cambia el puntaje: se marca `construccion_nueva_sin_visita` y se recomienda "vigilar y controlar la ocupación" y visita técnica (los vigilar/comunicar no bajan el puntaje, D-010).

### Niveles
Cortes fijos sobre el puntaje reescalado: **bajo < 25, medio 25–50, alto 50–75, crítico ≥ 75**. En el sample (910 inmuebles únicos): bajo 189, medio 388, alto 244, crítico 89 (539 personas en crítico). Son cortes fijos y provisionales: no se recalculan por cuantil en cada edición, para que un mismo puntaje signifique lo mismo entre ediciones.

#### Justificación de los cortes (revisión 1.4.0)
El puntaje de un inmueble no cambia entre las revisiones 1.3.0 y 1.4.0; solo cambian los cortes (de 20/55/75 a 25/50/75). Se compararon seis conjuntos sobre los mismos 910 puntajes. «Separación» es la proporción de la varianza del puntaje que explican los cuatro niveles (1 = niveles internamente homogéneos):

| Cortes | Bajo / medio / alto / crítico | Separación |
|---|---|---|
| 20/40/60 (iniciales) | 126 / 312 / 258 / 214 | 0.885 |
| 20/55/75 (rev. 1.3.0) | 126 / 520 / 175 / 89 | 0.858 |
| **25/50/75 (vigente)** | **189 / 388 / 244 / 89** | **0.894** |
| 30/55/75 | 262 / 384 / 175 / 89 | 0.890 |
| Cuartiles (28/42/59) | 228 / 227 / 227 / 228 | 0.877 |
| Jenks (26/45/68) | 198 / 312 / 255 / 145 | 0.901 |

Por qué 25/50/75:
1. **75 (crítico).** Es la mediana del puntaje de «amenaza alta + estructura en mal estado» (75.4), la combinación que cualquier plan de prevención trataría como crítica. Deja 89 inmuebles críticos (9.8 % del inventario), una cifra que un equipo pequeño puede tratar. Con 60 serían 214, más del doble, y la priorización pierde foco.
2. **50 (alto).** Coincide con el puntaje mediano de «amenaza media + estructura en mal estado» (50.1) y deja en «alto» a «amenaza alta + estructura regular» (58.5), mientras «amenaza media + regular» (37.6) se queda en «medio».
3. **25 (medio).** Deja en «bajo» a los inmuebles en buen estado con amenaza baja o media (medianas 14.7 y 24.1) y pasa a «medio» a los de estructura regular (25.0 o más). Subir este corte de 20 a 25 evita que el 57 % del inventario quede en «medio», como ocurría con 20/55/75 (520 inmuebles en un tramo de 35 puntos).
4. **Redondos y estables.** Jenks separa un poco mejor (0.901), pero sus cortes (25.8, 45.3, 68.2) cambian con cada edición de datos y no se pueden explicar a un funcionario. 25/50/75 se explica en una frase y su separación (0.894) es la mejor de los conjuntos con cortes redondos.

**Matriz de referencia (criterio del equipo).** Se definió qué nivel «debería» tener cada combinación de amenaza y estado estructural: amenaza baja → bajo/medio/medio (estado bueno/regular/malo); media → bajo/medio/alto; alta → medio/alto/crítico. Con 25/50/75 el puntaje mediano de 8 de las 9 combinaciones cae en el nivel esperado (con 20/40/60 también 8; con 20/55/75, 7). A nivel de inmueble la coincidencia es 58 % (57 % con 20/55/75, 54 % con 20/40/60), porque el puntaje también depende de la exposición y de la vulnerabilidad social. La matriz **no** es un estándar externo y discrimina poco entre los conjuntos: es un chequeo de coherencia, no la prueba de que los cortes sean correctos.

| Puntaje mediano | Estado bueno | Regular | Malo |
|---|---|---|---|
| Amenaza baja | 14.7 | 25.0 | 30.2 |
| Amenaza media | 24.1 | 37.6 | 50.1 |
| Amenaza alta | 37.5 | 58.5 | 75.4 |

**Limitaciones declaradas.** La combinación «amenaza baja + regular» queda justo sobre el corte de 25 (mediana 25.0), así que sus inmuebles se reparten entre bajo y medio. Los cortes no se calibraron contra eventos reales (el sample es sintético y no hay verdad terreno). Se proponen para validación con el experto en gestión del riesgo en la mentoría 1.

#### Historial de revisiones
| Revisión | Cambio | Distribución (bajo/medio/alto/crítico) |
|---|---|---|
| `1.1.0-sdd09` | Perfil inicial: pesos 0.6/0.4, exposición `min(1, personas/P95)`, cortes 20/40/60 | 408 / 315 / 121 / 66 |
| `1.2.0-vulnerability-balance` | Pesos 0.65/0.35, piso de exposición 0.75, más peso al estado estructural y a la población vulnerable | 126 / 312 / 258 / 214 (con cortes 20/40/60) |
| `1.3.0-calibrated-cuts` | Cortes 20/55/75 | 126 / 520 / 175 / 89 |
| **`1.4.0-matrix-cuts`** | Cortes 25/50/75; mismo puntaje y orden | **189 / 388 / 244 / 89** |

Las ediciones ya publicadas conservan su revisión y siguen pudiéndose consultar y simular (`profileForRevision`); publicar o restaurar una edición aplica la revisión vigente.

### Explicación por inmueble
Cada inmueble devuelve `A, VF, VS, E`, el puntaje, el nivel, y el aporte de cada variable. Como la fórmula es multiplicativa, la explicación usa el aporte marginal (valor con la variable real frente al valor con la variable en su mínimo) o Shapley exacto, que con pocos factores es barato. Debe reconstruir el puntaje y mostrar banderas (`dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`).

### Efecto de las medidas (para la meta de reducción)
Se recalcula el puntaje con la medida aplicada: obra de control o muro baja A (coeficiente hipotético por tipo); mejoramiento estructural baja VF (material/estado pasan a un valor mejorado); reubicación lleva E a 0; vigilar y comunicar no modifican el puntaje. Ver `10-intervention-optimizer.md`.

### Archivo de resultados (entregable 2)
`resultados_riesgo.csv`: `id_inmueble, puntaje, nivel, posicion` (1 = mayor prioridad). Más columnas auxiliares permitidas.

### Pruebas mínimas
Determinismo (mismos datos y `method_id` → mismo resultado); 10 inmuebles verificados a mano; monotonía (más cerca del cauce no baja A; peor material no baja VF); el explicador recompone el puntaje; los 5 duplicados no se cuentan dos veces.

> La versión anterior de este documento (DEMO-1, datos reales) está en `_previo-2026-12-09/09-risk-engine.md`.
