# PrevIA antes y después

Los recorridos protegidos comparan la edición de demostración de OFICIAL-1 con los mismos roles, rutas y datos grabados en Chromium. Los cinco viewports son 1440×900, 1024×768, 768×1024, 390×844 y 320×568. La consulta pública se comparó en el estado sin edición publicada, a 320×720 en su tamaño mínimo.

| Hallazgo de la línea base | Resultado observado | Comparación |
| --- | --- | --- |
| El mapa empezaba después de 13.000 px de ranking a 768, 390 y 320 px. | En la vista inicial, el mapa empieza alrededor de 122 px a 768 y 198 px a 390 y 320. El ranking sigue disponible debajo del mapa en esos tamaños. | [Territorio a 390 px](after/flows/comparacion-territorio-390.jpg) |
| Al abrir la ficha a 1024 px, el lienzo se reducía a 64 px. | La ficha se superpone como panel modal. El mapa conserva unos 517 px de ancho y vuelve a estar disponible al cerrarla. | [Ficha a 1024 px](after/flows/comparacion-ficha-1024.jpg) |
| El documento de 320 px llegaba a 365 px y el contenido de simulación desbordaba. | El documento de territorio y el de simulación miden 320 px. Las tablas de análisis se desplazan dentro de su propio contenedor. | [Simulación a 320 px](after/flows/comparacion-simulacion-320.jpg) |
| La navegación horizontal escondía secciones en móvil. | Un botón abre la lista completa de destinos del rol. Escape cierra la navegación y devuelve el foco al botón. | [Navegación a 390 px](after/flows/comparacion-navegacion-390.jpg) |
| El título de campo quedaba sobre un fondo casi negro. | El encabezado de campo y la acción cartográfica usan texto oscuro sobre superficie clara. | [Campo a 390 px](after/flows/comparacion-campo-390.jpg) |
| Las prioridades de las vistas familiar y administrativa competían con el marco compartido. | La ficha familiar prioriza qué hacer y el consentimiento. Administración muestra la edición, calidad de datos y acciones operativas en una consola compacta. | [Familia](after/flows/comparacion-familia-390.jpg) · [Administración](after/flows/comparacion-administracion-1440.jpg) |

Las capturas de los mismos estados están en las series [antes](before/flows/) y [después](after/flows/). La revisión pública incluye [las cinco capturas, el checker y el gate de Design Taste](after/taste/README.md). Las teselas externas se excluyeron de las capturas protegidas para comparar las capas bajo las mismas condiciones.
