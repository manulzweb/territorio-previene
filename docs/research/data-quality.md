# Control de calidad de cada corte

Los siguientes son criterios de admisión propuestos. Durante la investigación se inspeccionaron metadatos. Los resultados estadísticos del territorio están pendientes de la primera extracción. [Bitácora](api-verification.md).

|Prueba y unidad|Criterio y respuesta ante fallo|
|---|---|
|Integridad de extracción por capa y filtro|Comparar total de OID únicos con conteo en el corte y con el total de objetos recuperados. Una página incompleta impide publicar el nuevo corte. Guardar causas y últimos IDs sin datos personales.|
|Referencia espacial por capa|Identificar CRS y orden de ejes. Transformar dos puntos de control al sistema métrico común, contrastar con anexo o límite distrital. Acordar tolerancia con cartografía según escala. Detener si faltan datum o transformación.|
|Topología por entidad|Medir vacías, polígonos inválidos y áreas nulas. Conservar fuente inmutable; registrar método, área antes/después y revisión de reparaciones. Poner en cuarentena cambios ambiguos.|
|Identidad por construcción|Distinguir polígonos multipartes, unidades verticales y construcciones históricas. Detectar varias geometrías por clave estable y relaciones 1:N. Reportar duplicados o joins ambiguos antes de comparar escenarios.|
|Cobertura por barrio y amenaza|Publicar total de construcciones únicas, válidas H/F/S, faltantes por motivo y evaluables según metodología. Comparar extensión de cada capa con las zonas del piloto y mostrar zonas sin información. El borde de un archivo no representa frontera de seguridad.|
|Semántica por categoría|Inspeccionar valores distintos de Amena2011 y Amena2023 respecto a versión y leyenda. No convertir “Licuefaccion” en deslizamiento ni profundidad en probabilidad. Distinguir tipo de inundación y estado de confirmación de incendio.|
|Contexto social por manzana|Contar coincidencias, denominadores cero, registros anonimizados y vigencia de código. Asignar fuente y año por inmueble como contexto territorial. Mantener suprimidos como desconocidos y respetar nivel de publicación de DANE.|
|Cambios de esquema y frescura|Comparar campos, tipos, dominios, edición y huella de origen. Rechazar cambio incompatible. Para productos periódicos revisar la vigencia declarada del custodio. Sin fecha de observación usar “desconocida”, nunca fecha de extracción como sustituto.|
|Difusión|Lista blanca para mapa, API y logs, sin titulares, direcciones, matrícula, teléfonos ni joins de contacto. Revisar atribuciones y condiciones. Las revisiones y bajas de autorización también se aplican al reintento de alertas.|

El manifiesto de salida incluirá cantidades de entrada, exclusiones por motivo, cantidades publicables, CRS, filtro, rango de fechas, cobertura y responsable. Un corte con exclusiones válidas puede publicarse indicando el denominador y limitaciones. Un cambio de snapshot exige recalcular línea base y escenarios antes de compararlos.
