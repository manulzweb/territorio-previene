# PrevIA Civic Design System

PrevIA ayuda a consultar una amenaza, explicar la prioridad de intervención y seguir el plan de prevención. La interfaz sitúa el mapa y los datos de prevención en primer plano. La navegación, los estados y las acciones son consistentes entre roles.

## Implementación

`web/src/theme/tokens.ts` define la paleta, el espaciado, los radios y el movimiento. `CivicThemeProvider` aplica los tokens de Ant Design, carga la localización en español y expone variables `--civic-*` para CSS Modules. `web/src/lib/tokens.ts` proporciona la misma paleta al lienzo de MapLibre y deck.gl, así como a las visualizaciones que necesitan valores hexadecimales.

La capa de componentes compartidos en `web/src/ui` preserva la semántica de la aplicación. Utiliza Ant Design para botones, segmentos, interruptores y diálogos. Los módulos usan tablas Ant Design para datos operativos y tablas HTML para alternativas textuales compactas. Los gráficos AntV se cargan en los módulos de análisis.

| Decisión | Aplicación |
| --- | --- |
| Marca y acción | Azul petróleo para la identidad, azul de acción para controles y enlaces, teal para información territorial. |
| Superficies | Fondo gris, superficie blanca, borde de 1 px. El borde de control es más oscuro que el borde de sección. |
| Tipografía | Inter, títulos de página de 24–28 px, texto de 14 px, metadatos de 12 px y números tabulares en tablas y métricas. |
| Espaciado | 4, 8, 12, 16, 24, 32, 40 y 48 px. Radios de 4, 6 y 8 px. |
| Riesgo | Bajo, medio, alto y crítico conservan texto y color. Crítico añade un rombo. Los rellenos medio y alto se oscurecieron para pasar 3:1 sobre blanco. |
| Amenazas | Inundación, deslizamiento e incendio forestal usan una escala separada de los niveles de riesgo. |
| Procedencia | La etiqueta indica si el dato viene del reto, de fuentes externas, del cálculo, de una proyección o de una simulación de notificación. |
| Movimiento | 120 ms para feedback, 180 ms para microinteracción y 240 ms para capas flotantes. El proveedor desactiva animaciones de Ant Design al detectar movimiento reducido. |

## Composición por tarea

- **Planeación** prioriza el territorio, su ranking y la ficha de riesgo. Los datos de zona e inmueble se consultan de forma progresiva.
- **Administración** reúne el estado de las ediciones, calidad, auditoría, sesiones y operación de mensajes con énfasis en tablas.
- **Campo** orienta la navegación a la zona asignada y a las visitas. Un listado acompaña al mapa.
- **Familia** aumenta legibilidad y muestra la ficha autorizada, medidas preventivas y consentimiento en lenguaje directo.
- **Público** combina consulta por zona o barrio y un listado agregado. Los datos individuales permanecen sujetos a los contratos y permisos existentes.

## Patrones de integración

Conservar el orden de encabezados y el estado en la URL cuando exista.
Usar nombres accesibles para controles que solo tienen icono. En diálogos, verificar el foco inicial, Escape y la devolución del foco al control de apertura. En tablas densas, limitar el desplazamiento horizontal al contenedor y mantener un acceso textual a la selección cartográfica.

Las visualizaciones deben declarar variable y unidad, fuente y filtros. Los mapas de densidad indican concentración de observaciones ponderadas. Los escenarios se identifican como proyecciones y conservan la misma escala al hacer comparaciones. La metodología y los resultados continúan siendo responsabilidad de los motores existentes.

Se tomaron como referencias los principios cartográficos de [Calcite](https://developers.arcgis.com/calcite-design-system/), la densidad de [Carbon](https://carbondesignsystem.com/), los componentes de [Ant Design](https://ant.design/) y las convenciones de lenguaje de [GOV.CO](https://www.gov.co/) y [GOV.UK](https://design-system.service.gov.uk/). La validación de marca con la Alcaldía se mantiene pendiente para adopción institucional.
