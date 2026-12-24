# 0059. Catálogo de tags y sugerencias sin modelo

Fecha: 2026-12-23 · Estado: aceptada · RAD-200 · aplica la ADR 0052

## Contexto

RAD-200 pide un catálogo de tags por proyecto y por plantilla. Cada tag trae su descripción y las reglas que dicen cuándo lo lleva un ticket, en el JSON `[{"tag", "description", "rules"}]`. Al crear o editar un ticket, Radicle sugiere tags según esas reglas.

Las reglas del catálogo de RAD están escritas casi todas en español libre, como "bug o ajuste de una sola pantalla o función". Saber si un ticket cumple una regla así pide un modelo de lenguaje, y la ADR 0052 dice que Radicle no llama a ninguno.

## Decisión

- **D1. Dónde vive.** La plantilla guarda su catálogo en su configuración (`config.tag_catalog`). El proyecto guarda sus propias entradas en `projects.tag_catalog`. El catálogo de un proyecto es el de su plantilla más el suyo; una entrada propia con el mismo tag reemplaza a la de la plantilla en ese proyecto.
- **D2. Herencia.** Un proyecto ligado lee el catálogo de su plantilla en vivo: un cambio en la plantilla llega a todos sus proyectos sin esperar la sincronización. Al desligarlo, o al crearlo independiente, el proyecto se queda con una copia. Guardar un proyecto como plantilla se lleva su catálogo completo.
- **D3. Importar y exportar.** El JSON es el del ticket. Importar junta: los tags con el mismo nombre se actualizan y los nuevos se agregan al final. Reemplazar todo también existe en la API (`mode: replace`).
- **D4. Qué regla revisa Radicle.** Una regla escrita como condición de RQL sobre lo que tiene un ticket al crearlo: `estimate_hours` (o `estimate`), `type`, `priority`, `area`, `tag` (o `#tag`), `title ~` y `text ~` (título y descripción). Acepta `AND`, `OR`, `NOT`, `IN`, `IS EMPTY` y el rango `4 < estimate_hours <= 12`. `~` busca el texto sin importar mayúsculas ni acentos. Cualquier otra regla es texto para personas y agentes: Radicle la muestra y no la adivina.
- **D5. Cuándo sugiere.** Un tag se sugiere cuando tiene al menos una regla que Radicle revisa y todas las que revisa se cumplen. Si una necesita un dato que el ticket aún no tiene, como el estimado, el tag espera. Cada sugerencia dice qué reglas se cumplieron.
- **D6. Los agentes.** Leen el catálogo por MCP con sus reglas, sabiendo cuáles revisa Radicle, y juzgan el resto con su propio modelo, como pide la ADR 0052.

## Consecuencias

- Las sugerencias son exactas y se pueden explicar, pero solo salen de las reglas escritas como condición. Para que el título sugiera un tag, la regla se escribe como `title ~ error OR title ~ falla`.
- Un tag con reglas solo en texto nunca se sugiere solo: se ve con su descripción y sus reglas al elegirlo.
- Los tags sugeridos de la plantilla (`config.tags`) siguen igual; el catálogo no los reemplaza.
