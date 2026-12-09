# 10 · Priorización, medidas y simulación

**Oficial · RF-03. Estratégico · EST-02.** El plan devuelve zonas en orden de intervención, medidas, explicación y transición de inmuebles críticos. Registrar presupuesto en COP, ventana de ejecución, responsables, unidades de costo y unidad territorial. Los costos de demostración se marcan como supuestos.

| Medida | Condición para recomendar su evaluación | Tratamiento del efecto |
|---|---|---|
| Mitigar | Exposición documentada, ficha técnica y factibilidad de la obra en esa zona | Solo cambiar las variables para las cuales existe efecto documentado o supuesto explícito. |
| Reubicar | Condición crítica y expediente para estudio técnico e institucional | Proponer estudio. Separar reducción de exposición de personas del riesgo físico que persiste en el inmueble original. |
| Vigilar | Incertidumbre, cambio reciente o necesidad de inspección | Contar visitas o cobertura. El efecto sobre el puntaje permanece sin cuantificar. |
| Comunicar | Zona y mensaje autorizables con mecanismo de contacto | Contar destinatarios elegibles y resultados de entrega. La comunicación por sí sola conserva el puntaje del inmueble. |

## P0 ejecutable

1. Congelar cohorte de inmuebles únicos, cobertura, versión territorial y perfil. Asignar zona principal por mayor área y publicar regla de empate por identificador estable. Reutilizar la misma cohorte para comparar escenarios.
2. Ordenar zonas lexicográficamente por cantidad crítica comparable descendente, proporción crítica sobre evaluables descendente, indicador contextual S descendente cuando comparable y código de zona ascendente. Mostrar numerador, denominador, indeterminados, fecha y motivo de desempate. Un área sin cobertura entra a la cola de inspección, fuera del ranking de riesgo. Ofrecer filtro por amenaza cuando falte cobertura global.
3. Para cada zona generar fichas de medidas elegibles. Incluir costo, horizonte, personal, prerequisitos, incompatibilidades, respaldo del efecto y destinatario institucional. Limitar el piloto a 12 fichas para facilitar auditoría y comparación con enumeración en las pruebas. Si hay más, ofrecer al analista seleccionar una zona o un conjunto menor.
4. Descartar cartera si excede presupuesto o cuadrillas disponibles en la ventana, omite una dependencia, incluye medidas incompatibles o duplica efectos sobre una misma variable e inmueble sin regla conjunta. Costos desconocidos bloquean optimización con presupuesto. El usuario puede evaluar cualitativamente la medida. Presupuesto cero admite la cartera vacía.
5. Partir de la cartera vacía. Para cada zona en el orden territorial, comparar cada ficha pendiente junto con sus prerequisitos aún pendientes, aplicados conjuntamente sobre la cartera ya elegida. Entre las ampliaciones factibles, elegir primero la que produce más salidas adicionales de crítico, luego mayor reducción adicional de puntaje sobre la misma cohorte comparable, luego menor costo adicional y finalmente ID estable. Repetir hasta agotar el presupuesto o las ampliaciones beneficiosas. Recalcular efectos sobre cada inmueble único. Reportar solución factible, la restricción vinculante y zonas aplazadas. La selección local puede perder combinaciones mejores. Presentar fichas cualitativas en un listado separado para decisión humana.

## Proyección y conteos

Un escenario fija zona, conjunto de amenazas, perfil, versión del inventario, medidas y parámetros con fuente, rango, unidades y horizonte. La interfaz permite cambiar presupuesto o efecto, guardar A y B y alternar capas inicial y proyectada. Si falta evidencia, el usuario debe proporcionar un supuesto explícito y etiquetar su resultado como simulación hipotética. Si faltan factores esenciales o el efecto es desconocido, registrar «sin estimación» para ese inmueble afectado. Mantener separados los inmuebles sin intervención con puntaje idéntico.

Calcular la matriz de transición por inmueble único en la intersección de las cohortes evaluables, con el mismo alcance de amenazas en ambos escenarios. El indicador solicitado es la suma de la fila «crítico inicial» hacia bajo, medio y alto. Presentar además críticos iniciales, críticos residuales, entradas a crítico, excluidos y causas. Si no hay comparables, devolver «sin estimación» con conteo nulo. Con comparables y cero cambios, devolver 0. Mostrar número de inmuebles distintos atendidos y costo total. Detallar si el efecto proviene de sensibilidad hipotética o evidencia local. Los resultados observados exigen medición posterior independiente.

Ejemplo exclusivamente sintético: A pasa de crítico a alto, B sigue crítico por deslizamiento pese a una mejora en inundación, C carece de valoración de incendio. Resultado global: 1 salida entre 2 críticos iniciales comparables, 1 crítico residual y 1 excluido. Una mejora en dos amenazas de A sigue contando una sola salida.

## Evolución

Como alternativa para catálogos mayores, CP-SAT admite restricciones enteras de costos y capacidad, dependencias xᵢ ≤ xⱼ e incompatibilidades xᵢ+xⱼ ≤ 1. Precalcular efectos por cartera local compatible, con grupos de inmuebles disjuntos, para evitar doble conteo. Distinguir solución factible, óptima, inviable y tiempo agotado sin solución. Validar contra enumeración de hasta 4096 subconjuntos para 12 fichas antes de habilitarlo. Las pruebas permiten cuantificar cuándo el algoritmo P0 pierde beneficios por su orden de selección. [Estados y dominio entero de OR-Tools](https://developers.google.com/optimization/cp/cp_solver)
