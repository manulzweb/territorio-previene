# 24 · Reto oficial "Territorio Previene" y sample de datos

**Fuente primaria:** documento oficial *Hackatón Territorios Inteligentes — Reto Prevención del Riesgo en el Territorio* (v3) y `sample_datos_reto_prevencion.zip`. Consultados y verificados el 2026-12-09. **Este documento prevalece sobre cualquier otro del SDD cuando haya contradicción.**

## 1. Qué cambia respecto al SDD anterior
El SDD previo asumía datos reales de Barranquilla (POT, Catastro, DANE) y una metodología de riesgo pendiente. El reto oficial establece que:
- El núcleo evaluado se construye sobre el **sample entregado** (o datos abiertos publicados, citados). Los datos reales son un extra, no un requisito.
- Los datos personales y teléfonos reales están **fuera de alcance**.
- El modelo puede ser fórmula ponderada o ML, **siempre explicable**; el documento da una base: `Riesgo = Amenaza × (w1·Vulnerabilidad física + w2·Vulnerabilidad social) × Exposición`.
- La unidad es el inmueble (`id_inmueble`), no la construcción catastral.

## 2. Alcance obligatorio (oficial)
1. Cargar y limpiar el sample (duplicados, coordenadas invertidas, vacíos, barrios inconsistentes).
2. Mapa interactivo: polígonos de amenaza, cauces e inmuebles coloreados por nivel.
3. Puntaje 0–100 y nivel por inmueble, combinando amenaza, vulnerabilidad física y social.
4. Lista priorizada con filtros por localidad, barrio, zona y tipo de amenaza.
5. Explicación por inmueble (qué variables subieron el puntaje).
6. Plan por zona: medida (mitigar, reubicar, vigilar y controlar ocupación, comunicar), inmuebles y personas cubiertos, orden, regla que lo justifica.
7. Indicadores y metas: inmuebles y personas por nivel; menores de 5, adultos mayores y personas con discapacidad en riesgo crítico; cuántos inmuebles críticos bajan de nivel con el plan.

**Bonus** (se exige al menos uno funcionando en la demo; máx. +5): notificaciones (reales con números de prueba o simuladas), ficha para la familia, alerta por lluvia, costeo y mitigar vs. reubicar, detección de construcciones nuevas, interfaz estética. **Fuera de alcance:** imágenes satelitales/drones, integración real con sistemas institucionales, datos personales o teléfonos reales.

## 3. Entregables y criterios
Entregables: (1) prototipo funcional; (2) modelo de riesgo + archivo de resultados `id_inmueble, puntaje, nivel, posición`; (3) plan de prevención por zona con meta de reducción (inmuebles y personas); (4) documento de integración, máx. 3 páginas (catastro, SISBÉN, POT, emergencias, formatos, actualización de datos, notificaciones, protección de datos); (5) pitch de 5 min con demo en vivo + 5 min de preguntas.

| Criterio | Peso |
|---|---:|
| Impacto en prevención y poblaciones vulnerables | 25 % |
| Uso de datos y calidad técnica (limpieza, explicabilidad, código) | 25 % |
| Calidad del plan de prevención | 15 % |
| Viabilidad para una entidad pública | 15 % |
| Interoperabilidad y escalabilidad | 10 % |
| Privacidad (Ley 1581/2012) | 10 % |
| Bonus | hasta +5 |

Desempate: mayor puntaje en Impacto, luego Calidad técnica.

## 4. Sample: cifras verificadas (2026-12-09)
Verificadas leyendo los archivos del zip, no solo el documento.

| Dato | Documento oficial | Verificado en archivos |
|---|---|---|
| Filas `inmuebles.csv` | 915 (910 + 5 dup.) | 915 filas, 910 `id_inmueble` únicos, 5 ids repetidos ✔ |
| Hogares | 1.220 | 1.220 ✔ |
| Personas | 4.560 | 4.560 (suma de `inmuebles` y de `hogares`) ✔ |
| Zonas | 14 (7 inundación, 5 deslizamiento, 2 incendio) | 14 `id_zona`: 7/5/2 ✔ |
| GeoJSON | 35 elementos | 28 polígonos + 7 líneas (cauces) = 35 ✔ |
| Eventos históricos | 140 | 140 ✔ |
| Coordenadas invertidas | 3 | 3 ✔ |
| Barrios en mayúsculas | 6 | 6 filas (5 nombres distintos) ✔ |
| Vacíos | 37 | 22 `estado_estructural` + 15 `material_predominante` = 37 ✔ |
| Construcciones 2026 | 41, mayoría sin visita | 41 ✔; **30 sin `fecha_ultima_visita`** (11 con visita) |
| Inmuebles por amenaza | — | 480 inundación, 340 deslizamiento, 90 incendio forestal |
| Nivel de amenaza del sitio | — | 364 alta, 399 media, 152 baja (sobre las 915 filas) |
| `acepta_notificaciones` | — | 992 True / 228 False (de 1.220 hogares) |
| Costos de referencia | 8 | 8 filas, ficticios ✔ |

Relaciones: `inmuebles.id_inmueble → hogares.id_inmueble`; `inmuebles.id_zona → zonas_amenaza.id_zona`, `eventos_historicos.id_zona`. `nivel_amenaza` describe el sitio, **no es el riesgo**. Teléfonos del sample vienen enmascarados (`314***6696`): no sirven para envío real, así que las notificaciones a hogares del sample son **siempre simuladas**; Twilio real solo con números de prueba del equipo.

## 5. Estrategia de datos
Una sola capa: el **sample oficial**. La Capa 2 con datos reales de Barranquilla (POT, Catastro, DANE, IGAC, IDEAM/FIRMS) **se eliminó** (D-027). Las integraciones institucionales reales solo se describen en el documento de integración (entregable 4), como lo pide el reto. Cualquier dato externo que se agregue en el futuro debe citarse y verificar su licencia.

## 6. Secciones del SDD sustituidas
Prevalece este documento sobre: `07`, `18` y `19` (históricos), `09` (DEMO-1 → OFICIAL-1), `10`, `11`, `17`, `22`, `23` y el backlog. Los documentos `02`, `DATA-SOURCES.md` y `docs/research/` son históricos. Se añadieron `25-documento-integracion.md` y `26-viabilidad.md`.
