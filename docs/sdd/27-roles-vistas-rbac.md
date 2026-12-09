# 27 · Roles, vistas y permisos (RBAC)

**Estado: roles confirmados por Susie (5 roles); matriz en ajuste** (D-029). Parte de los usuarios que describe el documento oficial y añade el rol `admin`. Las preguntas abiertas están al final.

## 1. Usuarios del documento oficial
El Word define: **equipo responsable de la prevención** (usuario principal: decide zonas, medidas y orden), **funcionario de campo** (programa visitas) y **familia** (entiende su nivel de riesgo y qué hacer). Exige además **al menos dos roles**: funcionario y consulta pública; la vista pública solo muestra agregados por zona o barrio, nunca datos de hogares.

## 2. Roles propuestos
| Rol | Quién es | Autenticación | Objetivo |
|---|---|---|---|
| `admin` | Administrador de datos y plataforma | Better Auth (cuenta + contraseña, idealmente 2FA) | Cargar, **validar** y publicar datos; gestionar usuarios; ver el dashboard de KPIs de plataforma y calidad. |
| `planificador` | Equipo de prevención (usuario principal del reto) | Better Auth | Ver riesgo por inmueble, plan por zona, simulación, indicadores; preparar y aprobar notificaciones. |
| `campo` | Funcionario de campo | Better Auth | Ver su lista de visitas (construcciones 2026 sin visita, datos imputados, críticos) y registrar visitas (bonus). |
| `familia` | Persona de un hogar, registrada con el **enlace de invitación de esa familia** | Better Auth; el registro exige un token UUID v7 de invitación del hogar | Ver la ficha de **su** inmueble: nivel y qué hacer; gestionar su consentimiento (bonus). |
| `publico` | Cualquier persona, sin cuenta | Ninguna | Ver agregados por zona o barrio. |

Mínimo para cumplir el reto: `planificador` (funcionario) y `publico`. `admin` es requisito de Susie; `campo` y `familia` corresponden a bonus (visitas, ficha familiar).

## 3. Vistas por rol
| Vista | admin | planificador | campo | familia | publico |
|---|:-:|:-:|:-:|:-:|:-:|
| V01 Inicio público: mapa por zona/barrio con conteos y nivel agregado | ✔ | ✔ | ✔ | ✔ | ✔ |
| V02 Indicadores agregados (inmuebles y personas por nivel, por zona) | ✔ | ✔ | ✔ | — | ✔ |
| V03 Mapa detallado de inmuebles por nivel | ✔ (solo lectura) | ✔ | ✔ (su ámbito) | — | — |
| V04 Lista priorizada con filtros (localidad, barrio, zona, amenaza) | ✔ | ✔ | ✔ (su ámbito) | — | — |
| V05 Ficha de inmueble con explicación y banderas | ✔ | ✔ | ✔ | — | — |
| V06 Plan por zona (medida, orden, regla, meta) | ✔ (lectura) | ✔ | ✔ (lectura) | — | — |
| V07 Simulación antes/después y población vulnerable en crítico | ✔ | ✔ | — | — | agregado |
| V08 Notificaciones: crear, vista previa, aprobar, estado | — | ✔ | — | — | — |
| V09 Visitas de campo: agenda y registro | ✔ (lectura) | ✔ (lectura) | ✔ | — | — |
| V10 Ficha de mi hogar (nivel, qué hacer, consentimiento) | — | — | — | ✔ | — |
| V11 **Carga de datos** (subir archivos, lanzar pipeline) | ✔ | — | — | — | — |
| V12 **Validación de datos** (reporte de calidad, aceptar/rechazar edición, publicar) | ✔ | — | — | — | — |
| V13 **Dashboard KPIs del admin** | ✔ | — | — | — | — |
| V14 Usuarios y roles (crear usuarios; sin eliminar a otros admins) | ✔ | — | — | — | — |
| V16 Asignación de zonas a usuarios de campo | — | ✔ | — | — | — |
| V17 Registro de familia con enlace de invitación | — | — | — | ✔ | — |
| V15 Auditoría | ✔ | — | — | — | — |

### Contenido del dashboard del admin (V13)
- **Calidad de datos de la edición:** recibidos / válidos, duplicados, coordenadas corregidas, barrios normalizados, vacíos tratados, % de inmuebles con `dato_imputado`, construcciones de 2026 sin visita, joins inconsistentes.
- **Cobertura y riesgo:** inmuebles y personas por nivel; críticos por zona y por amenaza; población vulnerable en crítico; zonas con mayor índice de prioridad.
- **Plan:** críticos que bajarían de nivel, personas beneficiadas, costo estimado (bonus).
- **Operación:** estado de la edición (borrador, validada, publicada), fecha de la última carga, versión del perfil de riesgo.
- **Notificaciones (bonus):** enviados, simulados, entregados, fallidos, hogares elegibles frente a total (`acepta_notificaciones`).
- **Plataforma:** usuarios activos por rol, accesos denegados, eventos de auditoría recientes.

### Flujo de validación de datos (V11–V12)
`borrador` (subida) → pipeline Python → `en revisión` (reporte de calidad) → el admin **acepta** o **rechaza con motivo** → `publicada`. Solo una edición publicada alimenta riesgo, mapa y plan. Una edición nueva no reemplaza la publicada hasta ser aceptada.

