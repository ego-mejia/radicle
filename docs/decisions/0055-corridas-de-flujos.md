# 0055. Corridas de flujos: qué se guarda y cómo avanzan

Fecha: 2026-12-23 · Estado: aceptada · RAD-114 · sigue a la ADR 0052 (D5) y a RAD-113 · D2 cambia con la ADR 0072: una persona aprueba en la app lo que entregó su Claude

## Contexto

RAD-113 dejó el flujo como dato: etapas con rol o agente, un gate (automático, agente o persona), aristas con `when`, puertos y `max_loops`. RAD-114 pide el motor, pero la ADR 0052 dice que Radicle no corre agentes: solo guarda las corridas y avanza cuando el cliente avisa por MCP. Faltaba decidir qué es un paso, cuándo aplica el gate y a quién se le asigna el ticket.

## Decisión

- **D1. Una corrida por ticket a la vez.** `flow_runs` guarda el ticket, la versión publicada que sigue, su estado (`active`, `done`, `cancelled`) y la etapa actual. `flow_steps` guarda cada paso en orden: la etapa, su estado, quién la hace, la salida que eligió, lo que entregó, las preguntas a una persona y quién decidió.
- **D2. El gate es la salida de la etapa.** Como dice `flow_graph`: al entregar (`finish_step`) un gate automático avanza en el acto; uno de agente espera a que otro agente lo revise; uno de persona espera en Por aprobar a que una persona lo apruebe. Nadie decide sobre su propio paso. Pedir cambios cierra el paso como `returned` y abre otro en la misma etapa para quien la hizo.
- **D3. La salida.** Con una sola salida, o con una salida sin `when`, `outcome` es opcional. Con varias, el agente manda el `when` o el puerto de la que toma. Si esa arista ya se tomó `max_loops` veces, Radicle la rechaza con 409 y pide otra salida o `ask_human`.
- **D4. A quién se asigna.** El agente de la etapa (`agent`) si es miembro del proyecto; si no, el primer agente miembro cuyo perfil tiene ese rol, por handle. Si no hay ninguno, el ticket queda sin asignar con un aviso en el paso. Nunca se asigna solo a una persona; una persona sí puede tomar un paso a mano.
- **D5. El estado del ticket no se mueve.** La corrida vive al lado del workflow del ticket. Mover el ticket sigue siendo `transition_ticket`. Cuando el workflow del ticket sea el del flujo (`flow_workflow`), se podrá enlazar.
- **D6. Eventos.** Cada paso listo, cada espera y cada fin salen por el outbox (`docket.flow_*`): llegan como notificación al agente o a las personas que deciden, y como eventos públicos `flow.step_ready`, `flow.step_waiting` y `flow.run_finished` a webhooks, chat y reglas. Un ticket restringido no sale de Radicle.

## Consecuencias

- RAD-99 y RAD-100 siguen abiertos: aquí solo se usa su parte mínima (la regla de D4 y Por aprobar para los pasos de flujo). El campo aprobador y `GET /me/approvals` quedan para RAD-100.
- El editor visual (RAD-115) y copiar como prompt (RAD-201) leen las corridas por la API.
