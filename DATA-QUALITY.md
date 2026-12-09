# DATA-QUALITY

## Actualización 2026-12-09: Data Quality Pipeline del sample oficial (Capa 1, P0)
Criterio de evaluación directo («detectó y trató los errores del sample»). Cada paso emite conteo, regla y bandera por registro, y se muestra en la UI y en un reporte descargable.

| Paso | Regla | Resultado esperado (verificado en el sample) | Tratamiento |
|---|---|---|---|
| 1. Recepción | Leer `inmuebles.csv` | 915 filas | — |
| 2. Duplicados | `id_inmueble` repetido | 5 | Conservar un registro por id (el más completo); registrar el descartado. |
| 3. Coordenadas invertidas | Latitud/longitud fuera del rango del territorio (lat ≈ 10–11, lon ≈ −75/−74) | 3 | Intercambiar y marcar `coordenada_corregida`; comprobar que cae en su zona. |
| 4. Barrios | MAYÚSCULAS o variantes | 6 filas (5 nombres) | Normalizar contra el nombre canónico presente en el resto de las filas y en `barrios` de la zona. |
| 5. Vacíos | `material_predominante` vacío (15), `estado_estructural` vacío (22) | 37 | Imputación conservadora marcada `dato_imputado` (D-020); sensibilidad en la explicación. |
| 6. Construcciones 2026 | `anio_construccion_aprox = 2026` | 41 (30 sin `fecha_ultima_visita`) | No se descartan: bandera `construccion_nueva_sin_visita`; medida «vigilar y controlar la ocupación» y visita técnica. |
| 7. Validación final | Integridad de joins con hogares y zonas; hogares suman 4.560 personas | 910 inmuebles, 1.220 hogares | Reporte JSON/CSV + embudo 915→910. |

Chequeos extra recomendados: `num_personas` del inmueble igual a la suma de sus hogares; `id_zona` existente en el GeoJSON; coordenadas dentro del polígono de su zona; `tiene_muro_contencion` vacío fuera de deslizamiento es esperado y no es error.

> Las secciones anteriores de este documento (POT, Catastro, DANE, IDEAM/FIRMS) aplican solo a la Capa 2 (datos reales, P1/P2).

Reglas de calidad para ingesta y uso analítico. Sin datos suficientes no se calcula score “positivo”; se marca `unknown` o se excluye con motivo.

## Puertas por dataset

| Dataset | Checks automáticos | Umbral mínimo P0 | Acción si falla |
|---|---|---|---|
| POT amenaza (73/77) | geometría válida, CRS declarado, tipo polígono, campos clase/amenaza presentes, fecha edición, cobertura sobre zona piloto | 100% geometrías válidas en zona piloto; 0 CRS desconocido | Reparar geometría si seguro; si no, cuarentena y excluir zona. |
| Catastro construcción (310) | geometría válida, ID estable (`globalid`/objectid+snapshot), no duplicados, área > 0, estado/atributos clave | >=95% construcciones con geometría usable en zona piloto | Excluir registros inválidos; reportar conteo excluido. |
| Catastro UC/características (305/505) | join por IDs puente, cardinalidad, campos físicos disponibles | Documentar % de join exitoso; no exigir 100% para P0 | Mantener F parcial/unknown por inmueble. |
| DANE manzana 808 | `COD_DANE_A` 22 chars, `MPIO_CDPMP` 08001 para Barranquilla, denominadores >0, supresión/valores anómalos | 100% manzanas piloto con código válido y denominador | No calcular S; mostrar contexto faltante. |
| IDEAM/FIRMS | timestamp, bbox dentro de área, duplicado por id/tiempo/coord, vigencia | 100% registros con fecha válida | Solo capa observación; no alimentar amenaza estructural. |

## Reglas de cálculo
- `unknown` cuando falta H, F o S indispensable según método.
- Cero solo cuando hay evidencia explícita de no exposición/condición nula aplicable.
- Ausencia de dato != ausencia de riesgo.
- No extrapolar manzana a hogar individual.
- Toda salida incluye: `snapshot_id`, `method_id`, `source_ids`, `quality_flags`, `excluded_reason`.

## Métricas de calidad a publicar
- Cobertura geométrica (% construcciones intersectadas por amenaza).
- Completitud de atributos F por campo.
- Completitud de S por indicador/denominador.
- Registros excluidos por causa.
- Antigüedad de fuente (días desde fecha de dato/edición).
- Conteo de conflictos de clasificación (ambigüedad/borde).

## Validación mínima antes de demo
1. 2 zonas piloto con construcciones reales y amenaza trazable.
2. 100 construcciones de muestra: inspección visual mapa vs tabla.
3. 10 casos manuales de score (incluye faltantes y borde de umbral).
4. Repetición de corrida: mismo snapshot+method => mismo resultado.
5. Exportar reporte de calidad (JSON/CSV) junto al snapshot.
