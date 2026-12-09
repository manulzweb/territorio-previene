# Investigación y diagnóstico

> **HISTÓRICO (2026-12-09).** Exploración de fuentes reales de Barranquilla, descartada al eliminar la Capa 2 (D-027). Se conserva solo como referencia. Prevalece `docs/sdd/24-reto-oficial-y-sample.md`.

Inspección inicial del 9 de diciembre de 2026 en el directorio de trabajo. La raíz carece de metadatos Git. El inventario encontró un directorio backend sin archivos visibles, frontend con un archivo de entorno cuyo contenido se mantuvo privado y cinco JPEG en hackaton. No apareció código de aplicación que condicionara el stack.

Se leyeron las cinco diapositivas. La 01 identifica evento y tamaño del equipo, la 02 delimita amenazas, la 03 establece RF-01 a RF-03 y las preguntas de impacto, la 04 fija registro 09:00, cierre presencial 21:00, reapertura 09:00, entrega 15:00 y pitch 16:00, y la 05 pide registro en Luma y DoraHacks. La entrega es el 10 de diciembre. SMS, WhatsApp, IA y optimización matemática proceden del encargo estratégico. No se aportaron pesos oficiales, rúbrica del jurado, catálogos de costos ni contactos.

## Cuaderno de investigación

1. Identificar organismo, producto y unidad espacial en el [inventario](../research/official-data-sources.md).
2. Contrastar respuesta, muestra y limitaciones en el [registro de consultas](../research/api-verification.md). Conservar separados el acceso del investigador y la disponibilidad del servicio.
3. Pasar las [puertas de calidad](../research/data-quality.md) antes de calcular un puntaje.
4. Seleccionar herramientas según el [estudio comparativo](../research/technology-comparison.md) y los [ADRs](../adr/README.md).
5. Resolver primero los [riesgos de viabilidad](../research/technical-risks.md) que impiden una demostración con datos reales.

**Conclusión de alcance.** La integración puede diseñarse con datos versionados y proveedores desacoplados. La disponibilidad conjunta de geometrías reutilizables, factores físicos, contexto social y amenaza compatible es la condición de entrada al piloto. Reservar el primer bloque para comprobar esa intersección antes de prometer cobertura o resultados.
