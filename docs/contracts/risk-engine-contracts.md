# Contratos de cálculo, planificación y escenarios

> **Actualización 2026-12-09 (reto oficial).** El método vigente es OFICIAL-1 (`09-risk-engine.md`); el ejemplo DEMO-1 de abajo está retirado. Un dato vacío se imputa y se marca (no hay `unknown`). El contrato HTTP vigente es `openapi.yaml`.

**RF-02 · RF-03 · EST-02.** DTOs conceptuales independientes de framework. Los IDs de snapshot son inmutables. Las claves de idempotencia se acotan por actor, ruta y huella canónica del cuerpo. Un reintento idéntico recupera el resultado original y reutilizar la clave con carga diferente produce 409.

| Operación de dominio | Entrada obligatoria | Salida e invariantes |
|---|---|---|
| Evaluar inmueble | assetId, hazardScope, snapshotId, methodId. El contexto resuelve factores, calidad y procedencia. | score nullable, level, factores, limitaciones. Cada factor incluye valor normalizado, unidad de origen, alcance, versión, fecha y aporte. Para all devolver evaluaciones de las tres amenazas y explicación del máximo. |
| Ordenar zonas | snapshotId, methodId, hazardScope. | Lista ordenada con zoneId, rank, criticalCount, evaluableCount, unknownCount, causa de prioridad y medidas elegibles. Una zona con cero comparables queda fuera del ranking numérico. |
| Simular una cartera | zoneId, snapshotId, methodId, hazardScope, presupuesto COP, fichas elegidas y supuestos explícitos versionados. | scenarioId, etiqueta hypothetical, cambios por inmueble, matriz de transición y salidas de nivel crítico. Cantidades nulas si la cohorte evaluable es vacía. Rechazar doble efecto no definido, costo superior al presupuesto o cambio en el denominador sin explicación. |
| Comparar A y B | Dos scenarioId con el mismo ámbito, cohorte, método y snapshot. | Dos cortes cartográficos por el mismo assetId, desglose de transiciones y supuestos. Incompatibilidad de versiones devuelve 409. |

`SnapshotPublished` anuncia un manifiesto inmutable validado. `RiskRunCompleted` asocia método, inventario, conteos de calidad y digest. `ScenarioEvaluated` registra ámbito, versión de parámetros y digest del resultado sin alterar datos base. Sobre común: eventId único, eventType, schemaVersion, occurredAt UTC, aggregateId, revision y correlationId. Los consumidores registran eventId antes de aplicar efectos externos.

**Ejemplo de aceptación.** Para el inmueble sintético del [método DEMO-1](../sdd/09-risk-engine.md), la vista individual muestra H=1, F=1, S=0.7 y 90. En el escenario que cambia F a 0.5 el nuevo puntaje es 73.333… . La matriz de una cohorte de un inmueble comparable suma 1. Un escenario con efecto sin respaldo debe identificar explícitamente su supuesto o devolver «sin estimación».
