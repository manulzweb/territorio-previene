# 09 · Motor de riesgo explicable

**Oficial · RF-02.** La unidad de salida es un inmueble identificado, una amenaza y una versión de cálculo. La pérdida potencial depende de amenaza, exposición, vulnerabilidad y capacidad. El índice de cribado propuesto utiliza exposición cartográfica y tres dimensiones solicitadas. Su escala ordinal sirve para priorizar revisiones. Para estimar probabilidades, daños monetarios o peligro inminente harían falta otros modelos y validación. [Terminología UNDRR](https://www.undrr.org/terminology/disaster-risk)

## Método propuesto para la demostración

Si la organización entrega una metodología, el responsable de riesgo registra su versión, mapea sus variables y recalcula antes de publicar. Mientras tanto, el perfil **DEMO-1, hipotético** opera sobre estas reglas reproducibles. Las escalas, cortes y pesos necesitan revisión local.

| Dimensión | Transformación DEMO-1 | Condición de uso |
|---|---|---|
| H · intensidad ordinal de amenaza en la huella | Baja 1/3, media 2/3, alta 1. Un cero requiere evidencia explícita de ausencia de exposición para la geometría y el proceso considerado. | Traducir categorías solo con diccionario del productor. Conservar superficie intersectada, unidad y versión de mapa. Un contacto de borde sin área positiva se registra para revisión. |
| F · susceptibilidad física | Una rúbrica por amenaza asigna 0, 0.5 o 1 a susceptibilidad baja, media o alta. | Requiere categoría documentada o una tabla firmada de correspondencias con atributos como material o estado. Sin correspondencia sustentada, la dimensión queda pendiente. |
| S · contexto territorial | Fracción de hogares de la manzana con una carencia habitacional documentada, numerador y denominador del mismo censo, universo y unidad territorial. Rango [0,1]. | La carencia y sus campos deben constar en el diccionario antes de activar el perfil. Excluir denominador cero, supresión y valores fuera de dominio. Mostrar indicador, año y escala de manzana junto al puntaje. |

Para inmuebles con exposición positiva y tres dimensiones válidas se propone **R = 100 × H × (1 + F + S) / 3**. Multiplicar por H mantiene la dependencia de la exposición. El término constante conserva puntaje ante amenaza aun con susceptibilidades mínimas. Los dos modificadores reciben la misma capacidad de incremento ante ausencia de calibración. Aportes para explicar el total: 100H/3, 100HF/3 y 100HS/3. Son valores interdependientes del mismo modelo. Ante ausencia de exposición demostrada, el índice específico vale cero con motivo explícito. Ningún vacío cartográfico demuestra ausencia por sí solo.

La clasificación usa el valor exacto antes de redondear: bajo [0,40), medio [40,70), alto [70,85), crítico [85,100]. Conservar precisión decimal definida en el perfil y mostrar los decimales necesarios cerca de un corte. La interfaz etiqueta cada resultado como **estimación con perfil hipotético**. Un atributo supuesto se admite solo en un escenario hipotético aislado. Inmuebles con datos faltantes mantienen identidad y geometría en el mapa con el símbolo «sin evaluación».

## Correspondencia temática y calidad

- **Inundación por desbordamiento.** Revisar que la leyenda documente el mecanismo fluvial. Una capa genérica de inundabilidad requiere aclaración antes de puntuar.
- **Deslizamiento.** Confirmar que la clase de remoción en masa cubra el proceso pedido y preservar su alcance y resolución.
- **Incendio de cobertura vegetal.** Exigir una capa temática sustentada o modelo validado con ámbito y escala. Una detección térmica o cobertura de suelo aporta contexto y requiere corroboración.
- Cada evaluación conserva fechas de observación e ingestión, escala, versión, licencia, unidad espacial, reglas y alertas de calidad. La vigencia admisible se parametriza por fuente con su custodio. Si está vencida se muestra la evaluación histórica con fecha. Una nueva decisión que requiera vigencia queda indeterminada. La confianza documenta limitaciones por separado del riesgo.
- Con intersecciones múltiples de la misma amenaza, usar la clase predominante por superficie cartografiada cuando el estudio y la cobertura lo permitan, según el [motor geoespacial](08-geospatial-engine.md). Mostrar la distribución completa y revisar empates, clases superpuestas y parches menores que la tolerancia del productor. Un conflicto pendiente impide puntuar. En manzanas múltiples asignar por mayor área y documentar empates o ambigüedad.

## Agregación y validación

Por inmueble, el máximo de las tres amenazas evaluables determina el nivel global. Si faltan resultados mostrar el máximo conocido como parcial y enumerar las amenazas pendientes. Los conteos globales comparables exigen las tres evaluaciones válidas, incluyendo ceros justificados. Permitir un análisis por amenaza claramente rotulado. Reportar cobertura y exclusiones junto a cada ranking.

Prueba sintética sin relación con Barranquilla: H=1, F=1, S=0.7 produce 90 (crítico). En un escenario que supone F=0.5, R=73.333… (alto). Verificar que la explicación recomponga el valor, la falta de F entregue puntaje nulo, S no aparezca como atributo del hogar y una segunda amenaza crítica impida contabilizar una mejora global.

**Pendientes de validación.** Responsable distrital de metodología, tratamiento de casos mixtos, tablas de susceptibilidad, sensibilidad a umbrales y contraste con inspecciones independientes. Un perfil sin validar se mantiene visible en los resultados y exportaciones.
