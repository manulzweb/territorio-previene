# 26 · Viabilidad para una entidad pública (15 % del puntaje)

| Aspecto | Planteamiento |
|---|---|
| **Costo de tecnología** | Todo software libre: React, NestJS, PostgreSQL, Python, Docker, Better Auth. Un servidor pequeño basta para cientos de miles de inmuebles; en el piloto corre en una instancia (por ejemplo Oracle Cloud, que tiene nivel gratuito). Único costo variable: mensajería (SMS/WhatsApp) por envío, opcional. |
| **Equipo para operarlo** | 1–2 personas técnicas (despliegue y datos) y funcionarios de prevención como usuarios. Sin dependencia de científicos de datos: el modelo es una fórmula con pesos en un archivo versionado. |
| **Mantenimiento** | Contenedores versionados; pruebas automatizadas del pipeline y del riesgo; respaldo de la base; actualización de pesos sin tocar código (perfil `method_id`). |
| **Actualización de datos** | Carga por el admin con reporte de calidad automático (ver `25-documento-integracion.md`). |
| **Facilidad de uso** | Un flujo: mapa → inmueble → plan por zona → simulación. Explicaciones en lenguaje claro; sin capacitación extensa; ficha familiar imprimible. |
| **Riesgos y límites** | Datos del reto sintéticos; pesos y eficacia de medidas son supuestos que debe validar un experto local; no reemplaza estudios técnicos de amenaza ni obras de ingeniería. |
| **Evolución** | Más amenazas, más territorios, integración con catastro, SISBÉN y POT (documento de integración); P2: optimización con presupuesto. |
