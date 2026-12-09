# Despliegue

- **Producción de demo:** Docker Compose (React, NestJS, servicio Python de limpieza, PostgreSQL) en un servidor propio, posiblemente Oracle Cloud. Instrucciones de arranque local en el README (entregable 1 admite URL o ejecución local).
- **Secretos:** variables de entorno del servidor (Better Auth, Twilio). Nunca en el repositorio ni en el front.
- **Datos:** el admin carga el sample desde la vista de admin; la edición publicada se respalda (volcado de Postgres).
- **Copia de respaldo:** imagen y volcado listos para correr en local si falla la red durante el pitch.
- **Observabilidad mínima:** logs con ID de correlación sin PII; reporte de calidad por edición.
