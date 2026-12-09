# 14 · Seguridad y privacidad

> **Actualización 2026-12-09 (reto oficial).** El reto exige: (1) vistas públicas solo con información agregada por zona o barrio, nunca datos de hogares; (2) al menos dos roles con accesos distintos; (3) usar solo hogares con `acepta_notificaciones = True` en mensajes dirigidos a un hogar, mientras que las alertas generales por zona no tienen esa restricción; (4) ningún teléfono ni dato personal real. Roles y matriz de permisos: `27-roles-vistas-rbac.md`. `hogares.csv` vive en tablas separadas con acceso solo de funcionario/admin; ni el GeoJSON público ni los logs llevan datos de hogares. El sample no contiene nombres ni documentos y sus teléfonos están enmascarados. D-025: la prueba con envíos reales solo incluye a personas del equipo con consentimiento por canal, constancia y baja; lo que sigue en este documento sobre custodios y población real aplica solo como diseño futuro.

**Decisión de diseño · RF-01, RF-02, EST-01.** Separar el inventario territorial y las evaluaciones de la libreta de destinatarios. La publicación de una geometría requiere licencia y revisión de atributos. El navegador recibe IDs opacos, nivel, limitaciones y contexto territorial agregado. Eliminar propietarios, dirección privada, teléfono, clasificación de un hogar y asociaciones hogar–inmueble de respuestas cartográficas, exportaciones, métricas, mapas base externos y trazas.

| Frontera | Acceso mínimo y evidencia de control |
|---|---|
| Mapa de demo | Lector accede solo a subconjunto autorizado. Limitar extensión, paginación y combinación de filtros que revelen grupos pequeños. Publicación social solo si el custodio autoriza escala y supresión. |
| Escenarios | Analista autorizado consulta datos y simula dentro de su ámbito. Comprobar permiso por zona y objeto en servidor para cada lectura o cambio. |
| Alertas | Operador crea preview. El aprobador identificado confirma revisión y alcance. El despachador es el único proceso con acceso transitorio a número descifrado y credencial del canal. El alta institucional requiere responsable, finalidad y protocolo documentados. |
| Persistencia | Tablas privadas con rol separado, cifrado en tránsito y reposo, teléfonos cifrados con llave fuera de la BD, HMAC secreto para deduplicación. Restringir copias, probar borrado y rotación. Un hash simple de teléfono es enumerable. |
| Auditoría | Evento de solo anexado con actor, rol, zona, hora, propósito, revisión, correlación, decisión y resultado. Seudonimizar destinos, suprimir teléfono, texto libre y secretos. Acceso restringido y revisión tras el ensayo. |
| Proveedor | Credenciales exclusivas de prueba en almacén de secretos del servidor. Validación de firma y deduplicación de callbacks. Límites por campaña, actor y canal, caducidad y cierre de emergencia. |

## Ciclo de vida y decisiones pendientes

La Ley 1581 recoge finalidad, circulación restringida, seguridad y confidencialidad, derechos del titular y reglas de autorización con excepciones legales. Para la demo el equipo usa voluntarios con autorización informada y consultable por canal, finalidad, responsable y plazo. Antes de incorporar población real, el responsable institucional debe documentar fundamento aplicable, relación con el proveedor, transmisión o transferencia cuando corresponda, retención, atención de consultas y supresión. [Ley 1581 de 2012, arts. 4, 8–12, 17–18 y 26](https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/ley_1581_2012.htm)

Registrar la baja inmediatamente, impedir trabajos aún pendientes y acordar borrado al cierre de la demo con constancia agregada. Revisar también backups y retención del proveedor. Evitar crear contactos hasta establecer custodio y plazo. Ante exposición, detener despachos, revocar secretos comprometidos, preservar auditoría restringida y elevar el incidente al responsable institucional para su evaluación y notificaciones aplicables.

## Pruebas defensivas de aceptación

Probar acceso de un lector a campañas ajenas, doble aprobación, cambio de zona tras preview, número revocado, intento de ampliar lista desde cliente y callback sin firma válida. Inspeccionar respuesta GeoJSON, vistas públicas y logs de error con un contacto ficticio distinguible. Criterio común: ninguna divulgación de PII y ningún despacho al margen del circuito autorizado.
