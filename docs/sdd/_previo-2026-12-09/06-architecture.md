# Arquitectura propuesta

Un monolito modular en FastAPI expone contratos de consulta, escenario y campaña. PostGIS conserva la edición analítica. Un proceso de trabajo independiente comparte código de dominio y despacha únicamente operaciones autorizadas mediante una bandeja de salida transaccional. El servidor de demo puede residir en el portátil del equipo.

| Frontera | Responsabilidad y dependencias |
|---|---|
| Interfaz React | Estado de sesión, filtros, zona e inmueble seleccionados, borrador de escenario y comparación. El mapa y la tabla consumen el mismo estado. La ficha solicita valores calculados al backend. |
| Adaptadores de fuente | Descarga fuera del recorrido interactivo, validación, cuarentena, cruces y publicación atómica del manifiesto. La caída de un portal no debe interrumpir un snapshot local aceptado. |
| Consulta espacial | Aplica bbox, filtros y límite, devuelve geometría pública simplificada y atributos permitidos. Las áreas e intersecciones se derivan de geometría analítica. |
| Riesgo y planificación | Funciones deterministas sobre valores normalizados y perfil versionado. El planificador compara intervenciones elegibles y delega al mismo motor el recálculo residual. |
| Comunicaciones | Resolver hogares vinculados, vigencia del permiso y canal en esquema restringido. Congelar audiencia, plantilla y versión para aprobación. Las capacidades del proveedor se prueban por canal. |
| Operación | Configuración pública separada de secretos de servidor, métricas de ingesta/latencia/entregas y auditoría con ID de correlación. Operador puede suspender despacho manteniendo habilitada la consulta. |

**Camino de lectura.** El navegador solicita índice de zonas y metadatos. Solo trae geometrías de la ventana seleccionada y, al hacer clic, la explicación detallada del inmueble. La comparación de escenarios reutiliza IDs estables y envía cambios de clase para actualizar el estilo.

**Camino de escritura.** Un escenario fija versión de datos y reglas. El backend valida alcance y parámetros y almacena entradas y salidas. El borrador de aviso referencia el escenario si corresponde. Ninguna transición del simulador autoriza despachos. La recepción de callbacks cuenta con trazabilidad separada de las peticiones del usuario.

**Evolución.** Partir con GeoJSON acotado. Medir antes de introducir tiles vectoriales y deck.gl. Separar un servicio solo cuando un módulo necesite capacidad o ciclo de despliegue distinto. Consultar [decisiones](../adr/README.md), [diagrama](../diagrams/README.md) y [contrato HTTP](../contracts/openapi.yaml).
