# Árbol histórico de KillaConnect

Raíz observada en GitHub para `Manuuell/KillaConnect`, rama `main`, commit `391b6cb86b8d6f64a7d5481980c0f64dff2f8804`. La lista de primer nivel se obtuvo del árbol de Git cuando el repositorio era público. Las rutas internas son una selección de lo observado en GitHub y de las referencias del README histórico.

```text
KillaConnect/
├── .gitattributes
├── .github/
├── .gitignore
├── README.md
├── app/
├── backend/
├── bot/
├── compartido/
├── data/
├── docs/
├── documentacion/
├── ia/
├── investigaciones/
├── ipad/
├── launcher/
├── mapa/
├── marca/
├── motor/
├── p2p/
├── recompensas/
├── scripts/
└── web/
```

## Rutas internas observadas

| Ruta | Contenido |
| --- | --- |
| `.github/workflows/` | Flujos de CI, incluida la prueba del lector P2P. |
| `app/p2p/package.json` | Dependencias y pruebas del módulo P2P de la app Flutter. |
| `backend/supabase/migrations/` | Migraciones de PostgreSQL/PostGIS, permisos y funciones. |
| `backend/supabase/tests/` | Pruebas SQL. El módulo también incluía `seed_demo.sql` y `tipos.ts`. |
| `bot/src/avisos/` | Cola, despacho y seguimiento de avisos. |
| `bot/scripts/`, `bot/pruebas/` | Simulación, plantillas y pruebas de conversación. |
| `data/reto/muestra/`, `data/salida/reto/` | Muestra de entrada y artefactos del motor, respectivamente. |
| `docs/capturas/readme/`, `docs/reto/` | Capturas del prototipo y documentación sobre la API, el modelo y la integración. |
| `marca/pitch/` | Material de presentación. |
| `motor/reto/`, `motor/reto/pruebas/` | Cálculo, priorización, simulación y pruebas del motor Python. |
| `scripts/reto/` | Arranque del reto en macOS, Linux y Windows. |
| `web/package.json`, `web/.env.example` | Dependencias y configuración de la web Next.js. |
| `web/src/componentes/mapa/territorio/` | Componentes del mapa de territorio. |
| `web/public/reto/openapi.json` | Contrato público original de la API. |

El snapshot de la web incluido en `frontend/` tiene su propia organización, con HTML, archivos compilados y recursos estáticos. El árbol anterior documenta el repositorio histórico y no permite recuperar los archivos fuente que faltan.

## Archivos y subcarpetas identificados

Estas listas conservan nombres observados en la consulta a GitHub o enlazados desde el README de ese commit. Son parciales. Por ejemplo, no tenemos el listado completo de componentes de Next.js ni el contenido fuente de cada migración.

### Web, motor y datos

```text
web/
├── .env.example
├── package.json
├── README.md
├── public/reto/openapi.json
└── src/componentes/mapa/territorio/
motor/
└── reto/
    ├── limpieza.py
    ├── modelo.py
    ├── parametros.json
    ├── validacion.py
    └── pruebas/
data/
├── reto/muestra/
└── salida/reto/
    ├── calidad.json
    ├── eventos.json
    ├── indicadores.json
    ├── inmuebles.geojson
    ├── lluvia.json
    ├── modelo.json
    ├── nuevas.json
    ├── plan.json
    ├── resultados.csv
    ├── validacion_eventos.json
    └── zonas.geojson
```

El frontend web reunía la portada, las vistas ciudadanas y de funcionario, las fichas, la simulación y la API del reto. El motor leía la muestra y escribía salidas JSON, CSV y GeoJSON. Los JSON descargados del sitio para este paquete son respuestas públicas de la API. Los nombres del árbol corresponden a archivos del repositorio.

### Bot Tibu

```text
bot/
├── package.json
├── README.md
├── scripts/
│   ├── avisos-hogar.ts
│   ├── plantillas.ts
│   ├── simular.ts
│   └── voz-telefono.ts
├── pruebas/
│   ├── arnes.test.ts
│   ├── avisos-sim.ts
│   ├── biblioteca.ts
│   ├── carga-seguimiento.ts
│   ├── carga.ts
│   ├── carro-sim.ts
│   ├── correr.ts
│   ├── entorno.ts
│   ├── evento.ts
│   ├── expectativas.ts
│   ├── fuzz.ts
│   ├── guion.ts
│   ├── lint-textos.ts
│   ├── llamada-sim.ts
│   ├── reglas.ts
│   ├── seguridad.test.ts
│   ├── seguimiento-sim.ts
│   ├── sesion.ts
│   ├── texto.ts
│   └── voz-saliente-sim.ts
└── src/
    ├── servidor.ts
    ├── canales/api.test.ts
    └── avisos/
        ├── cartero.ts
        ├── catalogo.ts
        ├── cola.ts
        ├── despachador.ts
        ├── difusion-jornada.ts
        ├── disparador.ts
        ├── hogares.ts
        ├── index.ts
        ├── meta.ts
        ├── plantillas.ts
        ├── recordatorio-jornada.ts
        ├── respuestas-plantilla.ts
        ├── seguimiento.ts
        ├── suscriptores-supabase.ts
        ├── suscriptores.ts
        └── tiempo.ts
```

