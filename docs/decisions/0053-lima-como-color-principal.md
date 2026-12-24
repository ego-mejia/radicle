# 0053. Lima como color principal, sin el verde oscuro

Fecha: 2026-12-23 · Estado: aceptada · RAD-206 · corrige la D14 de la ADR 0047

## Contexto

La D14 de la ADR 0047 dice que el primario es lima `#C6F432` con texto negro encima y que, cuando el lima es texto sobre fondo claro, se oscurece hasta contraste 4.5:1. En el tema claro ese lima oscurecido, `#4D7C0F`, quedó en el token `accent`, y `accent` se usa en unos 200 lugares: links, keys, bordes de lo seleccionado, anillos de foco, casillas, barras de avance y gráficas. El resultado es que en el día la app se ve verde oscuro, no lima.

Al revisar la maqueta S (23 de diciembre de 2026) el dueño pidió que el color principal sea el lima de la app en todo, de día y de noche, y no ese verde oscuro.

El lima no se puede usar como texto sobre blanco: da 1.3:1 de contraste.

## Decisión

- **`accent` es lima en los dos temas.** Rellenos, estados seleccionados, anillos de foco, casillas, avance, subrayados y marcas.
- **El texto con acento usa `accentText`.** En el tema claro es tinta `#16171A` (17:1), al lado de una marca lima: subrayado lima de 2 px en links y botones de texto, chip con `accentSoft` en badges, barra lima en lo activo. En el oscuro es lima, que ahí sí se lee.
- **El verde como contenido usa `green`.** El verde que alguien elige en un doc o en una base de datos, las líneas agregadas en el historial, las pruebas que pasan, los estados al día y los mosaicos de espacios. Es `#4D7C0F` en claro y `#A3E635` en oscuro, se lee a 4.5:1 y nunca es el color principal.
- **El texto sobre lima es negro** (`onAccent`), también en las páginas públicas.
- Las páginas públicas y los docs exportados a HTML siguen la misma regla: links en tinta con subrayado lima.
- Se quedan como están, porque tienen un uso propio: `catDone` (lo terminado en gráficas de estado) y la paleta de colores de áreas, que revisa RAD-207.

## Consecuencias

- De día la app se ve lima, como de noche, y ningún texto baja de 4.5:1.
- Un link ya no se distingue solo por su color: lleva el subrayado lima. Un componente nuevo que muestre texto con acento usa `accentText`, o `accentLink` de `src/styles/marks.ts` si es un link o un botón de texto.
- Las marcas lima sobre blanco (bordes, anillos de foco) tienen poco contraste por sí solas; van junto a un fondo `accentSoft`, un texto en negritas o un grosor de 2 px.
