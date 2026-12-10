# Marca PrevIA · sistema "Arroyo"

Idea: en Barranquilla el agua llega por los arroyos. La marca junta un techo (el hogar que protegemos) con la onda del arroyo (el agua que anticipamos) y un sol dorado de guayacán. Tinta marina, papel arena y turquesa; los tonos cálidos quedan reservados para el riesgo, así la marca nunca compite con el dato.

## Color (fuente de verdad: `web/src/theme/tokens.ts`, variables `--civic-*`)

| Rol                         | Valor     | Uso                                                                                   |
| --------------------------- | --------- | ------------------------------------------------------------------------------------- |
| Tinta (`ink`)               | `#0b2e3a` | Cabecera, ítem activo del menú, títulos, logo                                         |
| Arena (`sand`, fondo)       | `#f5efe3` | Fondo de página                                                                       |
| Papel (`paper`, superficie) | `#fffdf8` | Tarjetas, paneles, diálogos                                                           |
| Arroyo (`arroyo`, acción)   | `#0a6b68` | Botones primarios, enlaces, foco (6,3:1 sobre papel)                                  |
| Brillo arroyo               | `#2cd1c0` | Solo sobre tinta: onda del logo, "IA", enlaces en cabecera                            |
| Guayacán (`gold`)           | `#f4b63d` | Chispa de marca: sol del logo, hover del menú, selección. Nunca como estado de riesgo |

Riesgo (azul, ámbar, naranja, vino: separables con daltonismo rojo-verde; siempre acompañados de forma y texto en `RiskBadge`):

| Nivel   | Relleno   | Texto     |
| ------- | --------- | --------- |
| Bajo    | `#3a7ca5` | `#245f85` |
| Medio   | `#b88700` | `#6b4e00` |
| Alto    | `#d4551f` | `#99390f` |
| Crítico | `#8e1b3a` | `#8e1b3a` |

Reglas: rellenos ≥ 3:1 y textos ≥ 4,5:1 sobre papel (lo verifica `src/lib/tokens.test.ts`). No usar dorado ni turquesa para comunicar riesgo; no usar rojo/naranja en cromo de marca.

## Tipografía

- Títulos y cifras de marca: **Bricolage Grotesque** (`--civic-font-display`), peso 700–800, ancho 92, tracking negativo.
- Texto de interfaz: **Figtree** (`--civic-font`). Números tabulares en tablas.
- Ambas se autoalojan con `@fontsource-variable`.

## Logo

`web/src/brand/Logo.tsx` (`LogoMark`, `Logo`) y `web/public/favicon.svg`. Marca: teselado tinta con techo blanco, onda turquesa y sol dorado. Palabra: "Prev" en tinta/papel + "IA" en turquesa (brillo sobre tinta). Área libre mínima: la altura de la onda; tamaño mínimo 24 px. No rotar, no recolorear la onda, no poner sobre fotos sin tinta detrás.

## Formas y profundidad

Radios 6 / 10 / 16 px. Sombras suaves tintadas de tinta (`--civic-overlay-shadow`), nunca bloques duros. La onda (curva de arroyo) es el motivo gráfico: pie del login, separadores y estados vacíos.

## Iconografía e ilustración

Trazo redondeado de un solo grosor (Ant Design Icons outlined). Ilustraciones: formas planas de tinta y turquesa sobre arena, con un solo toque dorado. Sin emojis como iconos.

## Movimiento

Se conservan las reglas de Emil Kowalski ya en `fluid.css` y `tokens.ts`: respuesta en el press (scale 0.97, 140 ms), ease-out fuerte para entradas, curva de hoja iOS para cajones, solo transform/opacity, sin animación con `prefers-reduced-motion`. Personalidad: el agua que sube y se asienta; entradas con ease-out, nunca rebotes.

## Dónde aplicar qué

Cabecera tinta + menú lateral papel con ítem activo en tinta y hover dorado; login y pantallas de acceso con la onda; mapas y gráficos usan `riskColors` y `mapColors` de `tokens.ts` (los aplica la tarea de mapas, gráficos y pantallas).

Capturas antes/después: `docs/design/brand/`.
