# Reconstrucción del README histórico de KillaConnect

Esta síntesis conserva lo registrado durante la revisión pública del repositorio `Manuuell/KillaConnect`, en la rama `main` y el commit `391b6cb86b8d6f64a7d5481980c0f64dff2f8804`. El 11 de diciembre de 2026, GitHub devolvió HTTP 404 al consultar el archivo original y la API de disponibilidad de Wayback no devolvió una captura para la URL del repositorio. La redacción se reconstruyó a partir de las notas de aquella revisión. [README en el commit histórico](https://github.com/Manuuell/KillaConnect/blob/391b6cb86b8d6f64a7d5481980c0f64dff2f8804/README.md)

## Propósito

KillaConnect presentaba herramientas para prevenir y comunicar el riesgo por arroyos e inundaciones en Barranquilla. El producto reunía un mapa, información pública por zona, flujos ciudadanos con Tibu y un motor de apoyo a la priorización del reto.

## Organización

| Carpeta | Función documentada |
| --- | --- |
| `web/` | Aplicación Next.js con la interfaz y las rutas REST del reto. |
| `motor/reto/` | Procesamiento de la muestra, cálculo de riesgo, priorización, costos y simulación en Python. |
| `backend/supabase/` | Persistencia PostgreSQL/PostGIS, migraciones, políticas de acceso y pruebas SQL. |
| `bot/` | Tibu, con flujos de chat, WhatsApp y llamadas descritos en los materiales históricos. |
| `app/` y `p2p/` | Aplicación Flutter y componentes de comunicación entre pares. |
| `ia/` | Demostración de IA local con QVAC. |
| `launcher/` | Interfaz para radios Android con un modo carro. |
| `data/` y `scripts/reto/` | Muestra, salidas del motor y scripts de arranque del reto. |
| `docs/reto/` | Documentación del modelo, el contrato de la API y la integración. |

La documentación distinguía un despliegue con Supabase de un modo local del reto que podía operar con archivos. La ruta pública del contrato observado era [`/reto/openapi.json`](https://killaconnect.sentralabs.co/reto/openapi.json).

El [árbol histórico](ARBOL-PROYECTO.md) conserva las rutas visibles en la revisión. Las [notas técnicas](STACK-Y-DISENO.md) registran los manifiestos consultados, las tecnologías observadas y los límites de la evidencia. La licencia del repositorio y los motivos de su cambio de disponibilidad quedaron sin verificar.
