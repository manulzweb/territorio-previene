# Validación de la consulta pública

Las capturas corresponden a `/public` en simulación, con la base sin una edición publicada. Se usaron las mismas cinco resoluciones de la [línea base](../../before/taste/README.md): 1440×900, 1024×768, 768×1024, 390×844 y 320×720. Chromium midió un ancho de documento igual al ancho de la ventana en los cinco tamaños. El enlace «Iniciar sesión» queda visible a 320 px.

- [Checker de Design Taste](report.json) — código 1 porque la aplicación no usa el contenedor `.wrap` de la plantilla. El informe de las cinco resoluciones no reportó desbordamiento horizontal. Las capturas se realizaron con Playwright, dado que la opción de capturas del checker falla sin `.wrap`.
- [Finish gate de Design Taste](gate.txt) — `GATE: FAIL 26 (round 1 of 3)`, 10 avisos. Corrió con el perfil documentado `service`. El diseño actual es una aplicación de consulta con paneles, mientras que parte de las reglas exige una página con hero de altura completa, CTA repetido, imágenes e interludios. Se conservaron los resultados originales, sin modificar el checker ni aplicar exclusiones.

El gate también señala la etiqueta del buscador y el foco en controles. La lectura de 6.04:1 contra blanco en el texto secundario supera 4.5:1 de WCAG AA para texto normal. El gate exige 7:1 para su regla tipográfica. El informe de gate indica que su analizador de texto quedó sin ejecutar.

Axe-core sin reglas desactivadas reportó cero violaciones en la consulta pública vacía y el inicio de sesión a 320×720. Con teclado se comprobó que «Saltar al contenido» enfoca el contenido principal y que la flecha derecha cambia de zonas a barrios. Con movimiento reducido, el token de duración normal se resolvió en `0ms`.

## Seguimiento

La segunda corrida registró 24 hallazgos después de añadir la etiqueta visible del buscador. La siguiente registró 23 tras reforzar el foco del buscador y oscurecer la descripción de los estados. El gate sigue fallando. Los hallazgos pendientes incluyen criterios de composición de la plantilla y detección del foco de los controles Ant Design. [Segunda corrida](gate-round-2.txt) · [Seguimiento](gate-followup.txt)
