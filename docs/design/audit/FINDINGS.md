# Hallazgos de la interfaz inicial

Las capturas corresponden a `427c75f972929d45db4992ba3b988c928b086193` y a los tamaños 1440 × 900, 1024 × 768, 768 × 1024, 390 × 844 y 320 × 568 píxeles CSS. Se usó Chromium 156 con Playwright y renderizado WebGL por software. La aplicación se sirvió desde Vite y las solicitudes de negocio se reprodujeron con `web/src/test/replay.ts`, usando una sesión de demostración por rol y los resultados grabados de OFICIAL-1. Para las capturas de carga y error se retuvo deliberadamente la respuesta de inmuebles o se devolvió un 500. Las teselas externas se omitieron, como en las pruebas E2E del repositorio. Los puntos, polígonos y controles visibles provienen de las capas locales.

| Prioridad | Hallazgo observado | Evidencia |
| --- | --- | --- |
| P0 | En 768, 390 y 320 px, el mapa del planificador comienza entre 13.233 y 13.344 px desde la parte superior del documento de referencia. El ranking muestra hasta 200 filas antes del mapa y ocupa el primer viewport tras los filtros. El panorama territorial requiere un desplazamiento largo. | [Tablet, entrada](before/flows/768-planner-territory.jpg), [móvil, mapa tras desplazar](before/flows/390-planner-map-scrolled.jpg) |
| P0 | En 1024 px, abrir la ficha reduce el mapa de 448 a 64 px. La leyenda, de unos 224 px, invade el panel y se cruza con los indicadores del inmueble. A 1440 px la ficha reduce el mapa de 864 a 480 px. | [Ficha a 1024 px](before/flows/1024-planner-property-drawer.jpg), [ficha a 1440 px](before/flows/1440-planner-property-drawer.jpg) |
| P0 | En los cinco tamaños, el inspector se anuncia con `role="dialog"`, pero al abrirlo el foco permanece en «Abrir ficha de INM-00473» y Escape deja la ficha abierta. El modal de alerta sí recibe el foco y responde a Escape. | [Inspector](before/flows/1440-planner-property-drawer.jpg), [modal de alerta](before/flows/1440-planner-alert-modal.jpg) |
| P0 | A 320 px, el documento mide 365 px de ancho debido al encabezado y deja «Salir» fuera del primer encuadre. El contenido territorial de 320 px ocupa 338 px y la simulación ocupa 423 px tanto a 320 como a 390 px. En la captura de la medición, al desplazar al resultado se corta el comienzo del texto. | [Territorio a 320 px](before/flows/320-planner-territory.jpg), [simulación a 320 px](before/flows/320-planner-zone-simulation.jpg), [simulación a 390 px](before/flows/390-planner-zone-simulation.jpg) |
| P0 | El encabezado «Visitas de campo» de 24 px pierde legibilidad. El color computado del título es `oklch(0.208 0.042 265.755)` y el fondo base es `rgb(7, 11, 18)`. El aviso de zona sin asignar es visible. | [Campo a 390 px](before/flows/390-field-unassigned.jpg), [campo a 1440 px](before/flows/1440-field-unassigned.jpg) |
| P1 | La navegación del planificador ocupa 1213 px y se desplaza horizontalmente dentro de 390 o 320 px. Solo una parte de las secciones aparece al entrar. En tablet, la navegación vertical consume 224 de los 768 px disponibles y el espacio restante pasa al apilado de ranking y mapa. | [Navegación inicial](before/flows/390-planner-territory.jpg), [navegación desplazada](before/flows/390-planner-mobile-navigation.jpg), [tablet](before/flows/768-planner-territory.jpg) |
| P1 | En territorio, la procedencia compite con el título dentro de la columna de filtros. «Riesgo por inmueble» ocupa tres líneas incluso a 1440 px. Sobre el mapa móvil, los marcadores coinciden visualmente con los controles de capas y la leyenda. | [Escritorio](before/flows/1440-planner-territory.jpg), [mapa a 320 px](before/flows/320-planner-map-scrolled.jpg) |
| P1 | Administración, campo, familia y planeación comparten el mismo marco oscuro con cuadrícula. La ficha familiar prioriza el resumen de riesgo y «Qué hacer», aunque el nivel, el contexto territorial y el consentimiento compiten en el mismo bloque visual. La consola de datos usa una jerarquía de indicadores compacta y el enlace «Carga de datos». | [Administración](before/flows/1440-admin-data-quality.jpg), [familia](before/flows/390-family-sheet.jpg) |

## Recorridos registrados

Todas las filas se capturaron en los cinco tamaños, salvo el mapa desplazado y la navegación móvil, que corresponden a los tamaños donde esos estados aportan evidencia. Los archivos se nombran `<ancho>-<estado>.jpg` en [before/flows](before/flows/).

| Ruta | Estados capturados |
| --- | --- |
| `/planner/territory` | Entrada con 910 inmuebles, filtro de nivel crítico con 66 inmuebles, ficha desde el ranking, simulación de reubicación, filtro sin resultados, carga, error con reintento, mapa desplazado a 768/390/320 y navegación horizontal a 390/320. |
| `/planner/plan` | Plan de prevención por zona. |
| `/planner/simulation` | Escenario proyectado tras seleccionar «Simular intervención». |
| `/planner/communications` | Modal de preparación de alerta con foco inicial dentro del diálogo y cierre por Escape. |
| `/admin` | Indicadores y reporte de calidad de la edición publicada de demostración. |
| `/field`, `/field/map`, `/403` | Cuenta sin zona asignada, mapa de campo y redirección al intentar abrir administración. |
| `/family` | Ficha de la cuenta de demostración, recomendaciones y decisiones de consentimiento. |

El navegador no emitió errores de JavaScript sin capturar durante esta serie. La línea base visual cubre estos recorridos y [la consulta pública](before/taste/README.md). Quedan por capturar otras subrutas, casos de campo con zona asignada y la integración visual con teselas remotas. Las dimensiones y la navegación se observaron en Chromium, y las comprobaciones de teclado se limitaron a la ficha y al modal citados.