## 4. Matriz RBAC (recurso × acción)
C = crear, R = leer, U = actualizar, A = aprobar/publicar, X = ejecutar. «agr» = solo agregado; «ámbito» = solo su zona asignada.

| Recurso | admin | planificador | campo | familia | publico |
|---|---|---|---|---|---|
| Edición de datos (archivos, ingesta) | C R A X | R | — | — | — |
| Reporte de calidad | R | R | — | — | — |
| Inmuebles (detalle, mapa) | R | R | R ámbito | — | — |
| Hogares (composición, SISBÉN, tenencia) | solo **registros con error** y sus campos mínimos; resto, agregados | R | — | propio | — |
| Teléfono / contacto de hogar | — | — (solo el proveedor al enviar) | — | propio | — |
| Resultados de riesgo (puntaje, nivel, explicación) | R | R | R ámbito | propio (nivel) | — |
| Agregados por zona o barrio | R | R | R | — | R |
| Plan por zona y simulación | R | C R U X | R | — | — |
| Perfil del modelo (pesos, cortes) | R U *(aprobar cambios)* | R | — | — | — |
| Visitas de campo | R | R | C R U (su zona asignada) | — | — |
| Notificaciones (borradores, envíos) | R | C R U A X | — | — | — |
| Consentimiento de hogar | R (agr) | R (agr) | — | R U propio | — |
| Dashboard KPIs admin | R | — | — | — | — |
| Usuarios y roles | C R U; **desactivar** (soft delete) a no-admins; un admin **no desactiva ni elimina a otro admin** | — | — | — | — |
| Asignación de zona a usuarios de campo | R | C R U | R (propia) | — | — |
| Invitación de familia (enlace UUID v7 entregado como QR) | R revocar | C R revocar | — | R propia | — |
| Auditoría | R | — | — | — | — |

**Reglas transversales:** (1) la comprobación se hace en el servidor, nunca solo en el cliente; (2) `publico` nunca recibe un `id_inmueble`, dirección, ni datos de hogares; celdas con menos de 5 inmuebles se agrupan; (3) mensajes dirigidos a un hogar solo si `acepta_notificaciones = True`; (4) acciones sensibles (publicar edición, aprobar envío, cambiar rol o perfil de riesgo) quedan en auditoría con actor y hora; (5) **soft delete en todo el aplicativo (D-030):** nada se borra físicamente; "eliminar" marca `deleted_at` / `desactivado_por` y el registro deja de mostrarse, pero se conserva para auditoría y se puede restaurar; (6) el admin no envía notificaciones ni edita el plan (separación de funciones).

## 5. Decisiones de Susie y pendientes
**Resueltas (2026-12-09):**
- Se usan los **5 roles** (`admin`, `planificador`, `campo`, `familia`, `publico`).
- Puede haber **varios admins**; crean usuarios, pero **un admin no elimina a otro admin**.
- El **equipo de prevención (`planificador`) asigna la zona** al usuario de campo; el de campo solo ve y actúa en su zona asignada.
- Una persona pertenece a una familia **solo si se registra con el enlace de esa familia**, generado con **UUID v7**. Una familia puede tener varios usuarios.

**Notas de diseño sobre el enlace UUID v7** (propuesta): UUID v7 es ordenable por tiempo y trae 74 bits aleatorios; sirve como identificador, pero conviene tratarlo como secreto: guardar solo su hash, caducidad (p. ej. 7 días), uso limitado (p. ej. N registros) y revocación; relación enlace → `id_hogar`; el usuario registrado queda vinculado al hogar y solo ve su ficha.

- **P-02 (resuelta):** el admin ve **solo totales más el detalle de los registros con error** (los inmuebles y hogares marcados por el pipeline, con los campos mínimos para corregirlos); no navega hogares sin error.
- **P-06 (resuelta):** el dashboard conserva los KPIs propuestos (calidad, riesgo, operación, plataforma y, con bonus, notificaciones).
- **P-09 (resuelta):** el enlace de invitación UUID v7 de la familia se **entrega como código QR**, generado por el `planificador` desde la ficha del hogar (se imprime o se muestra en la visita de campo). Caducidad y revocación se mantienen.
- **P-10 (resuelta):** solo existe **desactivación**; en todo el aplicativo solo hay **soft delete**. Un admin no desactiva a otro admin.

**Modo de la aplicación (D-031):** `APP_MODE = simulation | production`, visible en un banner de la interfaz. En simulación: datos sintéticos, notificaciones simuladas y confirmaciones simples. En producción: datos reales, Twilio real solo con consentimiento y confirmaciones reforzadas.

**Pendientes:**
- **P-07 (resuelta):** en **modo simulación** (demo con el sample) publicar una edición solo muestra un modal de confirmación: «¿Desea reemplazar los datos existentes?». **Producción (aprobada por Susie):** modal con el resumen del reporte de calidad y las advertencias graves visibles, justificación obligatoria si hay problemas graves (imputados > 10 %, inmuebles fuera de su zona, joins rotos), registro en auditoría y posibilidad de volver a la edición anterior.
- **Anonimización Ley 1581 (aprobada):** ante una solicitud de supresión de una familia se anonimiza el registro en vez de borrarlo.
- **P-09** ¿Quién genera el enlace de familia: el planificador, el admin o el sistema al cargar cada hogar? ¿Y quién se lo entrega a la familia, si no se usan teléfonos reales? (provisional: lo genera el planificador).
- **P-08** La información adicional sobre roles que ibas a suministrar.
