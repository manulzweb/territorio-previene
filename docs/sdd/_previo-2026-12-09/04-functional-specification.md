# Especificación funcional

| Caso / historia | Recorrido y estado final | Excepción verificable |
|---|---|---|
| UC-01. Como analista quiero ubicar exposición real | Abrir edición del piloto → filtrar amenaza y zona → seleccionar en mapa o lista → ver inmueble y procedencia. Volver conserva zoom y filtros. | Capa sin cobertura o GPU caída presenta motivo y tabla navegable. |
| UC-02. Como especialista quiero revisar el puntaje | Abrir ficha → ver valor original, transformación, peso, contribución y unidad espacial por factor → consultar fuente, fecha y regla de clase. | Faltante indispensable deshabilita clasificación y enlaza causa. Una manzana se identifica como contexto agregado. |
| UC-03. Como planificadora quiero asignar presupuesto | Elegir zonas → comparar opciones elegibles y costo → aplicar límites → leer ranking, desempate y motivos de exclusión. | Presupuesto insuficiente produce plan vacío explicado. Empates se resuelven con regla estable. |
| UC-04. Como planificadora quiero contrastar dos planes | Duplicar escenario, editar medida e intensidad, recalcular y alternar mapa inicial/proyectado con la misma leyenda. Seleccionar una transición en la tabla muestra los inmuebles que la componen. | Cambio de versión exige recalcular ambos escenarios. Escenario sin coeficiente no genera un beneficio numérico implícito. |
| UC-05. Como operadora quiero preparar un aviso | Seleccionar zona → amenaza, plantilla y canal → previsualizar número de contactos elegibles y descartes → solicitar aprobación. | Cero contactos permite solo directorio de prueba autorizado, seleccionado explícitamente. |
| UC-06. Como aprobadora quiero controlar cada emisión | Revisar versión y destinatarios → autorizar → consultar estados por canal. Una edición posterior requiere nueva aprobación. Actualización o cancelación deja rastro y referencia al aviso previo. | Revocación previa al despacho bloquea al destinatario. Estado de proveedor incierto requiere conciliación. |
| UC-07. Como custodio quiero retirar una edición | Validar manifiesto y muestras → activar snapshot aceptado. Al detectar defecto recuperar última edición aprobada. | Fallo parcial conserva la versión anterior y muestra antigüedad al usuario. |

**Estados de pantalla.** Carga inicial con leyenda provisional, resultados disponibles, selección sin coincidencias, datos parciales, error recuperable y edición anterior disponible. Identificar causa y acción siguiente en cada vacío. El cálculo de un escenario usa ID de petición para ignorar respuestas tardías. El aviso en borrador permanece independiente del escenario.

**Actores y límites.** Consulta agregada para observación, detalle técnico para analista, edición de plan para planificadora, gestión de candidatos por operadora, autorización para aprobadora y publicación de datos por custodio. El proveedor solo informa estados. Los roles se comprueban en servidor.