También se observaron pruebas `*.test.ts` para varios módulos de avisos y `respaldo-plantillas.test.ts`. El manifiesto de `bot/` tenía comandos para ejecutar el servidor, simular conversaciones y probar voz saliente.

### Supabase

```text
backend/supabase/
├── README.md
├── seed_demo.sql
├── tipos.ts
├── tests/
│   ├── apoyo_storage_local.sql
│   └── pruebas.sql
└── migrations/
    ├── 20261209000100_extensiones_y_tipos.sql
    ├── 20261209000200_tablas.sql
    ├── 20261209000300_permisos_y_disparadores.sql
    ├── 20261209000400_reportes.sql
    ├── 20261209000500_consultas_mapa_y_plan.sql
    ├── 20261209000600_bot_comunidad_y_panel.sql
    ├── 20261209000700_rls_y_permisos.sql
    ├── 20261209000800_almacenamiento_tiempo_real_y_tareas.sql
    ├── 20261209000900_web_y_panel.sql
    ├── 20261209001000_bot_ajustes.sql
    ├── 20261209001100_permisos_servicio.sql
    ├── 20261209001200_indices_llaves_foraneas.sql
    ├── 20261209001300_bot_plan_y_urgentes.sql
    ├── 20261209001400_area_calle_por_calle.sql
    ├── 20261209001500_hoja_del_evento.sql
    ├── 20261209001600_plan_en_presupuesto_y_trivia.sql
    ├── 20261209001700_mapa_de_casas_rapido.sql
    ├── 20261209001800_resumen_niveles_y_punto_rapido.sql
    ├── 20261209001900_jornadas_bot.sql
    ├── 20261209002000_comunidad_y_simulador.sql
    ├── 20261209002100_vincular_carro.sql
    ├── 20261209002200_recompensas.sql
    ├── 20261209002300_varado_avisa_contacto.sql
    ├── 20261209002400_comprobacion_modelo.sql
    ├── 20261209002500_ranking_comunidad.sql
    ├── 20261209002600_simulador_bajo_3s.sql
    ├── 20261209002700_riesgo_por_barrio_precalculado.sql
    ├── 20261209002800_lluvia_open_meteo_cada_hora.sql
    ├── 20261209002900_roles_panel.sql
    ├── 20261209003000_visitas_campo.sql
    ├── 20261209003100_cerrar_casas_a_anon.sql
    ├── 20261209003200_funciones_casas_agregadas.sql
    ├── 20261209003300_privacidad_conteos_y_medidas.sql
    ├── 20261210003400_jornadas_web.sql
    ├── 20261210003600_difusion_correo.sql
    └── 20261210003700_cartelera_inscritos_menos_de_5.sql
```

Los nombres muestran el orden de incorporación de las tablas, permisos, datos agregados, visitas, jornadas y difusión. El listado observado salta de 034 a 036.

### Documentación, app, IA y arranque

- `docs/reto/` tenía `api.md`, `modelo.md`, `integracion.md`, `predictivo.md`, `bonus-datos.md`, `simulacion.md`, `seguridad.md`, `avisos.md`, `preguntas-jurado.md` y `ENTREGA.md`.
- `docs/capturas/readme/` incluía `portada.jpg`, `portada-reportan.jpg`, `portada-riesgo.jpg`, `funcionario-mapa.jpg` y `funcionario-3d.jpg`.
- `app/` tenía su README de Flutter. Su submódulo `p2p/` incluía `package.json`, `prueba/lector.test.js` y el script Android `scripts/preparar-android.mjs`, estos dos últimos referenciados en el manifiesto.
- `ia/README.md` y `docs/ia-local.md` describían el demo local con QVAC. No tenemos el inventario interno de `ia/`.
- `scripts/reto/` tenía `correr-reto.sh` y `correr-reto.ps1`. `marca/pitch/` se enlazaba como ubicación del guion y las láminas.
- Para `ipad/`, `launcher/`, `mapa/`, `p2p/`, `compartido/`, `documentacion/`, `investigaciones/` y `recompensas/` está confirmada su presencia en la raíz. No conservamos un listado completo de cada una.
