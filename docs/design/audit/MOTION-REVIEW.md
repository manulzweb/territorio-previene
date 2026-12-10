# Revisión de movimiento de PrevIA

## Línea base

Revisión estática del commit `427c75f` con los criterios de accesibilidad y rendimiento de Impeccable y las reglas de `review-animations` de Emil Kowalski. La revisión cubre transiciones CSS declaradas en `web/src` y el encuadre de MapLibre.

| Componente | Antes | Criterio para el rediseño |
| --- | --- | --- |
| Movimiento reducido global | `web/src/index.css:118` reduce a `0.01ms` todas las transiciones y animaciones. | Retirar movimiento espacial por componente y conservar señales inmediatas de color, foco y estado. Evitar aplicar la misma duración a toda la interfaz. |
| Encuadre cartográfico | `web/src/map/MapView.tsx:65-69` ajusta el encuadre en 500 ms o de inmediato con movimiento reducido. El encuadre inicial de la línea 85 es inmediato. | Conservar el encuadre inmediato para movimiento reducido y para cambios de selección frecuentes. Ajustar duración según distancia y frecuencia de uso cuando sea necesario mantener continuidad espacial. |
| Interruptor | `web/src/ui/Switch.tsx:23-29` especifica transiciones de color y transformación. | Mantener transiciones acotadas y reversibles. Verificar que una activación rápida por teclado cambie el estado de inmediato y que la posición y el estado accesible sigan siendo perceptibles con movimiento reducido. |
| Navegación y ranking | `Shell.tsx` y `PriorityList.tsx` aplican transiciones de color. | Conservar la respuesta breve y el foco visible. Comprobar navegación repetida con teclado y descartar estados de hover persistentes en pantallas táctiles. |

Esta fase no incluye medición de fotogramas, respuesta de gestos en hardware táctil ni validación del movimiento en flujos autenticados.

- [Referencia de Emil Kowalski revisada](https://github.com/emilkowalski/skills/tree/5feb47473c2b4f0b160c7d82f5361e0669e6864f/skills/review-animations)
- [Procedimiento local de Impeccable](../../../.claude/skills/impeccable/reference/audit.md)
