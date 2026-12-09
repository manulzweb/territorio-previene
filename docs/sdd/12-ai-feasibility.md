# Viabilidad de inteligencia artificial

> **Actualización 2026-12-09 (reto oficial).** La IA es P2 y no alimenta el puntaje (D-016, D-022). Prevalece `24-reto-oficial-y-sample.md`.

**Decisión técnica propuesta.** La ficha, el ranking, el simulador y el envío de prueba deben pasar las mismas pruebas con cualquier servicio de modelos desconectado. El MVP construye las explicaciones desde factores ordenados y reglas versionadas. [ADR-09](../adr/README.md)

| Candidato | Insumos y salida aceptables | Condición para evaluar después del MVP |
|---|---|---|
| Copiloto territorial | Intención de consulta sobre zonas y resultados ya publicados. Selección de herramientas de solo lectura con permisos del usuario. | Banco de preguntas con respuesta esperada, rechazo de zonas inexistentes y evidencia vinculada a la instantánea. |
| Explicación en lenguaje natural | Puntaje, factores y contribuciones de la traza determinista. Cada afirmación recupera su factor por ID. | Verificación exacta de valores, unidad, escenario y etiqueta de incertidumbre. Fallo devuelve plantilla. |
| Mensaje preventivo | Borrador a partir del texto institucional aprobado, categoría y zona. El operador revisa antes de iniciar el flujo de envío. | Conservar alcance, instrucciones y vigencia. Solicitudes de evacuación requieren protocolo aprobado. Ningún permiso de despacho en el modelo. |
| Búsqueda documental | Extractos de corpus público autorizado, con documento, versión y fragmento. | Medir cobertura de citas y abstención ante documentos insuficientes. Tratar instrucciones incrustadas como contenido. |
| Predicción | Eventos históricos confirmados, ventanas de exposición, covariables disponibles en el momento y etiquetas con cobertura conocida. | Verificar muestra suficiente por amenaza, separación por tiempo y zona, calibración y comparación con regla simple. |

**Prueba propuesta para habilitar un piloto.** Especialista territorial prepara preguntas con números cercanos a los límites de categoría, datos faltantes, versión anterior del plan, un foco térmico y solicitudes de identificar hogares. Evaluar dos revisores con criterios independientes de fidelidad, privacidad y comprensión. Un cambio en cifra, clasificación, certeza, orden de intervención o instrucción de emergencia bloquea la salida. Registrar solo versión de modelo, referencias y resultado de validación con retención aprobada. La ausencia de un set etiquetado mantiene predicción en investigación.

**Límite de datos.** Enviar únicamente métricas agregadas aprobadas, sin teléfonos, direcciones, perfiles del hogar, geometría individual ni credenciales. Examinar jurisdicción, retención, costos y contrato antes de habilitar inferencia remota. La comparación contempla también inferencia local. [Comparación](../research/technology-comparison.md)
