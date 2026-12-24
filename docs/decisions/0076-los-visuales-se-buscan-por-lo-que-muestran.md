# 0076. Los visuales se buscan por lo que muestran

Fecha: 2026-12-24 · Estado: aceptada · RAD-204 · sigue a las ADR 0037, 0052, 0063 y 0068

## Contexto

Los diagramas, gráficas e imágenes viven dentro de las páginas de Docs. La búsqueda lee el texto de la página, así que un diagrama solo aparece si el párrafo de al lado dice de qué trata. En el chat, un agente no sabe que ya existe uno y dibuja otro.

## Decisión

**Qué es un visual**

- Un bloque de una página: Visual (SVG o HTML), diagrama de Mermaid, gráfica o imagen. Lleva descripción (en una imagen, su texto alternativo), etiquetas, proyecto y tipo: diagrama, imagen, gráfica o interactivo. El tipo se deduce si nadie lo dice.
- Uno suelto es una página de tipo `visual` con ese bloque. Así tiene versiones, permisos y aprobación como cualquier página, sin tablas nuevas.
- Al subir uno se piden título, descripción de 40 caracteres o más y una etiqueta. La fecha y el autor se llenan solos.

**Cómo se buscan**

- Cada visual de una página publicada tiene su propia entrada en `folio_chunks`, junto a las secciones: su título, descripción, etiquetas y proyecto, con el mismo modelo de búsqueda. La búsqueda de documentos no las muestra.
- Se buscan por significado y por palabras. Sin un modelo prendido basta con que coincida alguna palabra; con uno, no, porque las palabras comunes subían resultados que no venían al caso.
- Cada quien encuentra solo los de las páginas que puede ver.
- La cercanía sale como "parecido 0.87", igual que en la búsqueda de documentos. No es un porcentaje: el modelo le da más de 0.7 a casi todo.
- El id es la página más un resumen de su contenido. Si el visual cambia, su id cambia: nadie abre por error uno distinto al que eligió.
- Fuera quedan las vistas previas del catálogo de UI (ADR 0068), que ya tiene su buscador, y las imágenes sin texto alternativo ni pie, que no dicen qué muestran.

**En el chat**

- `search_visuals` contesta con un bloque nuevo del kit, `visuals`: un carrusel de hasta 12 tarjetas. Elegir una le dice al agente cuál fue, con su id. En un chat que no dibuja, el agente lee la misma lista en texto y pregunta.
- La respuesta no lleva los dibujos. Cada tarjeta pide el suyo con `get_visual`, para no llenar de SVG el contexto del agente.
- Los diagramas de Mermaid salen como un boceto hecho en casa. La vista del chat es un solo archivo y Mermaid completo no cabe. La página y la galería de Docs sí usan Mermaid.
- `search_visuals`, `get_visual` y `save_visual` están en `/mcp/folio` y también en `/mcp`, que es donde se conecta la mayoría de los chats.
- Radicle no describe imágenes ni llama a un modelo de lenguaje (ADR 0052): la descripción la escribe una persona o su agente.

## Consecuencias

- Migración 0098: columna `visual` en `folio_chunks`. Las páginas ya publicadas reciben sus entradas con el trabajo que corre cada 10 minutos.
- Un visual sin descripción se encuentra peor. El editor lo dice bajo el bloque.
- Un visual guardado en el catálogo de un espacio cuenta como una página más de ese espacio.
