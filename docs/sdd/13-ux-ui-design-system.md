# Diseño de la experiencia cartográfica

> **Actualización 2026-12-09 (reto oficial).** La interfaz es React (D-026); los roles son admin, funcionario y consulta pública (ver `14-security-privacy.md`). La interfaz estética es bonus P1. Prevalece `24-reto-oficial-y-sample.md`.

**Composición.** Escritorio con lienzo vectorial continuo, selector de amenaza y fecha arriba, leyenda y atribución persistentes, y panel contextual de zona, inmueble o plan. En móvil el mismo panel se convierte en hoja inferior, con control para expandirlo y botón de retorno que conserva selección. La tabla es una entrada equivalente al mapa.

| Capa de abajo arriba | Codificación propuesta | Interacción |
|---|---|---|
| Fondo local, agua, vías, límites | Agua azul oscuro, calles tenues y tipografía de alto contraste. Respetar atribución del proveedor. | Alternar detalles sin perder el área piloto. |
| Amenaza | Polígono translúcido con trama propia y leyenda de fuente, resolución y fecha. | Inspección independiente del inmueble. |
| Inmuebles | Bajo azul, medio amarillo, alto naranja y crítico púrpura oscuro. Indeterminado gris tramado. | Borde doble y etiqueta de clase para selección. Buscar ID en tabla, enfocar con Enter, cerrar con Escape y devolver foco. |
| Plan | Contorno de zona y símbolo por medida. Antes/después comparte escala, cámara y clasificación. | Alternar estado o seleccionar transición. Anunciar el conteo actualizado al lector de pantalla. |
| Contexto P1 | Clúster con conteo en escalas pequeñas, calor por densidad con unidad. Altura 3D solo con atributo verificable. | Desagregar al acercar. Ocultar capas auxiliares por defecto. |

**Secuencia de lectura.** El panel abre con zona, medida, razón y contador de críticos comparables. Desde una fila se accede a factores, calidad y fuente. Cada valor lleva una etiqueta textual de observado, estimado o simulado. El botón de mensajería abre una vista previa separada con el rótulo «PRUEBA».

**Movimiento.** Cámara de corta duración al elegir zona, sin secuestro del zoom. Con movimiento reducido, cambio inmediato. Mantener mapa operable durante peticiones. Identificar controles con icono y nombre. Validar la paleta con las geometrías reales y el contraste medido de textos, foco y límites.
