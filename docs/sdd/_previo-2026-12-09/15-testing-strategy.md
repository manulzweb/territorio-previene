# Estrategia de pruebas

Fixtures pequeñas y marcadas sintéticas para aritmética, transiciones y comunicaciones. Para acreditar RF-01 se necesita aparte una muestra real con manifiesto. A continuación se especifican pruebas futuras.

| Prueba | Preparación / acción | Oráculo |
|---|---|---|
| QA-01 fuente | Repetir importación de una edición con lote incompleto y registros repetidos | Misma cardinalidad de IDs únicos al repetir el lote completo. Fallo parcial mantiene edición anterior. |
| QA-02 mapa | Cargar dos zonas, escoger huella en borde y después en lista | Ficha e ID coinciden, eje lon/lat dentro de Barranquilla, una asignación territorial para agregación. |
| QA-03 riesgo | Evaluar fixture manual en límites 0 y 100 y justo por debajo, en y por encima de cada umbral del perfil | Puntaje reproducible, categoría por valor previo al redondeo de presentación y contribuciones verificables. Repetir con variable faltante y con indicador de manzana. |
| QA-04 plan | Dos zonas y presupuesto para solo una medida. Agregar dependencia incumplida, empate y caso sin opción | Orden estable, gasto dentro del límite y motivo de descarte. Efecto desconocido queda visible. |
| QA-05 simulación | Cuatro inmuebles sintéticos. A pasa de crítico a alto en peor amenaza, B sigue crítico por otra, C pasa de medio a bajo y D carece de cobertura inicial suficiente | Un crítico desciende entre dos críticos iniciales comparables. D figura en excluidos. Duplicar filas de amenaza conserva la cuenta. Repetir sin cambios devuelve cero descensos entre comparables. |
| QA-06 comunicaciones | Probar ambos canales con lista de pruebas, aprobación vigente, doble clic, callback tardío, timeout incierto y revocación | Un intento lógico por clave, conciliación de inciertos, registro por canal y ninguna salida a un contacto revocado. Cancelar distingue pendientes de ya entregados. |
| QA-07 acceso | Analista intenta aprobar, visitante consulta datos de contactos, callback con firma inválida | Acceso denegado, sin exposición de PII ni cambio de estado. |
| QA-08 experiencia | Móvil, teclado, sin WebGL y con red interrumpida | Lista conserva el flujo esencial. Foco vuelve al disparador, datos anteriores rotulados y mediciones registradas. |
| QA-09 ensayo | Reiniciar sistema local, restaurar edición, presentar en cinco minutos y abrir artefacto desde otro dispositivo | Los cuatro resultados del reto aparecen y la evidencia identifica transportes comprobados, simulados o bloqueados. |

**Registro de salida.** Responsable anota versión, fixture, resultado esperado y observado, hora y enlace a evidencia depurada. Fallos en RF-01/02/03, autorización, integridad de conteos o exposición de PII bloquean la aceptación. Tratar por separado éxito del proveedor y recepción en el dispositivo.
