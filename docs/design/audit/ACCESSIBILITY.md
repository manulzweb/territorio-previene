# Accesibilidad de la línea base

La prueba existente de Playwright del portal público aprobó sus aserciones axe con respuestas grabadas. Su alcance es el estado cubierto por `web/e2e/flows.spec.ts`.

La captura del portal público sin una edición publicada muestra que el enlace «Iniciar sesión» queda recortado horizontalmente a 320 px. A 390 px el enlace ocupa dos líneas y el distintivo «OFICIAL-1» pierde continuidad. El informe de Design Taste registra desbordamiento horizontal a 320 px. [Capturas e informe](before/taste/README.md)

Una comprobación con Chromium a 1440 y 320 px, con movimiento reducido emulado, encontró este orden inicial con Tab: «Saltar al contenido», marca PrevIA, «Iniciar sesión» y «Zonas de amenaza». A 320 px el enlace de sesión recibió el foco, pero su caja sobresalía 39 px por el borde derecho.

La revisión estática identificó una regla global de movimiento reducido y una variante de encuadre cartográfico inmediato. Quedan pendientes los recorridos manuales con teclado, lector de pantalla, zoom y movimiento reducido en los flujos autenticados, así como la evaluación completa de WCAG 2.2 AA. [Revisión de movimiento](MOTION-REVIEW.md)
