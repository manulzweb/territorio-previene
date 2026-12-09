# DATA-QUALITY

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
