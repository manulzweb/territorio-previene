# Especificación funcional

| Caso | Recorrido y estado final | Excepción verificable |
|---|---|---|
| UC-01 Admin carga datos (OF: cargar y limpiar) | Inicia sesión (Better Auth, rol admin) → sube `inmuebles.csv`, `hogares.csv` y `zonas_amenaza.geojson` → el pipeline limpia → ve el embudo 915→910 con conteos y banderas → publica la edición. | Archivo con columnas faltantes se rechaza con el motivo. Solo el admin puede subir. |
| UC-02 Ver el mapa (OF) | Mapa con polígonos de amenaza, cauces e inmuebles coloreados por nivel; leyenda; selección sincronizada con la lista. | Inmueble con coordenada corregida muestra bandera. |
| UC-03 Lista priorizada (OF) | Lista ordenada por puntaje con filtros por localidad, barrio, zona y tipo de amenaza. | Filtros sin resultados muestran estado vacío. |
| UC-04 Explicación por inmueble (OF) | Ficha con A, VF, VS, E, puntaje, nivel, aporte de cada variable y banderas (`dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`). | Dato imputado se señala en la explicación. |
| UC-05 Plan por zona (OF) | Para cada zona: medida, inmuebles y personas cubiertos, orden, regla, meta de reducción. | Zona sin críticos recomienda vigilar o comunicar. |
| UC-06 Simulación y meta (OF) | Aplicar el plan y recalcular: críticos antes/después, personas, menores de 5, adultos mayores y discapacidad en crítico. | Vigilar y comunicar no bajan el puntaje físico (D-010). |
| UC-07 Indicadores (OF) | Inmuebles y personas por nivel; población vulnerable en crítico. | — |
| UC-08 Consulta pública (OF privacidad) | Vista con agregados por zona o barrio; sin hogares ni direcciones. | Grupos muy pequeños se suprimen o agrupan. |
| UC-09 Notificar (bonus P1) | Seleccionar zona y canal → vista previa con destinatarios elegibles (`acepta_notificaciones = True`) → aprobar → enviar por `SimulationProvider` o Twilio (números de prueba) → estado. Alerta general por zona sin restricción de consentimiento. | Sin destinatarios elegibles: solo envío de prueba. Simulado se rotula. |
| UC-10 Alerta por lluvia (bonus P1) | Lluvia horaria de la estación supera `umbral_lluvia_mm_h` de la zona → alerta general. | — |
| UC-11 Ficha familiar y costeo (bonus P1) | Ficha imprimible con nivel y qué hacer; costeo del plan y mitigar vs. reubicar con `costos_referencia.csv`. | Costos rotulados ficticios. |

**Roles y vistas:** ver `27-roles-vistas-rbac.md` (borrador): `admin` (carga, valida y publica datos; dashboard de KPIs), `planificador`, `campo`, `familia`, `publico`. Permisos verificados en servidor.
