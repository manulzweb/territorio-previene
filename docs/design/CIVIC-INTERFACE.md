# Interfaz cívica y cartográfica de PrevIA

La referencia es el recorrido de 18 pantallas de KillaConnect en escritorio, tableta y móvil. Su biblioteca histórica era HeroUI con Tailwind. PrevIA usa sus componentes existentes de Ant Design y CSS Modules para aplicar el mismo tipo de patrones de interacción con una composición propia.

## Fundamentos

- **Superficies.** Fondo neutro claro, tarjetas blancas con bordes suaves y controles translúcidos sobre el mapa. Las preferencias de mayor contraste y menor transparencia activan superficies sólidas.
- **Controles.** Acciones en píldora, foco visible y estados identificados con texto e iconos. El turquesa se reserva para interacción y selección. Los cuatro niveles de riesgo conservan su escala y etiquetas.
- **Navegación.** Barra lateral en escritorio, menú adaptable en tableta y accesos principales al pie en móvil. La acción activa se distingue por el color, el icono y el estado del enlace.
- **Mapa.** El lienzo conserva su tamaño al abrir prioridades. Capas, leyenda y fichas aparecen sobre la cartografía. En pantallas pequeñas, las prioridades se colocan antes del mapa cuando se despliegan.

## Aplicación por vista

| Vista              | Patrón                                                                       |
| ------------------ | ---------------------------------------------------------------------------- |
| Resumen            | Resultado principal, cifras comparables y acceso directo a zonas en el mapa. |
| Mapa de planeación | Lienzo amplio con controles flotantes y prioridades desplegables.            |
| Consulta pública   | Mapa continuo y búsqueda de zonas junto a los resultados.                    |
| Plan               | Acciones y medidas con jerarquía compartida y estados legibles.              |
| Alertas            | Acciones y estados de envío con los mismos tokens de interacción.            |
| Mi vivienda        | Tarjetas de consulta y recomendaciones con las superficies compartidas.      |

La base se implementa en `web/src/theme/tokens.ts`, `web/src/theme/Provider.tsx` y `web/src/theme/fluid.css`. Las seis vistas se benefician de esos tokens. La navegación y las vistas cartográficas añaden reglas de composición propias.
