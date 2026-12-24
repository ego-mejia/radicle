# 0061. Las olas de un milestone salen de sus dependencias

Fecha: 2026-12-23 · Estado: aceptada · RAD-214 · maquetas T1 y T2

## Contexto

En el chat, Claude dibujó el plan de un milestone en olas: qué va al mismo tiempo, qué espera y cuánto toma cada ticket. La vista gustó y no existía en la app. Tiene que mostrar datos reales, moverse a mano o por MCP, y verse igual en el chat y en Docs.

Radicle ya guarda qué ticket bloquea a cuál y las horas a mano. No guardaba cuánto toma un ticket con agentes, que en lo medido es mucho menos y no es proporcional a las horas.

## Decisión

- **La ola se calcula.** Un ticket va una ola después del último que lo bloquea dentro del mismo milestone. Los que no esperan a nadie van en la primera. Si los links hacen un círculo, se corta donde se cierra y todos quedan en alguna ola.
- **Se puede mover a mano.** `tickets.wave` guarda la ola a la que alguien movió el ticket; vacío significa que sigue sus dependencias. Los tickets que dependen de él se recorren solos. Al sacarlo del milestone se borra. Si queda antes o junto a uno que lo bloquea, la vista lo avisa y no lo impide.
- **Minutos con agentes, dos números:** lo probable (`agent_minutes`) y lo peor razonable (`agent_minutes_max`). Las horas a mano (`estimate_hours`) no cambian, porque los reportes y el pronóstico las usan.
- **Cuánto dura:** una ola dura lo que su ticket más largo, porque corren al mismo tiempo; el milestone dura la suma de sus olas. Sin minutos con agentes se muestran solo las horas a mano.
- **La ola en curso** es la más adelantada que tiene un ticket en curso o en revisión; si nadie ha empezado, la primera con trabajo pendiente. Antes era la primera que todavía tenía trabajo, y un ticket en espera de revisión hacía parecer que el equipo seguía en esa ola (cambio del 2026-12-24).
- **En el plugin de Orca con Radicle 0.1.0**, que no tiene `tickets.wave`, un tag `ola-3` o `wave-3` pone el ticket en esa ola.
- **Un solo dibujo.** El kit suma el bloque `waves` y las listas de barras aceptan `most`, la línea hasta el máximo. `GET /projects/{key}/milestones/{name}/waves` da los datos y los mismos datos como bloques; los usan la página del milestone, `get_milestone_waves` en el chat y el bloque `::waves` de Docs.
- **Permisos:** solo cuentan los tickets que puede ver quien pregunta. Uno restringido no aparece ni deja un hueco que lo delate.

## Consecuencias

- Dos personas con permisos distintos pueden ver olas distintas del mismo milestone.
- Mover un ticket es editarlo: pide permiso de editar, usa su versión y queda en su historial.
- Un bloque muestra hasta 20 olas y 60 tickets por ola; si hay más, dice cuántos faltan.
- Los minutos los escribe una persona o su Claude (ADR 0052). Desde la ADR 0069 Radicle también los calcula con los tickets cerrados y los propone.
