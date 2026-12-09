# Matriz de trazabilidad

| Origen → requisito | Diseño y contrato | Tareas | Prueba y evidencia futura |
|---|---|---|---|
| Diap. 03 → RF-01 | 07, 08, 13 y contrato GeoJSON | T04,05,08,09,12 | QA-01/02/08, IDs en mapa y lista, muestra real y procedencia |
| Diap. 02/03 → RF-02 | 07, 09 y contrato de riesgo | T02,06,08,09,12 | QA-03, recálculo de H/F/S por amenaza con fuentes |
| Diap. 03 → RF-03 | 10 y contrato de simulación en risk-engine-contracts | T10,13,15,17 | QA-04/05, orden, medida, razón, transición de críticos |
| Producto → EST-01 | 11, 14 y contrato de notificación | T03,07,11,14,16,17 | QA-06/07, aprobación y comprobante por canal |
| Producto → EST-02 | 09, 10, 13 y OpenAPI | T13,15,17 | QA-05, mapa y contador concuerdan bajo cambio de parámetro |
| Producto → EST-03 | 08, 13 y DTO público | T04,08,12,18,22 | QA-02/08, teclado, selección y fallback |
| Producto → EST-04 | 10 y ADR-06 | T10,21 | QA-04, factibilidad y referencia enumerada |
| Producto → EST-05 | 12 y ADR-09 | T23,24 | Evaluación diferida y recorrido P0 con IA apagada |
| Integridad → DAT-01 | 07, bitácora API, calidad | T01,05,09,18 | QA-01/02, manifiesto con edición autorizada |
| Privacidad → SEG-01 | 11, 14 y contrato de notificación | T03,07,11,14,16,19 | QA-06/07, roles, revocación y trazas sin PII |
| NFR-01/02 | 05, 08, 13 | T08,12,19 | QA-08, mediciones y recorrido accesible |
| NFR-03/04 | 05, 14, 16 | T11,16,18,19 | QA-01/06/07/09, restauración y auditoría |
| NFR-05/06 | 05, 09–11 y 16 | T06,13,16,19 | QA-03/05/06, repetibilidad y diagnóstico |

**Lectura del estado.** La matriz acredita cobertura documental. Los resultados de prueba de producto se registrarán durante una ejecución autorizada. Las tres amenazas pasan por QA-02/03 con su propia leyenda y evidencia de aptitud. Para el incendio se exige distinguir predisposición, detección térmica y evento confirmado.
