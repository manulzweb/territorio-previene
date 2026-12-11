# Prioridades de PrevIA como producto completo

Referencia investigada el 11 de diciembre de 2026. [README de KillaConnect en 391b6cb](https://github.com/Manuuell/KillaConnect/blob/391b6cb86b8d6f64a7d5481980c0f64dff2f8804/README.md). El README describe una demo pública, una curva de impacto por presupuesto y reportes ciudadanos con canales propios. Alcance y estado de esos módulos según la documentación del proyecto.

Comparamos con la rúbrica del reto en `docs/sdd/24-reto-oficial-y-sample.md`. Las clasificaciones iniciales de los dos proyectos vienen de modelos diferentes. La reducción proyectada se interpreta con los supuestos de cada modelo.

| Frente | Qué debe poder demostrar PrevIA |
| --- | --- |
| Impacto y calidad técnica, 50 % | Explicar el puntaje de una vivienda, mostrar la prioridad de su zona y constatar que el resumen, el mapa y los CSV corresponden a la misma edición. Distinguir resultados actuales de escenarios. |
| Plan, 15 % | Comparar el costo y la reducción proyectada de un conjunto de zonas, señalar partidas sin cuantificar y abrir la ficha de la decisión desde el mapa. La selección de zonas es manual. Un optimizador presupuestal requiere costos completos y una definición explícita de restricciones. |
| Viabilidad, 15 % | Arrancar con el sample oficial, publicar los resultados reproducibles y demostrar el recorrido desde un navegador limpio. Incluir costos de operación del piloto y evidencia de reinicio y restauración. |
| Interoperabilidad y privacidad, 20 % | Verificar que los CSV y el PDF se generan de la edición publicada, que la vista pública entrega agregados y que cada rol accede solo a sus rutas y datos. |
| Participación y bonus | Conectar el aviso con la acción de campo y el seguimiento. Verificar invitación, consentimiento, entrega y registro con cuentas de prueba. Evaluar reportes ciudadanos ligados a una zona como siguiente módulo. |

## Evidencia técnica de esta iteración

Se aplicaron 13 migraciones y se publicó la muestra oficial en PostgreSQL 15 temporal. La API devuelve 910 viviendas distribuidas en 189 de riesgo bajo, 388 medio, 244 alto y 89 crítico. El plan base proyecta 89 a 0 y el motor atribuye 54 a mitigación y 35 a reubicación. Esta proyección depende de los supuestos del escenario.

Los dos CSV regenerados por HTTP coinciden byte por byte con los versionados. La ejecución local usó la cola en memoria. La verificación de Compose y Redis para la versión final sigue pendiente.
