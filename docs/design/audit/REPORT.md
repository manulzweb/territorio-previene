# Auditoría inicial de PrevIA

La línea base corresponde a `main`, commit `427c75f972929d45db4992ba3b988c928b086193`. Vite sirvió la aplicación en `http://localhost:5173` dentro de la máquina de trabajo. La API respondió por el proxy de Vite en modo simulación y PostgreSQL confirmó que la base de desarrollo empezaba sin edición publicada.

## Implementación y arquitectura

El frontend publicado usa React, TypeScript, Vite, TanStack Router y Query, Zustand, MapLibre, deck.gl y Tailwind 4. El [SDD vigente](../../sdd/29-frontend-arquitectura.md) prescribe Ant Design 6, AntV y CSS Modules. Adoptarlos requiere migrar los componentes y estilos actuales. Los contratos OpenAPI, las rutas, la identidad y las guardas de roles son dependencias del rediseño.

## Verificación técnica

| Comprobación | Resultado |
| --- | --- |
| API NestJS | Compilación satisfactoria y 192 pruebas de Vitest aprobadas, incluidas las integraciones con PostgreSQL y BullMQ sobre Redis. |
| Base de datos | Migraciones iniciales y segunda ejecución sin migraciones pendientes. |
| Permisos | Seis comprobaciones de humo aprobadas contra la API local. |
| Web | Compilación de producción, ESLint y Prettier aprobados. Vitest ejecutó 27 pruebas aprobadas. |
| Navegador | Ocho flujos Playwright aprobados con respuestas grabadas, incluida la comprobación axe del portal público. |
| Pipeline Python | Caso sintético aprobado para deduplicación, imputación y unión entre inmuebles, hogares y zonas. Cinco pruebas del sample oficial omitidas por falta de `TP_SAMPLE_DIR`. |

## Evidencia visual

- [Informe y capturas del portal público en cinco resoluciones](before/taste/README.md)
- [Hallazgos por flujo](FINDINGS.md)
- [Revisión inicial de movimiento](MOTION-REVIEW.md)
- [Alcance de la revisión de accesibilidad](ACCESSIBILITY.md)
