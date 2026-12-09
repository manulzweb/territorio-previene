# Estrategia de pruebas

Datos: el sample oficial (verificado) más fixtures sintéticas pequeñas para casos límite.

| Prueba | Acción | Oráculo |
|---|---|---|
| QA-01 pipeline | Ejecutar el pipeline sobre el sample | 915→910; 5 duplicados, 3 coordenadas, 6 barrios, 37 vacíos; 41 construcciones 2026 (30 sin visita); 1.220 hogares y 4.560 personas; sin inconsistencias de joins. (Implementada: api/pipeline/tests/test_pipeline.py`.) |
| QA-02 mapa | Cargar zonas e inmuebles, seleccionar en mapa y lista | Ficha e `id_inmueble` coinciden; cada inmueble dentro del polígono de su zona. |
| QA-03 riesgo | 10 inmuebles calculados a mano; monotonía; determinismo | Puntaje y nivel reproducibles; el explicador recompone el puntaje; datos imputados señalados. |
| QA-04 plan | Reglas con umbrales sobre zonas de prueba | Medida y orden esperados; empates estables. |
| QA-05 simulación | Fixture con inmuebles que cruzan umbral | Conteo de críticos que bajan correcto; vigilar/comunicar no cambian el puntaje. |
| QA-06 privacidad y roles | `publico` pide detalle; `funcionario` pide carga; sin sesión pide carga | Acceso denegado; respuestas públicas sin hogares; carga solo `admin`. |
| QA-07 notificaciones (bonus) | Zona con hogares con y sin consentimiento | Solo `acepta_notificaciones = True` reciben mensaje dirigido; simulado rotulado. |
| QA-08 experiencia | Móvil y teclado | Flujo esencial usable con lista si falla el mapa. |
| QA-09 ensayo | Arranque limpio con Docker y demo de 5 minutos | Se ven los resultados del reto y al menos un bonus. |

Un fallo en QA-01 a QA-06 bloquea la entrega.
