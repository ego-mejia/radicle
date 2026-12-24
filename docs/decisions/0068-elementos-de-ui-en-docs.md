# 0068. Un elemento de UI es una página de Docs con secciones fijas

Fecha: 2026-12-24 · Estado: aceptada · RAD-193

## Contexto

Se pidió un catálogo de elementos de UI en Docs (botones, tarjetas, formularios, colores) que los agentes lean antes de programar pantallas. Cada elemento lleva vista previa de día y de noche, código, variantes, cuándo usarlo y cuándo no, y los tokens que usa.

Había dos caminos: guardar esos datos aparte, con su propio formulario, o escribirlos en la página, como ya hacen los build specs con sus entregables (fase 4.3).

## Decisión

- **Un elemento es una página publicada con `doc_type = ui-element`.** Se escribe en el editor de siempre, y ya tiene versiones, aprobación, comentarios, búsqueda, exportación y permisos.
- **Radicle lee sus partes por sección**, en español o en inglés:
  - Vista previa: el primer bloque Visual de la página.
  - Código: los bloques de código de esa sección. Sin ella, los que no estén en ninguna otra.
  - Variantes, Cuándo usarlo y Cuándo no: listas.
  - Tokens: una tabla con el nombre, el valor de día y el de noche.
  - Lo demás se muestra debajo, como en cualquier página.
- **Los estados salen del código de la vista previa.** Si su CSS dice `[data-state="hover"]`, la página ofrece ese estado. No hay una lista aparte que se pueda quedar vieja.
- **El tipo** (acciones, contenedores, formularios, datos, mensajes, navegación, tokens) es el campo opcional `ui_category` de la metadata. Sin él, el elemento sale en Sin categoría.
- **Para publicar** hacen falta la vista previa y el código. Un elemento de tipo tokens puede ir sin código.
- **La vista previa corre en el mismo sandbox que el bloque Visual**: sin red y sin acceso a la página. Nadie ejecuta el código del elemento.
- **Catálogo**: la sección UI de cada espacio, en mosaico. Puede empezar con ocho elementos de Radicle, que se crean como páginas del equipo para editarlas. Un elemento nuevo abre el editor con todas las secciones puestas y vacías.
- **MCP**: `get_ui_catalog`, `get_ui_element` y `save_ui_element`. Un agente propone; una persona publica, como en todo Docs.

## Consecuencias

- Si alguien renombra una sección, esa parte se muestra debajo como texto normal y no se pierde. La página avisa qué falta al publicar.
- La vista previa es HTML y no el componente real del proyecto. El código que se copia sí es el del proyecto.
