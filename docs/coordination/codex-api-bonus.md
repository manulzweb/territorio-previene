# codex-api-bonus

## 2026-12-09 · Registro inicial

T16, T17, T18 e integración de la meta de T11. Rama local `feature/api-alertas-notificaciones` creada desde `develop`. Las dos ramas apuntan inicialmente a `21a3351`; los archivos de la API y del SDD están presentes en el directorio de trabajo como archivos sin seguimiento.

| Fuente consultada | Alcance | Resultado |
|---|---|---|
| `docs/contracts/openapi.yaml` y la copia en `origin/claude/project-thread-9bz05l` | Versión del contrato | Local 0.2.0 y referencia remota disponible localmente 0.3.0. Ninguna contiene el conjunto de rutas solicitado. |
| `git ls-remote --heads origin develop feature/api-alertas-notificaciones` | Referencias de origen | La consulta finalizó sin devolver ninguna de las dos ramas. |
| `hackaton/` y `docs/sdd/` | Ubicación del DOCX oficial y del documento 28 | No se encontraron en las rutas indicadas. |
| `api/src` y `web/src` | Punto de integración de `metaReduccion` | La búsqueda del identificador no devolvió coincidencias. Petición registrada para `claude-plan`. |

El contrato exacto queda pendiente de la referencia 0.4.0. Aún no hay código nuevo, migraciones ni pruebas ejecutadas para estas tareas.

## 2026-12-09 · Implementación y migración a OpenAPI 1.0.0

La primera implementación se incorporó a la instantánea `56abfc2` de `develop` durante el trabajo compartido. El equipo confirmó la migración a OpenAPI 1.0.0. La revisión está en la copia aislada de `feature/api-alertas-notificaciones` creada desde esa instantánea.

| Fuente consultada | Alcance | Resultado |
|---|---|---|
| `137a3aa:web/scripts/sample/estaciones_lluvia.csv` y `lluvia_horaria_sep2026.csv` | Datos sintéticos del año 2026 incorporados desde Git, consulta del 2026-12-09 | 2.880 mediciones, 720 por estación, del 1 al 30 de septiembre. Las coberturas asignan una estación por zona. |
| `gen_fixtures.py` y OpenAPI 1.0.0 | Cálculo y respuesta HTTP | Se usa superación estricta. `peakAt` conserva la última superación local y `active` usa las últimas 24 horas del sample como referencia. |
| Doc. 27 y D-025, D-029 a D-031 | Permisos, consentimiento y operación | Los roles del contrato y sus nombres anteriores funcionan durante la migración de Better Auth. El manejo de los CSV y las pruebas no requiere teléfonos reales. |

- `GET /api/alerts` devuelve el agregado publicado por zona. `GET /api/indicators` obtiene la meta de `PlanService.plan().resumen.meta` y la proyecta al esquema `ReductionTarget`. El plan vigente calcula sus descensos sobre el conjunto de inmuebles inicialmente críticos y ese conteo se conserva al proyectar la meta.
- `GET` y `POST /api/notifications` y `POST /api/notifications/:notificationId/approve` implementan el borrador con vista previa, la aprobación humana y los acuses. Se auditan la aprobación, el intento y los conteos del resultado. Un intento interrumpido tras aprobar requiere conciliación antes de repetirlo.
- `GET /api/family/profile` y `POST /api/family/consent` requieren una sesión de familia. El acceso inicial vincula hogar y sesión con `X-Family-Invitation`. Se conserva el hash de UUID v7 durante un periodo de validez de siete días, con un uso y revocación. La ficha incluye nivel, recomendaciones y consentimiento por canal. La emisión, revocación y anonimización están en `FamilyService`; queda pendiente su integración con el alta pública, QR y consola administrativa.
- La migración `api/sql/003_bonus.sql` registra `family_invitation`, `family_link`, `family_consent` y `notification`. Las consultas a las tablas compartidas conservan el esquema de la instantánea de `develop` hasta que sus dueños migren la ingesta, los roles y el riesgo.

Desde `api/`, ejecutar `npm ci`, `npm run build` y `npm test`. Para e2e, configurar `DATABASE_URL` hacia un PostgreSQL desechable, aplicar `npm run auth:migrate` y ejecutar `node --test test/bonus/bonus.e2e.cjs` con `BONUS_TEST_DISPOSABLE_DB=1`. La suite siembra un resultado de riesgo para aislar la dependencia de T04.

Se usa simulación por defecto. Twilio se activa solo con `APP_MODE=production` y `NOTIFICATION_PROVIDER=twilio`. Requiere las credenciales del proveedor, `TWILIO_FROM_SMS` o `TWILIO_FROM_WHATSAPP` y `TWILIO_TEST_NUMBERS_SMS` o `TWILIO_TEST_NUMBERS_WHATSAPP` con los números de prueba autorizados y con consentimiento del canal correspondiente. La solicitud de aprobación nunca recibe destinos.

## Evidencia de ejecución del 2026-12-09

- PostgreSQL 16 aplicó 001_ediciones.sql y 003_bonus.sql y reaplicó 003_bonus.sql en una base desechable. Las cuatro tablas se conservaron sin error.
- La ejecución directa con Node verificó superaciones y pico con el CSV de septiembre, SimulationProvider, la lista de Twilio con HTTP simulado y el hash UUID v7. La prueba no hizo solicitudes a Twilio.
- Vitest agotó el tiempo al cargar la suite en Docker y no llegó a ejecutar sus casos en ese intento. La verificación HTTP completa está pendiente.

## Integración con feature/plan-english

- El controlador de indicadores importa los tipos de plan/types.js. Usa levelCountsBefore y summary.target de PlanResult. Los conteos de personas se agrupan en PostgreSQL con la misma edición y método del plan.
- Esta integración requiere feature/plan-english y las tablas risk_result y property del adaptador en inglés. La ficha familiar conserva su tipo de lectura local porque su consulta aún usa el esquema de riesgo anterior.

## 2026-12-09 · Migración a nombres en inglés (rama `feature/alerts-english-naming`)
- `alerts`, `notifications` y `family` ya leen y escriben las tablas en inglés (`ingestion`, `property`, `household`, `zone_feature`, `audit_log`) con valores en inglés (`published`, `flood`, `zone`...). `sql/007_drop_legacy_views.sql` elimina las vistas temporales de `005`.
- Roles en `@Roles` solo en inglés (`004` ya migró los valores guardados).
- `BonusHttpErrorsFilter` conserva el `code` del contrato que traiga el error y ya no traduce los códigos en español del plan.
- Pruebas `test/bonus/*` en inglés; variable `BONUS_TEST_DISPOSABLE_DB=1`. La columna `canal_contacto_preferido` de `household.data` es dato de entrada del reto y no se renombra (NAMING.md §8).
- Verificado: `vitest` 118 OK, e2e 5/5 contra Postgres 15 nuevo y migración 007 sobre una base que ya tenía 005.
