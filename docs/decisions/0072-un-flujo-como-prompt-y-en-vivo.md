# 0072. Un flujo sale como prompt, se ve avanzar en verde y se guarda como plantilla

Fecha: 2026-12-24 · Estado: aceptada · RAD-201 · sigue a las ADR 0052, 0055 y 0065 · cambia D2 de la ADR 0055

## Contexto

El editor ya arma un flujo y un ticket ya lo corre (ADR 0055 y 0065), pero había que saber qué tools pedirle a tu Claude. El avance se veía como lista dentro del ticket, no en el lienzo. Para repetir un flujo en otro proyecto había que volver a armarlo. La maqueta S pide las tres cosas.

## Decisión

**Copiar como prompt**

- Radicle escribe el texto en el servidor (`GET /api/v1/flows/{slug}/prompt?ticket=PA-4&lang=es`), en español o inglés: qué pide el ticket, los pasos en orden, quién hace cada uno, con qué skills, sus salidas y dónde parar a esperar a una persona. Sirve para Claude, Codex o cualquier agente con el MCP de Radicle. Radicle no llama a ningún modelo.
- El texto dice qué tools llamar, no copia los prompts ni las skills de los agentes: tu Claude los lee con `get_prompt` y `get_skill`, así siempre usa los aprobados.
- Si el ticket ya corre el flujo, el prompt pide seguir desde donde está. Si corre otro, responde 409 `flow_run_active`.
- El mismo texto sale como prompt del MCP (`run_flow`), para los clientes que los muestran.

**El lienzo en vivo**

- `/flows/<slug>?project=PA&ticket=PA-4` enseña el flujo con ese ticket: verde lo hecho y el camino que tomó, un anillo en el paso actual y ámbar donde espera a una persona. A un lado, lo que entregó cada paso. Pregunta cada 3 segundos mientras la corrida sigue.
- Al volver a un paso anterior, lo que iba después deja de estar en verde, porque se va a hacer otra vez. El historial conserva los dos intentos.
- La aprobación o la respuesta se da ahí mismo, con la misma pieza que Por aprobar.

**Cambios solo para un ticket**

- Al usar un flujo se puede cambiar el agente, las skills o las instrucciones de un paso, solo para ese ticket (`changes` en `start_flow` y en `POST /tickets/{key}/flow-runs`). La corrida guarda su propia copia de los pasos (`flow_runs.definition`, migración 0095); el flujo no cambia. Sin cambios la columna queda vacía y la corrida sigue la versión publicada.
- No se cambian los pasos, las conexiones ni las aprobaciones: para eso está el editor.

**Plantillas**

- Guardar como plantilla y Duplicar son lo mismo: `POST /api/v1/flows/{slug}/copy` y la tool `copy_flow` guardan los pasos con sus agentes y skills, en un proyecto o como plantilla de todos. Las plantillas de todos las siguen haciendo solo los admins de la instancia.
- La copia sale publicada si quien la hace es una persona que puede publicar ahí. Si no, queda como borrador. Un agente nunca publica.
- El ticket no se guarda: se elige al usarla.

**Quién aprueba (cambia D2 de la ADR 0055)**

- D2 decía que nadie decide sobre su propio paso. Pero tu Claude trabaja con tu token, así que sus pasos quedaban a tu nombre y no podías aprobarlos.
- Ahora una persona que entró a la app decide también sobre lo que su Claude entregó por ella. Con un token no: ni tu Claude ni un script se aprueban solos (403 `flow_gate_own_step`).

## Consecuencias

- El lienzo pregunta por HTTP. Si una instancia tiene muchas corridas abiertas en pantalla, convendría un canal que avise.
- Quien tenga tu contraseña o tu sesión puede aprobar por ti, igual que en el resto de Por aprobar.
- La corrida guarda una copia completa solo cuando hubo cambios, así que pesa poco.
- El lienzo por ticket (RAD-199) y los disparadores con su historial (RAD-197) usan esta misma página y la misma columna.
