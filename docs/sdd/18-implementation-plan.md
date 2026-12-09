# Plan de construcción posterior

> **Actualización 2026-12-09 (reto oficial).** Nuevo recorrido mínimo P0: sample → Data Quality Pipeline → Risk Engine OFICIAL-1 → mapa → priorización → plan por zona → simulación antes/después → indicadores. Ver `BACKLOG.md` y `ROADMAP.md`. El recorrido con SMS/WhatsApp pasa a P1. Prevalece `24-reto-oficial-y-sample.md`.

| Corte | Integración buscada | Criterio de salida |
|---|---|---|
| S1, recorrido mínimo | Snapshot real de dos zonas → mapa → ficha → riesgo explicable → orden territorial → un escenario → borrador aprobado → SMS y WhatsApp de prueba | Un recorrido continuo con IDs compartidos, contador verificable, revisión humana y evidencia por canal. Probar credenciales y permisos al inicio en paralelo con GIS. |
| S2, robustez P0 | Paginación/QA, fronteras, casos indeterminados, cuatro medidas, conciliación, actualizaciones y cancelaciones, teclado y modo local | Pasan QA-01 a QA-08. Un operador explica los límites de cobertura y cualquier canal pendiente. |
| S3, extensión condicional | Aplicar una mejora visual u optimización medida | Solo tras cerrar S1 y la estabilización P0. Revertir si se pierde latencia, legibilidad o reproducibilidad. |
| S4, entrega | Fijar edición, empaquetar muestra permitida y registrar ensayo de contingencia | QA-09, link accesible y comprobante de DoraHacks antes de las 15:00. |

**Ruta crítica.** Aceptación del recorte y permiso → normalización y cruces → puntaje → ranking → escenario → integración de los ocho pasos. El acceso a mensajería constituye una segunda ruta crítica independiente que converge en esa integración. Los contratos de ID, instantánea, exposición y transición se congelan temprano para trabajar en paralelo. Cambios incompatibles requieren acuerdo entre productores y consumidores y actualización de fixtures.

**Integración.** Un propietario por módulo, cambios pequeños y revisión cruzada. Primer ensayo con datos de contrato etiquetados, segundo ensayo sobre snapshot real antes del cierre del día 1. Recoger regresiones de extremo a extremo al incorporar cada módulo. Las dependencias del registro [de tareas](19-task-breakdown.md) impiden contar una interfaz aislada como corte vertical completo.
