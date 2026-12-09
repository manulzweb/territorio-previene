# MVP y cortes de alcance

> Reescrito el 2026-12-09 con el reto oficial. Ver `24-reto-oficial-y-sample.md` y `DECISIONS.md` (D-018, D-022).

**P0 — núcleo evaluado, sobre el sample oficial.** En este orden de dependencia:
1. **Data Quality Pipeline** visible: 915 recibidos → 5 duplicados → 3 coordenadas corregidas → 6 barrios normalizados → 37 vacíos tratados → 910 válidos; 41 construcciones de 2026 marcadas (30 sin visita).
2. **Risk Engine** OFICIAL-1: puntaje 0–100, nivel y explicación por inmueble; archivo `resultados_riesgo.csv`.
3. **Mapa** con zonas, cauces e inmuebles por nivel; **lista priorizada** con filtros (localidad, barrio, zona, amenaza); ficha con explicación.
4. **Intervention Engine**: plan por zona (mitigar, reubicar, vigilar y controlar, comunicar), orden y regla; **simulación antes/después** y meta de reducción.
5. **Indicadores**: inmuebles y personas por nivel; menores de 5, adultos mayores y discapacidad en riesgo crítico.
6. **Dos roles** (funcionario / consulta pública agregada) y documento de integración (≤ 3 págs.).

**P1 — diferenciadores seguros.** Interfaz pulida; **al menos un bonus funcionando** (el jurado lo exige en la demo): alertas SMS/WhatsApp con `NotificationProvider` (simulado + Twilio de prueba), alerta por lluvia, ficha para la familia, costeo y mitigar vs. reubicar con `costos_referencia.csv`, detección de construcciones nuevas (ya identificables con `anio_construccion_aprox = 2026`).

**P2 — extras.** Optimización avanzada (OR-Tools) e IA para redactar explicaciones sin alterar el puntaje. La Capa 2 con datos reales se eliminó (D-027).

**Regla de corte.** Si el tiempo no alcanza, se recorta de P2 hacia P1; nunca se sacrifica la cadena P0. Un solo bonus completo vale más que tres a medias.

**Límite de la demo.** Todos los datos son sintéticos. Costos y eficacia de medidas son supuestos declarados. Las notificaciones simuladas se rotulan como tales.
