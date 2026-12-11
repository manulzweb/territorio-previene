# Mapa 3D con Mapbox

El mapa privado de territorio ofrece **Mapbox 3D** cuando el frontend se compila con un token público. Usa Mapbox Standard para edificios de fondo y columnas de PrevIA para identificar los inmuebles del análisis. Las columnas son marcadores y su altura representa el puntaje actual. El escenario cambia su color según el nivel proyectado por la API.

Los controles de zoom, inclinación y encuadre adaptan el patrón de mapcn a la interfaz Arroyo. El selector permite cambiar al 3D libre existente o al mapa plano. Si Mapbox no carga, queda disponible el 3D libre. La consulta pública conserva su vista agregada.

## Activación

1. Cree un token **público** `pk.` en [Mapbox Account](https://account.mapbox.com/access-tokens/) y restrinja los dominios de despliegue. En desarrollo, incluya el origen local que usa la app.
2. Defina `VITE_MAPBOX_ACCESS_TOKEN` en `web/.env.local` para Vite o en el entorno de Docker Compose. El token llega al navegador durante la compilación. Use un token público de alcance limitado.
3. Reconstruya el frontend con `docker compose up -d --build frontend`. En desarrollo reinicie Vite. Abra **Dónde está el riesgo** para comprobar las vistas disponibles.

Revise las condiciones y [precios de Mapbox](https://www.mapbox.com/pricing/) antes de activarlo para un despliegue público.

Para verificar sin una cuenta de Mapbox, compile con un token ficticio como `VITE_MAPBOX_ACCESS_TOKEN=pk.local-demo-only pnpm build` y ejecute `E2E_MAPBOX=1 pnpm test:e2e e2e/mapbox.spec.ts`. La prueba intercepta los recursos de Mapbox y comprueba la carga, la ficha y el respaldo.
