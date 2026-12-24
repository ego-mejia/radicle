# 0078. Pluma aprende de lo que corriges

Fecha: 2026-12-24 · Estado: aceptada · RAD-196 · sigue a las ADR 0052 y 0056

## Contexto

Los agentes escriben tickets, comentarios y páginas, y la gente les corrige lo mismo una y otra vez: una palabra en inglés, una despedida que sobra, un párrafo que empieza por lo técnico. Esa corrección se queda en el ticket y el agente la vuelve a hacer mal. Pluma la convierte en una regla que todos los agentes pueden cargar.

## Decisión

**Qué es una corrección**

- Un texto que escribió un agente y que una persona cambió en la app: el título o la descripción de un ticket, o una página de Docs publicada encima de la del agente.
- Una página que una persona regresó con un comentario.
- También cuenta lo que escribió el Claude de una persona con su token. Para saberlo, cada cambio de un ticket y cada versión de una página guarda si llegó con un token (`by_token`). Lo de antes de esta versión solo cuenta si el autor es un agente.
- Lo que una persona cambia de lo suyo, y lo que un agente cambia de otro agente, no es una corrección.

**Qué enseña Radicle**

- `GET /api/v1/corrections` y `list_corrections` dan las palabras de antes y las de después, frase por frase, sin un modelo. Quedan fuera lo que solo se agregó, el código, las imágenes, las casillas y los cambios de un número, una fecha o una liga: eso corrige un dato y no cómo se escribe.
- Cada quien ve las de los tickets y páginas que puede ver. Los tickets con nivel de seguridad no entran, ni para quien los ve: una skill la lee todo mundo.

**Qué propone Pluma**

- Trae dos skills. `clear-writing` son las reglas, con ejemplos y 10 casos de prueba, y la puede cargar cualquier agente. `learn-writing` le dice a Pluma cómo pasar de una corrección a una regla.
- Manda una versión nueva de `clear-writing` por el camino que ya existía para las skills: borrador, pruebas y Por aprobar. Cada regla nueva lleva un caso que la versión en uso no pasa y la nueva sí.
- Al principio solo la carga Pluma. Una persona elige a qué otros agentes dársela, y la página de Pluma lo recuerda.
- Los ejemplos son inventados. Una skill se comparte y se exporta, así que nunca lleva frases, nombres ni montos de un ticket.
- `submit_skill_version` recibe de qué correcciones salió (`corrections`) y cuáles se leyeron y no dejaron regla (`left_out`). Las dos dejan de ofrecerse. Si la versión se rechaza, regresan.

**Cómo se califica**

- Los casos están en `tests/cases.json`: qué escribir, qué debe decir, qué no y con cuántas palabras. `tests/check.py` los califica con expresiones regulares, sin red ni modelo.
- El Claude de la persona contesta los casos dos veces, con las reglas en uso y con las nuevas, y manda los dos resultados. Radicle no los corre (ADR 0052).
- Por aprobar enseña de cuántas correcciones salió, los casos que pasaba y los que pasa, el cambio línea por línea y las correcciones con su liga.

**Cuánto cuesta**

- **Mejorar la escritura**, en la página de Pluma, enseña antes cuántas correcciones hay, los minutos y los tokens, y copia el prompt.
- El cálculo sale de medirlo: con 4 correcciones, Haiku tardó 2 minutos y gastó 86 mil tokens nuevos, y Sonnet 83 segundos y 67 mil. Los dos dejaron fuera la que solo cambiaba un nombre. Con muchas más correcciones es una suposición.

## Consecuencias

- Migración 0100: `by_token` en `ticket_events` y `folio_versions`, y `corrections` y `left_out` en `skill_versions`.
- Docket junta las correcciones y Folio le agrega las suyas al arrancar, desde `radicle.docket.public`, así que Docket sigue sin conocer a Folio (ADR 0034).
- Si una versión nueva de Radicle trae otra `clear-writing`, llega a Por aprobar como un cambio contra la que está en uso. Lo que la instancia aprendió sale ahí como texto que se quita: hay que pasarlo antes de aprobarla.
- Las respuestas a los casos las escribe el mismo Claude que escribió las reglas. Los números dicen que la regla nueva cambia algo; que el cambio guste lo decide quien aprueba.
