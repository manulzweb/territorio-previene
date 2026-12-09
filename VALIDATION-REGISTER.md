# VALIDATION-REGISTER

Actualizado el 2026-12-09 con el **documento oficial del reto (v3) y el sample verificado** (ver `docs/sdd/24-reto-oficial-y-sample.md`). Estados: RESOLVED = cerrado con evidencia oficial; NOT_BLOCKING = deja de ser bloqueo para el núcleo evaluado y queda solo para la Capa 2 (datos reales); INTERNAL = depende solo del equipo.

| ID | Estado | Resolución | Evidencia |
|---|---|---|---|
| PV-01 Metodología de riesgo | RESOLVED | El reto permite fórmula ponderada o ML siempre que sea explicable y entrega una base: `Riesgo = Amenaza × (w1·V. física + w2·V. social) × Exposición`. Se adopta el perfil **OFICIAL-1** (ver `09-risk-engine.md`) con puntaje 0–100, nivel y explicación por variable. DEMO-1 queda **retirada**. Los pesos son decisión del equipo y se documentan. | Doc. oficial, "Usuarios y requerimientos mínimos". |
| PV-02 Cobertura territorial (dos zonas H/F/S) | NOT_BLOCKING | El sample trae 14 zonas (7 inundación, 5 deslizamiento, 2 incendio) con inmuebles, hogares y eventos relacionados. No hay que buscar dos zonas reales. Sin Capa 2 (eliminada, D-027) no aplica. | README y archivos del sample, verificados. |
| PV-03 Licenciamiento | PARTIAL (solo datos externos) | El sample es sintético y es el dataset principal. Para cualquier dato abierto adicional (Capa 2) hay que verificar licencia y citarlo en la documentación (regla del reto). | Doc. oficial, "Reglas de datos". |
| PV-04 Validación de amenazas | NOT_BLOCKING | El sample contiene las tres amenazas requeridas, con polígonos, cauces y umbrales de lluvia. No se usan datos reales (D-027). | GeoJSON del sample. |
| PV-05 Intervenciones y simulación | RESOLVED | El reto no exige ingeniería ni presupuestos detallados: bastan reglas justificadas y una estimación del efecto. Se aportan `costos_referencia.csv` (8 costos ficticios) para el bonus de costeo. OR-Tools no es requisito (P2). | Doc. oficial, "El reto"; sample. |
| PV-06 SMS y WhatsApp | RESOLVED | Las notificaciones son bonus y pueden ser reales con números de prueba o simuladas. No se usan teléfonos reales. Mensajes a hogares solo con `acepta_notificaciones = True` (992 de 1.220); alertas por zona no tienen esa restricción. | Doc. oficial, "Alcance" y "Reglas de datos". |
| PV-07 Vulnerabilidad social | NOT_BLOCKING | El sample trae composición del hogar (`menores_5`, `adultos_mayores`, `personas_discapacidad`), `grupo_sisben` y `tenencia`. DANE queda solo como integración futura en el documento de integración. | `hogares.csv`, verificado. |
| SUP-01 Disponibilidad equipo | INTERNAL | Depende solo del equipo. Con 1–2 personas: solo P0. | — |
| SUP-02 Unidad de análisis | RESOLVED | La unidad es `id_inmueble`; el sample define las relaciones con hogares, zonas y eventos. Sustituye la decisión D-004 (construcción catastral). | Doc. oficial, "Insumo de apoyo". |

## Pendientes reales tras el reto oficial
- Pesos y cortes de nivel de OFICIAL-1: definir y calibrar sobre la distribución del sample (con la mentoría 1 del evento si se puede validar con un experto).
- Credenciales Twilio y números de prueba propios, solo si se quiere el canal real (bonus).
- Licencia y cita de cualquier dato externo, si se agrega alguno (la Capa 2 se eliminó).
- Criterio de "inmueble crítico" para la meta de reducción: definirlo con el nivel crítico de OFICIAL-1.
- Estimación del efecto de cada medida (coeficientes hipotéticos documentados en el Intervention Engine).

## Decisiones no tomadas (requieren humano)
- Uso real de Twilio (números de prueba del equipo) frente a solo simulación.
- Integración Nest–Python (D-028).
- Redistribución pública de cualquier dato externo.
