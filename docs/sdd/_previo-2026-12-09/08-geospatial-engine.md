# Motor geoespacial

RF-01 usa huellas reales seleccionables. RF-02 necesita un cruce reproducible a escala adecuada. RF-03 requiere contar una vez cada construcción incluso cuando cruza dos polígonos. El navegador dibuja lo resuelto por el corte analítico.

## Preparación del cruce

- Recortar por límite oficial y zonas piloto. Preservar geometría completa de cada construcción seleccionada para medir intersecciones. Un recorte de visualización en pantalla nunca cambia el denominador del plan.
- Índice de envolventes para candidatos y prueba geométrica exacta posterior en EPSG:9377. Conservar cada componente de MultiPolygon. A un mero contacto de borde asignar área cero. Si la construcción intersecta dos barrios, asignar para conteos al de mayor área interior; en empate usar ID estable y marcar ambigüedad para revisión. Registrar ambos porcentajes.
- Aplicar regla análoga para **identificar el contexto censal**, manteniendo la referencia original y las zonas ambiguas. Un atributo de la manzana conserva esa unidad en la ficha de una construcción. Ante discordancias importantes de edición, dejar incompleto el componente social.
- Para amenazas conservar la distribución de área por clase, incluidos sectores sin cobertura. Disolver solapes de la misma clase; contrastar solapes entre clases con la leyenda y marcar conflicto si son excluyentes. Propuesta inicial a validar por especialista: clase de mayor superficie cartografiada solo cuando se confirme cobertura suficiente según el estudio, conservar el detalle de clases minoritarias. Cobertura parcial sin regla validada, conflicto no resuelto o escala insuficiente dan estado indeterminado. Mantener separado este procedimiento del agregado entre las tres amenazas.
- Recalcular sobre geometría analítica, con método y versión fijados. La simplificación de vértices, clusters y radio de selección son exclusivamente cartográficos. Comparaciones antes/después comparten IDs, cortes, reglas, unidad y cámara.

## Semántica territorial

|Amenaza oficial|Candidatos|Condición de interpretación|
|---|---|---|
|Inundación por desbordamiento|POT U-11, capa 77; IDEAM para contexto de cuenca|Determinar procedimiento de asignación 2011/2023 y el origen del fenómeno en el estudio y zona. Clase genérica de inundación, anegamiento pluvial o aviso regional por sí solos no sustentan esa etiqueta.|
|Deslizamiento|POT U-10, capa 73|Confirmar subclases que corresponden a deslizamiento. Separar licuefacción y clases desconocidas, fijar ámbito de edición y método por zona.|
|Incendio de cobertura vegetal|Mapa distrital o paquete del organizador; candidato nacional IGAC Atlas 2024|Comprobar resolución, intersección y vigencia. A escala territorial mostrar predisposición con su leyenda. Si carece de escala predial aceptable, el resultado por inmueble es indeterminado. WorldCover apoya lectura de cobertura y FIRMS añade detecciones fechadas.|

## Cartografía integrada y respuesta a fallos

MapLibre GL JS con estilo vectorial propio. Capas ordenadas de fondo neutro, referencia territorial, amenazas con trama, construcciones, selección y etiquetas. Usar claves estables para seleccionar por mapa o lista. Estilos deterministas por clase, leyenda activa, patrón de sin datos, escala y atribuciones visibles. Conmutador antes/después mantiene viewport y foco; el inspector muestra clase, score, factores y procedencia. [Diseño del producto](13-ux-ui-design-system.md).

Para el primer corte, GeoJSON de zonas pequeñas y simplificación por zoom. Distinguir una respuesta vacía válida de un error y de un bbox fuera de cobertura. Pedir detalle solo al seleccionar, cachear por snapshot y filtro, cancelar lecturas al cambiar escenario y descartar respuestas obsoletas. Si WebGL falla, ofrecer listado territorial con idénticos filtros, explicación y comparación. Si falla el fondo externo, dibujar límites, huellas y etiquetas con activos locales autorizados.

Tras completar el flujo P0, evaluar teselas vectoriales si transferencia o memoria incumplen los presupuestos de [rendimiento](05-non-functional-requirements.md). Añadir clustering de puntos para observaciones numerosas, no para sumar niveles ordinales. Heatmaps solo para densidad con unidad y radio declarados. 3D por altura únicamente si unidad y completitud están verificadas; mantener modo plano y controles de movimiento reducido. Evitar cuantificar severidad por tamaño visual. Deck.gl ofrece capas GPU especializadas si el perfil real lo justifica.

**Criterios GIS de aceptación.** Una entidad sobre un límite aparece una vez en el ranking, una entidad con hueco en la geometría conserva el hueco tras reproyección, un punto FIRMS nunca cambia por sí solo el estado a incendio confirmado, una consulta sobre datos faltantes identifica el factor ausente y la lista reproduce la selección tras mover o desactivar el mapa. Validar un caso dentro, uno fuera, uno en borde y uno multipartes mediante inspección cruzada en SIG.
