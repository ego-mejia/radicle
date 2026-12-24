# 0069. Radicle mide lo que tardó cada ticket y propone, una persona decide

Fecha: 2026-12-24 · Estado: aceptada · RAD-190

## Contexto

Las estimaciones se escriben en horas de trabajo a mano, y con agentes un ticket toma mucho menos. Nadie sabía cuánto menos, ni en qué áreas se estima de más o de menos. La skill `calibrated-estimate` lo resuelve en el chat con los datos de una sola persona. Rayo, el agente de estimación, lo lleva a Radicle con los tickets cerrados de cada proyecto.

La ADR 0052 dice que Radicle no llama a modelos ni corre agentes. Comparar números y comentar con una plantilla no necesita ninguno.

## Decisión

**Qué se mide**

- El tiempo real de un ticket es el que se registró en él. Sin registro, es el que pasó en el primer estado en curso de su flujo. Esperar una revisión no cuenta.
- Menos de un minuto en curso es un cierre en lote: el ticket sale aparte como sin tiempo que medir.
- Cuentan los 500 tickets más recientes cerrados con resolución Done y con estimado, que pueda ver quien pregunta.

**La curva**

- Es la de `calibrated-estimate`: los minutos reales crecen como una potencia de los estimados. Da lo probable (P50) y lo peor razonable (P90).
- Un proyecto usa su propia curva desde ocho tickets medidos, si el tiempo sube con el estimado y el P90 no pasa de cuatro veces lo probable. Si no, usa la de todos los proyectos que ve la persona. Si tampoco alcanza, usa el punto de partida que trae Radicle, de 15 tickets. La respuesta siempre dice cuál usó.

**Los grupos**

- Un área, tipo, tag o milestone se compara con lo normal en su proyecto para el mismo estimado. "1.5x" es que tardó una vez y media lo normal.
- Con menos de cinco tickets, el reporte lo pinta claro y no se usa para proponer.

**El cambio de estimado**

- Se sugiere solo si el grupo es claramente distinto (cinco tickets o más, fuera del margen de error y al menos 0.2 de diferencia) y el cambio es de una hora o más. Nunca pasa del doble ni baja de la mitad.
- La propuesta (`estimate_proposals`) espera en Por aprobar, una por ticket. La hace cualquiera que pueda comentar; la decide una persona que pueda editar el ticket. Al aprobar se guardan las horas y los minutos con agentes, como una edición de quien aprueba.
- Un número rechazado no se vuelve a proponer. Si el estimado cambió o el ticket se cerró mientras esperaba, la propuesta sale de la lista.

**El comentario al crear un ticket**

- Lo escribe el servidor, a nombre de Rayo, con una plantilla: cuánto toma con agentes, qué pasó con los tickets parecidos y de dónde sale. Va en el idioma del ticket.
- Solo si Rayo está prendido, es miembro del proyecto y puede comentar. Si algo falla, el ticket se crea igual.
- La ventana de crear ticket enseña los mismos minutos mientras se escribe el estimado, con Rayo prendido o apagado.

**Lo que hace el Claude de cada quien**

- La revisión de los lunes la hace tu Claude trabajando como Rayo: lee el reporte, explica y propone. Rayo no puede editar tickets.
- `propose_estimate` se suma a la lista de D5 de la ADR 0056.

## Consecuencias

- La ADR 0061 decía que Radicle no calcula los minutos con agentes. Ahora los calcula y los propone; en el ticket los escribe una persona, al editar o al aprobar.
- Un proyecto que cierra sus tickets sin pasarlos a En curso no se puede medir. El reporte dice cuántos son.
- Dos personas con permisos distintos pueden ver curvas distintas.
- Si alguien deja un ticket en curso toda la noche, esa noche cuenta. Registrar el tiempo lo corrige.
