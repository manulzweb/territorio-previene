# KillaConnect: tecnologías, producto y diseño

Consulta del 11 de diciembre de 2026. El frontend y la API corresponden a la web disponible en esa fecha. La información del repositorio procede de la revisión anterior de `Manuuell/KillaConnect`, en el commit `391b6cb86b8d6f64a7d5481980c0f64dff2f8804`. GitHub devuelve 404 a la consulta actual del repositorio. Las versiones observadas allí no se deben atribuir automáticamente al despliegue.

La raíz del repositorio y las rutas internas observadas se conservan en [ARBOL-PROYECTO.md](ARBOL-PROYECTO.md).

| Área | Tecnologías observadas | Evidencia |
| --- | --- | --- |
| Web | Next.js 16.5.1, React 19.3.1, TypeScript, Tailwind CSS 4.3.5 y HeroUI 3.2.9. Hugeicons y Motion. | Manifiesto `web/package.json` consultado en GitHub. Los HTML actuales referencian recursos `/_next/static/` y se descargaron sus CSS y JavaScript. |
| Cartografía | Mapbox GL JS 3.36.1 en el manifiesto histórico. Mapbox y OpenStreetMap como fuentes documentadas. | Manifiesto histórico, README y vistas públicas de mapa. Se archivaron geometrías públicas en GeoJSON. |
| API | Rutas de Next.js, REST y OpenAPI 3.1. Los endpoints del reto comparten origen con la web. | `/reto/openapi.json`, versión 1.0.0 del contrato, y respuestas capturadas. |
| Datos | Supabase/PostgreSQL con PostGIS, migraciones SQL versionadas y RLS por rol. El README distinguía esta arquitectura de producción del modo local del reto que podía correr con archivos. | README y `backend/supabase/` consultados en GitHub. |
| Motor | Python. Limpieza de la muestra, puntaje explicable, priorización, costos, simulaciones y predicción por zona y semana. | `motor/reto/` y README históricos. `modelo.json` y `predicciones.json` son respuestas públicas actuales. |
| Bot y canales | Tibu en Node.js/TypeScript con Express. WhatsApp, chat y llamadas aparecían documentados. | Manifiesto de `bot/`, README histórico y vista pública `/tibu`. |
| IA local | QVAC de Tether. Whisper para voz a texto, Qwen3.5-2B multimodal para reportes y fotos, y Supertonic para voz. | Componentes descritos en el README y `ia/` cuando el repositorio era accesible. No se ejecutó inferencia para esta extracción. El motor de puntaje se documenta aparte de Tibu. |
| Aplicaciones y P2P | Flutter para app móvil. Bare, Corestore, Hyperbee y Hyperswarm en el módulo P2P. Pears y Holesail documentados para distribución sin conexión y túnel. | README y manifiesto `app/p2p/package.json` consultados en GitHub. |
| Pruebas | Playwright y Axe en web, pruebas Node/TypeScript y de diálogo en bot, pytest en motor y CI en GitHub Actions. | Manifiestos y árbol históricos. No se ejecutaron esas suites. |

## Cómo se organizó el desarrollo

El repositorio histórico separaba web, motor, bot, app, datos y persistencia. El README asociaba entregables y criterios del jurado a rutas, pruebas y archivos. Había migraciones versionadas, simuladores del bot y pruebas por módulo. Esto permite describir un desarrollo modular orientado a la rúbrica. La evidencia consultada no establece una metodología formal de gestión.

## Qué se observa en la interfaz

- **Identidad local.** Tibu, la iconografía y referencias a los arroyos y barrios de Barranquilla acompañan los flujos ciudadanos. Hay portadas con texto corto, demostraciones del producto y ejemplos en pantallas móviles.
- **Tipografía y color.** Los CSS actuales declaran General Sans e Inter. Entre los colores de marca observados están tinta `#0a2f3c`, crema `#fff8e6`, turquesa `#12899b` y turquesa vivo `#2db5c4`. Hay variaciones claras y oscuras.
- **Mapa como superficie principal.** Capas y controles flotantes, fichas sobre el mapa y vistas separadas para información pública y detalle por rol. La parte pública ofrece agregación por zona o barrio.
- **Translucidez.** Los CSS incluyen velos semitransparentes y reglas de `backdrop-filter` con desenfoque y saturación. Los valores de desenfoque observados van de 6 a 22 px. La marca, los gráficos de riesgo y las superficies usan recursos visuales diferenciados.

## Qué datos quedan en el paquete

El resumen público devuelve 910 inmuebles y 4.560 personas. El modelo clasifica 233 inmuebles como bajos, 410 medios, 222 altos y 45 críticos. El plan publicado proyecta 45 a 0 críticos y estima un costo de referencia de 11.702.842.097 COP. Las cifras son las del escenario de KillaConnect sobre datos sintéticos. Los CSV y GeoJSON del paquete mantienen las supresiones de la API pública.

## Qué se pudo copiar del frontend

En `frontend/pages/` hay siete documentos HTML públicos. La carpeta también conserva JavaScript compilado, CSS, fuentes, imágenes, videos y manifiestos referenciados por esos documentos. `frontend/manifest-recursos.json` contiene las URL, tipos MIME, tamaños y sumas SHA-256.

Esta es una copia para inspección de la web servida. El proyecto editable, TypeScript original, archivos del servidor y servicios privados no se recuperaron. Hay dependencias de red y recursos que pueden cargarse al interactuar con la app y quedan fuera de esta captura. La disponibilidad pública de un archivo no establece su licencia para reutilizarlo en otro producto.
