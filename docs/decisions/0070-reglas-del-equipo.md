# 0070. Una regla del equipo es una página de Docs, y sale de lo que se rompió varias veces

Fecha: 2026-12-24 · Estado: aceptada · RAD-191

## Contexto

Lo mismo se rompe varias veces y cada arreglo se queda en su ticket. Lupa, el agente de patrones de bugs, junta los arreglos por causa y propone una regla corta para cada una. La ADR 0052 dice que Radicle no llama a modelos ni corre agentes, así que decidir que dos bugs tienen la misma causa no puede hacerlo Radicle.

## Decisión

**Quién encuentra la causa**

- El Claude de cada quien, trabajando como Lupa. Radicle no agrupa ni sugiere causas.
- `list_fixes` (`GET /projects/{key}/fixes`) le da lo que las dice: los bugs y los arreglos de un proyecto, lo más reciente primero, con el inicio de la descripción, los últimos comentarios, sus pull requests y cuántas veces se reabrió cada uno.
- Un arreglo es un ticket de tipo bug, o uno que se nombra así en su tag, su área, su título, la rama o el pull request ligado. Los cerrados cuentan solo con resolución Done.
- Un ticket con nivel de seguridad nunca sale, tampoco para quien lo puede ver: lo que se lee ahí termina en una página que lee más gente.

**Qué es una regla**

- Una página normal de Docs con el tipo de documento nuevo `rule` (migración 0093). El ticket decía "decisión o guía". Con su propio tipo se puede pedir por proyecto, y en el espacio sale en **Guías**.
- Radicle lee sus partes por el título de cada sección, en español o en inglés: **La regla**, **Por qué**, **Cómo revisarla** y **Cuándo pasó**, con un ticket por línea y qué se rompió ahí. El resto de la página es libre y se conserva al cambiar la regla.
- Para publicarla hacen falta la regla, el porqué y cómo revisarla (`rule_incomplete`).
- Es de una persona, nunca de un agente. Quien la escribe solo puede nombrar tickets que ve, y quien la lee ve el título de los tickets que puede ver.
- Por ser una página tiene versiones, permisos, búsqueda y comentarios, y cada ticket enlaza de regreso a su regla.

**Cómo entra en vigor**

- `save_rule` escribe un borrador y `submit_for_publication` lo manda a Por aprobar. La tarjeta enseña las partes de la regla en vez de la página completa. Nada se publica sin una persona.
- `list_rules` da las publicadas, de la que más se ha repetido a la que menos. Las que esperan van aparte, y solo para quien decide o las mandó.
- Las instrucciones del MCP de Docs piden leer las reglas de un proyecto antes de cambiar su código.

**CLAUDE.md y las skills**

- Radicle no escribe en los repos. Las reglas publicadas se copian con un clic en la página de Lupa, listas para pegar en CLAUDE.md, y cualquier agente las lee con `list_rules`.
- Si la regla va mejor en una skill del equipo, Lupa propone una versión de esa skill, que ya esperaba en Por aprobar.

**La revisión de los viernes**

- Es una tarea fija de Lupa que lee tu Claude. Radicle no corre nada a esa hora.

`save_rule` se suma a la lista de D5 de la ADR 0056.

## Consecuencias

- La calidad de los patrones depende de que cada bug cerrado diga su causa, en el ticket o en un comentario. Lupa cuenta aparte los que no la dicen.
- Un arreglo sin ticket no aparece, aunque su commit diga `fix`.
- Con 17 bugs reales de un proyecto salieron dos patrones de dos casos cada uno. Los demás tenían una causa que solo pasó una vez, y no llevan regla.
- Si alguien cambia el título de una sección por otro que Radicle no conoce, la página se conserva pero esa parte cuenta como faltante.
