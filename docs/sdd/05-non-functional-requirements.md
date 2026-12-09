# Requisitos no funcionales

> **Actualización 2026-12-09 (reto oficial).** Los presupuestos de rendimiento aplican al sample (910 inmuebles). Prevalece `24-reto-oficial-y-sample.md`.

Metas internas de aceptación propuestas para un piloto de hasta 2.000 inmuebles en dos zonas. Registrar tamaño real, portátil, navegador y conectividad usados antes de interpretar resultados.

| ID | Meta | Método |
|---|---|---|
| NFR-01 latencia | Mapa utilizable ≤3 s en portátil de demo con snapshot local, detalle ≤500 ms p95 y simulación piloto ≤2 s p95 | Cinco cargas en frío y veinte selecciones/recalculos. Informar percentil, máximo y tamaño transferido. Si se excede, reducir extensión o simplificar la copia de visualización. |
| NFR-02 accesibilidad | Completar selección, escenario y aprobación con teclado. Foco visible, controles con nombre y color redundante con clase escrita o trama | Recorrer a 360 px y en escritorio al 200 %, con lector de pantalla y movimiento reducido. Medir contraste de texto normal ≥4,5:1. |
| NFR-03 continuidad | Última edición aceptada legible sin fuentes externas. Edición incompleta invisible al usuario | Cortar fuente a mitad de ingesta, abrir mapa local y cotejar manifiesto. |
| NFR-04 seguridad | Sin contactos en tiles, red pública, consola, analítica o exportaciones. Mutaciones autorizadas por rol y auditadas | Revisar respuestas y trazas con contacto ficticio identificable, probar roles sin privilegios. |
| NFR-05 reproducibilidad | Igual versión y entradas producen igual explicación, categoría, plan y conteo | Repetir con distinto orden de filas y comparar IDs, valores y reglas. |
| NFR-06 capacidad operativa | Un operador puede detectar una carga rechazada o mensajes inciertos en menos de cinco minutos durante el ensayo | Interrumpir proveedor y consultar panel interno por correlation ID, versión y canal. |

Ante ausencia de medición, declarar meta pendiente. Una prueba de conectividad de un proveedor no acredita disponibilidad institucional ni entrega al dispositivo.
