# Constitución del producto

**Mandato.** Que el equipo responsable de la prevención del riesgo decida qué zonas atender primero, con qué medida y en qué orden, antes de que ocurra un desastre (Ley 1523 de 2012), y pueda explicar cada decisión. El comité competente conserva la decisión.

| Principio | Regla para aceptar un cambio |
|---|---|
| El reto manda | El documento oficial del reto prevalece sobre cualquier supuesto del equipo (`24-reto-oficial-y-sample.md`). |
| Explicabilidad | Cada puntaje se explica por variable. Cada decisión del plan cita su regla. Nada es una caja negra. |
| Calidad de datos visible | Los errores del sample se detectan, se tratan y se muestran con conteos. Nada se corrige en silencio. |
| Reproducibilidad | Mismos datos + mismo perfil (`method_id`) = mismo puntaje, orden y explicación. |
| Privacidad (Ley 1581/2012) | Vistas públicas solo con agregados por zona o barrio, nunca hogares. Mínimo dos roles. Mensajes a un hogar solo si `acepta_notificaciones = True`. Sin teléfonos ni datos personales reales. |
| Honestidad | Todo dato es sintético y se rotula. Costos y eficacia de medidas son supuestos declarados. Un envío simulado se rotula «SIMULADO». |
| IA | Opcional (P2). Nunca alimenta el puntaje. |
| Ingeniería | Contratos versionados, pruebas sobre el cálculo y el pipeline, revisión cruzada de cambios en el modelo. |
| Alcance | Primero la cadena P0 completa y reproducible; luego un bonus funcionando; luego lo demás. |

**Definition of Done de una historia.** Criterio de aceptación observado en la entrada normal del producto, prueba automatizada del cálculo cuando aplique, vínculo requisito–tarea–evidencia, y revisión de que no se exponen datos de hogares en vistas públicas. Para el MVP: el flujo completo corre en local con instrucciones y al menos un bonus funciona en la demo.

**Convenciones.** OF = documento oficial. EST = objetivo propio. D = decisión (`DECISIONS.md`). PV = pendiente de validación. T = tarea (`BACKLOG.md`).
