# 25 · Documento de integración (entregable 4, máx. 3 páginas)

Versión de entrega. Consulta el [PDF para el jurado](../../deliverables/integration.pdf).

## 1. Qué es
Territorio Previene es una herramienta web que clasifica el riesgo de cada inmueble y propone un plan de prevención por zona. En el reto opera sobre un sample sintético; este documento describe cómo se conectaría con los sistemas de una entidad pública. **Ninguna de estas integraciones está construida; no se usan datos ni teléfonos reales.**

## 2. Arquitectura y estándares
React · NestJS (API REST, OpenAPI) · PostgreSQL · limpieza en Python. Geografía en **GeoJSON (WGS84)**; tablas en **CSV/JSON**; autenticación con Better Auth (sesión; extensible a OIDC/SAML de la entidad). Contratos versionados en `docs/contracts/openapi.yaml`. Salidas abiertas: `risk-results.csv` (puntaje, nivel y posición por inmueble), `prevention-plan.csv` (una fila por zona, con medida, orden y críticos que se mitigan y se reubican) y GeoJSON para el mapa.

## 3. Conexión con sistemas institucionales
| Sistema | Qué aporta | Cómo se conectaría | Mapeo a nuestros campos |
|---|---|---|---|
| **Catastro** | Predios, construcciones, uso, avalúo, año | API REST/WFS del gestor catastral o carga periódica de GeoJSON/CSV; clave `codigo_predial` ↔ `id_inmueble` | `codigo_predial`, `uso`, `anio_construccion_aprox`, `area_construida_m2`, `avaluo_catastral_cop` |
| **SISBÉN** | Grupo socioeconómico del hogar | Consulta autorizada por convenio, solo el grupo (A–D) por hogar, sin nombres; tabla separada de acceso restringido | `grupo_sisben` |
| **POT / gestión del riesgo** | Polígonos de amenaza, suelo de protección, cauces | WMS/WFS o GeoJSON publicado por Planeación; versionado por fecha del estudio | `zonas_amenaza.geojson`, `nivel_amenaza` |
| **Emergencias (sistema de atención)** | Eventos y afectación | Importación de eventos (CSV/API REST) y webhook de nuevos eventos | `eventos_historicos` |
| **IDEAM / estaciones** | Lluvia horaria | API o CSV por estación; comparación con `umbral_lluvia_mm_h` de cada zona | `lluvia_horaria`, alerta por lluvia |
| **Visitas de campo** | Estado técnico, nuevas construcciones | Registro desde el celular (formulario) que actualiza `fecha_ultima_visita` y estado estructural | `fecha_ultima_visita`, `estado_estructural` |

## 4. Actualización de datos
Cada fuente se carga desde la vista de admin (o un job programado) como una **edición** nueva: el pipeline Python valida y limpia, genera el reporte de calidad (duplicados, coordenadas, vacíos), y solo se publica una edición aceptada. El riesgo se recalcula y la edición guarda el `method_id` y la `revision` del perfil (hoy OFICIAL-1 `1.4.0-matrix-cuts`); las ediciones anteriores conservan la suya y siguen consultables. Si una fuente falla, sigue vigente la edición anterior con su fecha.

## 5. Canales de notificación
`NotificationProvider` con proveedores intercambiables (Twilio SMS/WhatsApp, correo, push o llamada automatizada). Flujo: elegir zona → destinatarios elegibles (solo `acepta_notificaciones = True` para mensajes a hogares) → vista previa → aprobación humana → envío → estado y auditoría. Alertas generales por zona no requieren consentimiento individual. En el reto: simulado o con números de prueba.

## 6. Protección de datos (Ley 1581 de 2012)
Minimización (sin nombres ni documentos; teléfono enmascarado); separación de hogares en tablas restringidas; cinco roles con acceso distinto: `admin` (datos y auditoría), `planner` (plan, mensajes y reportes), `field` (visitas de su zona), `family` (solo su hogar) y `public` (consulta anónima: solo agregados por zona o barrio, con supresión de celdas de menos de 5 inmuebles y cifras redondeadas); cifrado en tránsito y reposo; auditoría de accesos y envíos; consentimiento por canal con constancia y baja; retención limitada. Un registro real de ciudadanos requiere responsable del tratamiento, finalidad y aviso de privacidad de la entidad.

## 7. Escalabilidad
Otro territorio = otro conjunto de zonas y sus datos con el mismo esquema. Otras amenazas = nuevas variables específicas en A y nuevas medidas en el motor de intervención, sin cambiar la fórmula `A × (w1·VF + w2·VS) × E`.
