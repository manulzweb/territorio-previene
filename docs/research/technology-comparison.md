# Comparación tecnológica para dos días

Evaluación de diseño al 9 de diciembre de 2026. La unidad de trabajo es una zona piloto con geometrías reales, cálculo repetible y dos canales de prueba. Las notas son juicio técnico condicionado a un equipo con experiencia en TypeScript y Python. No se han instalado productos ni medido latencias. Cada referencia permite contrastar la capacidad. Las licencias identifican familias del núcleo, sujetas a revisión de versión, complementos, contenido, condiciones de servicios y tarifas antes de distribuir. «Local» implica costo del equipo y mantenimiento.

Escala ordinal por alternativa, 3 favorable, 2 intermedio y 1 desfavorable para este caso. F = cobertura funcional, P = personalización, R = rendimiento previsto en la carga objetivo, I = integración con el resto, M = madurez para el uso, D = documentación aplicable, A = facilidad de aprendizaje, V = velocidad de implementación, T = bajo riesgo técnico. Licencia y costo se evalúan por separado. No se suman notas de categorías distintas. Seleccionar por la dependencia que resuelve y por los ensayos de aceptación. [Decisiones](../adr/README.md)

## 1. Framework frontend

Propuesta P0 de SPA con React, TypeScript y Vite. Vite empaqueta la aplicación. Los datos geográficos viven fuera del árbol de componentes.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [React + Vite](https://react.dev) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 3 | MIT | local | Un panel comparte selección con una instancia persistente del mapa. |
| [Vue + Vite](https://vuejs.org) | 3 | 3 | 3 | 2 | 3 | 3 | 3 | 3 | 2 | MIT | local | Composición reactiva adecuada si el equipo ya domina Vue. |
| [Svelte](https://svelte.dev) | 3 | 3 | 3 | 2 | 2 | 2 | 2 | 3 | 2 | MIT | local | Compilación ligera, requiere adaptar componentes previstos para React. |
| [Angular](https://angular.dev) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | MIT | local | Inyección y formularios completos, mayor preparación inicial. |
| [Preact](https://preactjs.com) | 2 | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 2 | MIT | local | Reduce el peso de UI, probar compatibilidad de los componentes React. |

## 2. Motor cartográfico

MapLibre GL JS cubre estilo, cámara, selección y capas vectoriales. Un motor independiente de teselas permite empacar el recorte autorizado.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | BSD | local | Expresiones de estilo y feature-state integran el cambio de riesgo. |
| [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | comercial moderno | uso | Estilos y cámara completos, revisar token y condiciones offline. |
| [ArcGIS Maps SDK](https://developers.arcgis.com/javascript/latest/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | Esri | uso | Acceso directo a MapServer, revisar autenticación y condiciones por servicio. |
| [CesiumJS](https://cesium.com/platform/cesiumjs/) | 2 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | Apache | local/ion | Globo y 3D Tiles adecuados para terreno, complejidad excesiva en una zona. |
| [OpenLayers](https://openlayers.org/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 2 | BSD | local | Buen soporte de proyecciones y servicios OGC, más trabajo en estilo y cámara. |

## 3. Visualización GPU

Usar capas nativas. Probar deck.gl como extensión si el volumen o la agregación exceden el presupuesto del mapa.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [MapLibre layers](https://maplibre.org/maplibre-style-spec/layers/) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | BSD | local | Heatmap, relleno y extrusión comparten cámara y picking. |
| [deck.gl](https://deck.gl/docs) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | MIT | local | Hexágonos y agregación masiva, agrega sincronización y gestión de GPU. |
| [OpenLayers WebGL](https://openlayers.org/examples/webgl-points-layer.html) | 2 | 2 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | BSD | local | Estilo GPU de puntos, duplicaría el motor base. |
| [CesiumJS primitives](https://cesium.com/learn/cesiumjs/ref-doc/Primitive.html) | 2 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | Apache | local | Lotes 3D y picking, requiere adaptar la escena. |
| [Three.js](https://threejs.org/docs/) | 2 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | MIT | local | Shaders a medida, exige gestionar proyección y selección. |

## 4. Animación UI

CSS y cámara del motor en P0. Adoptar Motion solo con una transición que no cubran las primitivas. Respetar prefers-reduced-motion.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [CSS transitions](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_transitions) | 2 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | Web estándar | local | Opacidad y transformación del panel sin dependencia. |
| [Web Animations API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | Web estándar | local | Control temporal desde JS, mayor manejo del ciclo de vida. |
| [Motion](https://motion.dev/docs/react) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | MIT núcleo | local | Transiciones de montaje en React. |
| [GSAP](https://gsap.com/docs/v3/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | licencia GSAP | revisar uso | Secuencias complejas con cronología, innecesarias para selección simple. |
| [React Spring](https://www.react-spring.dev/) | 2 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 2 | MIT | local | Resortes físicos, mayor esfuerzo para ritmos deterministas. |

## 5. Componentes de interfaz

Usar HTML semántico con CSS/Tailwind. Si el equipo ya dispone del entorno, copiar únicamente el diálogo y panel shadcn/ui que superen la prueba de teclado.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [shadcn/ui](https://ui.shadcn.com/docs) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | MIT | local | Código editable con responsabilidad local por accesibilidad. |
| [Radix Primitives](https://www.radix-ui.com/primitives/docs/overview/introduction) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | MIT | local | Foco y roles, necesita estilo propio. |
| [MUI Core](https://mui.com/material-ui/) | 3 | 2 | 3 | 3 | 3 | 3 | 3 | 3 | 2 | MIT núcleo | local | Componentes completos, adaptar tema al mapa. |
| [Headless UI](https://headlessui.com/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | MIT | local | Diálogos accesibles sin estilo y conjunto más acotado. |
| [Mantine](https://mantine.dev/) | 3 | 2 | 3 | 2 | 3 | 3 | 3 | 3 | 2 | MIT | local | Paneles y formularios integrados, aplicar tokens comunes. |

## 6. Gráficos de panel

P0 usa tabla accesible de transición y cifras directas. ECharts queda para distribuciones o series que justifiquen su carga.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [Apache ECharts](https://echarts.apache.org/handbook/en/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | Apache | local | Canvas/SVG y múltiples series. |
| [Chart.js](https://www.chartjs.org/docs/latest/) | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 3 | 2 | MIT | local | Barras rápidas, necesita alternativa textual. |
| [Vega-Lite](https://vega.github.io/vega-lite/) | 3 | 3 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | BSD | local | Especificaciones declarativas reproducibles, integrar selección externa. |
| [Recharts](https://recharts.org/) | 2 | 3 | 2 | 3 | 3 | 3 | 3 | 3 | 2 | MIT | local | Componentes React SVG adecuados para pocos valores. |
| [Plotly.js](https://plotly.com/javascript/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | MIT | local | Interacción científica rica, vigilar tamaño del paquete. |

## 7. Análisis geoespacial

PostGIS es autoridad de intersección y agregación. GeoPandas sirve al perfilado. Turf queda para previsualización si se necesita.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [PostGIS](https://postgis.net/docs/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | GPL | local | Índices espaciales, operaciones por conjunto y transacciones. |
| [GeoPandas](https://geopandas.org/en/stable/docs.html) | 3 | 3 | 2 | 3 | 3 | 3 | 3 | 3 | 2 | BSD | local | Uniones legibles por lote, memoria limitada por máquina. |
| [Shapely](https://shapely.readthedocs.io/) | 3 | 3 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | BSD | local | Predicados GEOS, adjuntar CRS y atributos por separado. |
| [Turf.js](https://turfjs.org/) | 2 | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 2 | MIT | local | Feedback inmediato, duplicar el cálculo oficial produciría divergencias. |
| [DuckDB Spatial](https://duckdb.org/docs/stable/core_extensions/spatial/overview) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | MIT | local | SQL analítico portable para snapshots, concurrencia operativa aparte. |

## 8. Procesamiento GIS

GDAL/OGR para reproyección y formatos. QGIS permite inspección humana independiente. Elegir una transformación explícita y conservar el original.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [GDAL/OGR](https://gdal.org/en/stable/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | MIT/X | local | Drivers raster/vector, transformación y recorte verificables. |
| [QGIS Processing](https://docs.qgis.org/) | 3 | 3 | 3 | 2 | 3 | 3 | 3 | 3 | 2 | GPL | local | Inspección de solapes visual, exportar historial para repetir. |
| [GRASS GIS](https://grass.osgeo.org/learn/) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | GPL | local | Herramientas topológicas y raster, mayor preparación. |
| [Rasterio](https://rasterio.readthedocs.io/) | 2 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | BSD | local | Ventanas y máscaras raster, complementar con vector. |
| [FME Form](https://fme.safe.com/platform/fme-form/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | comercial | licencia | Flujos visuales, acceso a licencia y runtime inciertos. |

## 9. Backend

FastAPI mantiene esquemas y motores en Python. Validar errores de negocio y autorización explícitamente.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [FastAPI](https://fastapi.tiangolo.com/) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | MIT | local | Modelos de entrada y OpenAPI, mismo proceso que el cálculo. |
| [NestJS](https://docs.nestjs.com/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 2 | MIT | local | Buen dominio TS, frontera adicional con GIS Python. |
| [Django + DRF](https://www.django-rest-framework.org/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | BSD | local | Autenticación y ORM robustos, mayor configuración. |
| [Flask](https://flask.palletsprojects.com/) | 3 | 3 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | BSD | local | Pocas convenciones, añadir validación y contratos. |
| [Express](https://expressjs.com/) | 3 | 3 | 2 | 2 | 3 | 3 | 2 | 3 | 2 | MIT | local | Router ligero, validación y cálculo GIS adicionales. |

## 10. Base de datos

PostgreSQL/PostGIS permite unir exposición y versiones con la transacción de aprobación. Un archivo puede alimentar el demo de lectura.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [PostgreSQL + PostGIS](https://postgis.net/documentation/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | PostgreSQL/GPL | local | GiST, SQL espacial, bloqueos y transacciones. |
| [SQLite + SpatiaLite](https://www.gaia-gis.it/fossil/libspatialite/) | 3 | 3 | 2 | 2 | 2 | 3 | 2 | 2 | 2 | libre multilicencia | local | Fichero portátil, ensayar escritura concurrente. |
| [DuckDB + Spatial](https://duckdb.org/docs/stable/core_extensions/spatial/overview) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | MIT | local | Fuerte en lotes de lectura, separar cola durable. |
| [MySQL Spatial](https://dev.mysql.com/doc/refman/8.4/en/spatial-types.html) | 2 | 3 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | GPL/comercial | local | Geometrías y SQL, adaptar funciones y transformaciones. |
| [MongoDB](https://www.mongodb.com/docs/manual/geospatial-queries/) | 2 | 2 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | SSPL/servicio | local/uso | Consultas por proximidad, superposición poligonal requiere trabajo adicional. |

## 11. ETL

Un lote Python invocado por operador conserva el manifiesto. Programar refresco solo tras validar la política de cada fuente.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [Python + GDAL](https://gdal.org/en/stable/api/python/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | PSF/MIT-X | local | Extracción pequeña con checksum y control de errores explícitos. |
| [Prefect](https://docs.prefect.io/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | Apache núcleo | local/uso | Reintentos y estados, servicio adicional. |
| [Dagster](https://docs.dagster.io/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | Apache núcleo | local/uso | Linaje de activos valioso con múltiples equipos. |
| [Apache Airflow](https://airflow.apache.org/docs/) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | Apache | local | Planificador y ejecutores, mucha operación para un corte. |
| [Apache NiFi](https://nifi.apache.org/) | 3 | 2 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | Apache | local | Flujos visuales y contrapresión, desplegar otro runtime. |

## 12. Optimización matemática

Base determinista con restricciones verificadas. Comparar contra enumeración en casos pequeños. Solo promover solver si la escala, efectos y costos sustentan el objetivo.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [Selección ordenada factible](https://developers.google.com/optimization) | 2 | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 3 | diseño propio | local | Explica orden y exclusiones, puede perder el óptimo global. |
| [OR-Tools CP-SAT](https://developers.google.com/optimization/cp/cp_solver) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | Apache | local | Decisiones discretas, exige escalas enteras y distinguir factible de óptimo. |
| [SciPy milp](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.milp.html) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | BSD | local | Modelo lineal mixto, matrices menos legibles para dependencias. |
| [PuLP](https://coin-or.github.io/pulp/) | 3 | 3 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | MIT núcleo | local/solver | Modelo simbólico legible, verificar binario y licencia del solver. |
| [Pyomo](https://www.pyomo.org/) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | BSD | local/solver | Modelos extensibles, integración separada del solver. |
| [Enumeración exacta](https://docs.python.org/3/library/itertools.html) | 3 | 3 | 1 | 3 | 3 | 3 | 3 | 3 | 2 | PSF | local | Referencia de calidad para instancias pequeñas, crecimiento exponencial. |

## 13. Machine learning

Fuera del MVP. Investigar únicamente con etiquetas de eventos, denominador, ventana temporal y evaluación por zona/tiempo.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [scikit-learn](https://scikit-learn.org/stable/) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 2 | BSD | local | Línea base calibrada y validación por grupos. |
| [XGBoost](https://xgboost.readthedocs.io/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | Apache | local | Tablas heterogéneas, verificar calibración y fuga. |
| [LightGBM](https://lightgbm.readthedocs.io/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 2 | MIT | local | Árboles eficientes, sensible a muestras pequeñas. |
| [PyTorch](https://pytorch.org/docs/) | 3 | 3 | 3 | 3 | 3 | 3 | 1 | 1 | 1 | BSD | local/GPU | Redes para raster multitemporal, requiere muestras y cómputo. |
| [TensorFlow](https://www.tensorflow.org/guide) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | Apache | local/GPU | Entrenamiento multimodal, complejidad sin etiquetas. |

## 14. IA generativa

Empezar con explicación mediante plantillas. Para IA opcional comparar control de ámbito, referencias y operación con datos anonimizados.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [OpenAI API](https://platform.openai.com/docs/overview) | 3 | 3 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | servicio | consumo | Salida estructurada con validación independiente y contrato de tratamiento. |
| [Anthropic API](https://docs.anthropic.com/) | 3 | 3 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | servicio | consumo | Redacción y herramientas, evaluar citas y retención. |
| [Gemini API](https://ai.google.dev/gemini-api/docs) | 3 | 3 | 2 | 2 | 3 | 3 | 2 | 2 | 2 | servicio | consumo | Respuesta estructurada, revisar términos del entorno elegido. |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/) | 3 | 3 | 2 | 2 | 3 | 3 | 1 | 1 | 1 | servicio/modelo | consumo | IAM y elección de modelo, habilitación por región. |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | 3 | 3 | 1 | 2 | 2 | 2 | 1 | 1 | 1 | MIT/modelo aparte | hardware | Inferencia local, verificar licencia de pesos, latencia y memoria. |

## 15. SMS y WhatsApp

Twilio propone una sola integración para los dos canales. La capacidad documental debe probarse por país, remitente, cuenta y canal. Reservar adaptador de prueba.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [Twilio Messaging](https://www.twilio.com/docs/messaging) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 1 | servicio | por uso | Sandbox WhatsApp con afiliación previa y SMS de prueba a número autorizado. |
| [Infobip](https://www.infobip.com/docs) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | servicio | por uso | Ambos canales y reportes, validar plazo de alta. |
| [Vonage Messages](https://developer.vonage.com/en/messages/overview) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | servicio | por uso | API multicanal y callbacks, verificar sender colombiano. |
| [Sinch Conversation + SMS](https://developers.sinch.com/docs/conversation/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 1 | servicio | por uso | Canales y eventos, comprobar proyecto y habilitaciones. |
| [Bird](https://docs.bird.com/) | 3 | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 1 | servicio | por uso | Canales sobre workspace, confirmar país, tarifas y tiempos. |

## 16. Publicación de vector tiles

El recorte GeoJSON inicial evita añadir un servidor. Si supera el presupuesto de carga, priorizar teselas estáticas versionadas. Publicación dinámica solo con demanda demostrada.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [PMTiles + HTTP Range](https://docs.protomaps.com/pmtiles/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | formato abierto/revisar lector | almacenamiento | Archivo versionado, exige Range y CORS correctos. |
| [Martin](https://maplibre.org/martin/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | MIT/Apache | local | Publica desde PostGIS y archivos, exponer solo vistas saneadas. |
| [Tegola](https://tegola.io/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 2 | 2 | MIT | local | Proveedor PostGIS y caché, configurar capas. |
| [pg_tileserv](https://access.crunchydata.com/documentation/pg_tileserv/latest/) | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | Apache | local | Servicio pequeño sobre PG, restringir privilegios de descubrimiento. |
| [GeoServer + extensión vector tiles](https://docs.geoserver.org/stable/en/user/extensions/vectortiles/) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | GPL | local | Interoperabilidad GIS, JVM y caché adicionales. |

## 17. Hosting y despliegue

P0 reproducible en portátil con datos precargados. Un despliegue gestionado es secundario y exige validar callbacks HTTPS antes de la demo.

| Alternativa y referencia | F | P | R | I | M | D | A | V | T | Licencia o régimen | Costo dominante | Motivo operativo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [Docker Compose local](https://docs.docker.com/compose/) | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | Apache Compose/Desktop aparte | equipo | Autonomía para mapa y cálculo, callback externo requiere URL autorizada. |
| [Render](https://render.com/docs) | 3 | 2 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | servicio | plan/uso | Web y base administradas, confirmar suspensión y extensión GIS. |
| [Railway](https://docs.railway.com/) | 3 | 2 | 3 | 2 | 3 | 3 | 2 | 3 | 2 | servicio | plan/uso | Contenedores y base, comprobar persistencia y presupuesto. |
| [Cloud Run + Cloud SQL](https://cloud.google.com/run/docs) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | servicio | por uso | Revisiones y escalado, preparar IAM, conexión y worker durable. |
| [Azure Container Apps + PostgreSQL](https://learn.microsoft.com/en-us/azure/container-apps/overview) | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 | 1 | servicio | por uso | Revisiones y secretos, provisionamiento y extensión por validar. |

### Dependencias transversales del stack candidato

Conservar TypeScript para discriminar estados de riesgo, simulación y mensajería. Usar Vite para compilar estáticos, Tailwind CSS si ya se domina y CSS para movimiento reducido. Reservar ECharts, deck.gl y Motion para necesidades demostradas. Excluir BullMQ/Redis del primer corte porque una aprobación y sus entregas pueden persistirse en una sola transacción de PostgreSQL. Revisar BullMQ si se adopta NestJS y aumenta la demanda de aislamiento y colas. Docker Compose empaqueta el ensayo. No se requiere Docker Desktop para ejecutar Compose en Linux. [Vite](https://vite.dev/guide/) · [Tailwind](https://tailwindcss.com/docs) · [BullMQ](https://docs.bullmq.io/)

