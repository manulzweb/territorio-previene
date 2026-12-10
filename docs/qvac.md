# IA local con QVAC (reto Tether · Caribe Hack 2026)

PrevIA usa un modelo de lenguaje **local** (QVAC by Tether) para tres tareas, todas de **apoyo a una persona**, nunca para calcular el riesgo:

| Función | Endpoint (solo `admin` y `planner`) | Qué hace |
|---|---|---|
| Explicar la prioridad de una zona | `POST /api/ai/zones/:zoneId/brief` `{kind:"explain"}` | Texto en lenguaje claro para un funcionario no técnico. |
| Borrador de aviso a familias | `POST /api/ai/zones/:zoneId/brief` `{kind:"notice"}` | Borrador para revisión humana; no se envía solo. |
| Pregúntale al plan | `POST /api/ai/ask` `{question}` | El modelo usa *tool calling* sobre el plan: `get_priority_zones`, `get_zone_plan`, `get_plan_totals` (solo lectura). |
| Estado | `GET /api/ai/status` | `configured`, `model`. |

## Ruta de datos e inferencia

```
Navegador ──/api/ai/*──▶ nginx (timeout 120 s) ──▶ API NestJS
   (sesión Better Auth, rol admin|planner)            │
                                                      ├─ PlanService (cifras agregadas del plan, en memoria)
                                                      └─ HttpQvacClient ──HTTP /v1/chat/completions──▶ servidor QVAC
                                                              (Bearer QVAC_API_KEY)                    (Qwen, hardware local)
```

- **Cero nube de inferencia.** `qvacConfigFromEnv` rechaza al arrancar hosts como openai.com, anthropic.com u openrouter.ai, y no existe ruta de respaldo: sin `QVAC_BASE_URL`/`QVAC_API_KEY` el asistente responde `503 AI_NOT_CONFIGURED` y la UI lo oculta. El modelo no participa en el puntaje de riesgo (determinista, OFICIAL-1).
- **Privacidad.** Al modelo solo llegan cifras agregadas por zona (inmuebles, personas, críticos, medida, costo). Nunca identificadores de inmueble, hogares, teléfonos ni datos personales (verificado en `api/test/ai/ai.test.ts`).
- **Control humano.** Todo texto se presenta como borrador con la etiqueta «IA local (QVAC · modelo)»; las herramientas son de solo lectura y el modelo no puede enviar mensajes.
- **Límites.** Máximo 2 consultas simultáneas (429 `AI_BUSY`), pregunta de ≤ 500 caracteres, 4 rondas de herramientas, timeout 90 s (`QVAC_TIMEOUT_MS`).

## Configuración

Variables (ver `.env.example`; el token solo vive en el `.env` del servidor o en Dokploy, nunca en el repositorio):

```bash
QVAC_BASE_URL=http://<host-qvac>/v1   # servidor del evento o QVAC Fabric propio, sin /chat/completions
QVAC_API_KEY=<token>
QVAC_MODEL=qwen4-mtp                  # el nombre que devuelve el servidor en "model"
```

Prueba directa del servidor (misma forma que usa la API):

```bash
curl -N "$QVAC_BASE_URL/chat/completions" -H "Authorization: Bearer $QVAC_API_KEY" \
  -H "Content-Type: application/json" -d '{"messages":[{"role":"user","content":"Hola"}]}'
```

Para correr 100 % en la máquina del equipo: QVAC Fabric en el portátil, expuesto en local, y `QVAC_BASE_URL=http://host.docker.internal:<puerto>/v1` (o un túnel Holesail para la demo).

## Verificación

`cd api && npx vitest run test/ai` (13 pruebas con un servidor simulado: protocolo, rechazo de hosts de nube, tool calling, ausencia de datos personales, 503/502).
