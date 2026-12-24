# 0065. El editor de flujos dibuja el flujo, lo guarda solo y lo comparte con tu Claude

Fecha: 2026-12-23 · Estado: aceptada · RAD-115 · sigue la maqueta S y las ADR 0052 y 0055

## Contexto

Un flujo ya era un dato con versiones (RAD-113) y ya corría sobre un ticket (RAD-114), pero solo se escribía como JSON o por MCP. La maqueta S pide armarlo como en n8n o Langflow, y pedirle cambios a tu Claude mientras lo ves.

## Decisión

- **D1. Lienzo propio, sin dependencia nueva.** `components/canvas` mueve, acerca, ajusta y pinta el minimapa. No sabe de flujos, así que lo reusan el canvas de tickets (RAD-199) y el de skills (RAD-208). Los nodos son HTML y se usan con teclado y lector de pantalla.
- **D2. Todos los bloques son etapas.** Paso, Revisión, Aprobación, Condición y Repetir crean la misma etapa con otra puerta u otras salidas. No hay un tipo nuevo en la definición, y lo que arma la paleta es lo mismo que arma `create_flow`.
- **D3. El borrador se guarda solo; publicar es aparte.** Se guarda al momento de cada cambio mientras el servidor lo aceptaría. Si falta algo se queda en la pantalla, dice qué falta y avisa antes de salir. Editar una versión publicada empieza un borrador nuevo.
- **D4. Nadie pisa el cambio de otro.** Guardar manda desde qué copia partió (`since`), y el servidor contesta 409 si alguien más lo cambió. La página lee el flujo cada pocos segundos: sin cambios propios entra lo de afuera y se puede deshacer; si cambiaron los dos, la persona elige cuál se queda.
- **D5. Escribirle al flujo es un prompt.** La caja arma el texto para tu Claude, que lo aplica por MCP y aparece en el lienzo. Radicle no llama a ningún modelo (ADR 0052).
- **D6. La revisión de la página ayuda, no decide.** Repite las reglas del servidor en el idioma de la persona. `flow_graph.check` tiene la última palabra.

## Consecuencias

- Una plantilla se ve desde un proyecto, pero se cambia en la copia de ese proyecto.
- Una salida con nombre que no lleva a ningún paso se puede guardar, pero no publicar desde el editor: el agente que la eligiera no tendría a dónde seguir. Por MCP el servidor todavía la acepta.
- Los disparadores, las corridas en vivo, copiar el flujo como prompt y guardar plantillas llegan con RAD-197 y RAD-201.
