# 0052. Radicle no llama a modelos ni corre agentes

Fecha: 2026-12-23 · Estado: aceptada · RAD-205, RAD-213, RAD-114, RAD-203 · amplía la ADR 0049 y quita el proveedor de IA de Folio 0.3

## Contexto

Desde la ADR 0049 un agente ya es un conjunto de datos: su perfil, su prompt con versiones, sus skills, sus permisos (`users.mcp_tools`, ADR 0031) y sus tareas fijas. El Claude de cada quien los lee por MCP y hace el trabajo.

Pero Radicle todavía llama a un proveedor de IA en varios lugares. La instancia guarda un proveedor (Anthropic, OpenAI u Ollama) con su llave cifrada en `platform/services/ai.py`, y lo usan:

- Radi en modo LLM (`docket/services/assistant/llm.py`);
- el chat de Docs y sus respuestas con fuentes;
- resumir, reescribir y sugerir los datos al publicar, en el editor;
- el glosario;
- los embeddings de la búsqueda de Docs.

Además, varios tickets suponen que Radicle corre agentes o cobra por ellos:

- el runner (RAD-118 a RAD-122);
- el gateway y los costos (RAD-123 a RAD-128 y RAD-133);
- Radi en Claude Code sin ventana (RAD-60);
- el orquestador y Radi CEO (RAD-63 y RAD-137).

El 23 de diciembre de 2026 el dueño decidió que Radicle nunca usa APIs de modelos ni corre agentes.

## Decisión

- **D1. Sin llamadas a modelos.** Radicle no guarda llaves de proveedores de IA ni llama APIs de modelos de lenguaje. La configuración de IA de la instancia se quita en RAD-213.
- **D2. Un agente es una carpeta.** Radicle crea y guarda la estructura del agente al estilo ICM ([icm-architect](https://github.com/RinDig/icm-architect)):
  - `AGENTS.md` como entrada, con quién es y dónde está cada cosa;
  - `CONTEXT.md` con lo que lee, lo que hace y quién lo revisa;
  - el prompt en uso y todas sus versiones;
  - cada skill asignado, con su última versión aprobada;
  - sus permisos y sus tareas fijas;
  - sus casos de evaluación;
  - `agent.json`, con los mismos datos para que otra instancia los importe.

  Se exporta con `GET /api/v1/agents/{handle}/folder` (los archivos en JSON), con `GET /api/v1/agents/{handle}/folder.zip` y con la tool del MCP `export_agent`. Importar llega con el archivo `.radicle` (RAD-183).
- **D3. Quien trabaja es el cliente.** Claude, Codex o cualquier cliente MCP abre esa carpeta, o la lee por MCP con `get_prompt`, `get_skill` y `list_agent_tasks`, y hace el trabajo con su propio modelo y su propia cuenta. Radicle no sabe cuánto cuesta y no lo cobra.
- **D4. Lo que hoy usa un proveedor (RAD-213).**
  - Radi deja el modo LLM. Se queda con su guía, sus respuestas fijas y sus recorridos, sin modelo.
  - El chat de Docs, resumir, reescribir, sugerir al publicar y el glosario pasan a ser prompts del MCP. Radicle entrega el texto y las instrucciones; el cliente escribe la respuesta y la guarda con las tools de siempre.
- **D5. Los flujos solo se registran (RAD-114).** El motor guarda las corridas y el estado de cada paso. Avanza cuando el cliente avisa por MCP con `start_step`, `finish_step` y `ask_human`. Los disparadores por horario o por evento (RAD-197) solo dejan una tarea pendiente para el agente conectado.
- **D6. Un modelo local sí se permite (RAD-203).** Un modelo de embeddings que corre en la misma máquina que Radicle no es un proveedor: no saca los datos de la máquina, no pide llave y no escribe texto. Se descarga aparte, no va dentro del `.dmg`.
- **D7. Tickets que cambian.**
  - El runner, el gateway, los costos, Radi sin ventana, el orquestador y Radi CEO (RAD-118 a RAD-128, RAD-133, RAD-60, RAD-63 y RAD-137) quedan fuera. Cuando toque se cierran como no se hará o se reescriben con esta ADR.
  - Los agentes que vienen con Radicle (RAD-189) son carpetas: los corre tu Claude, no Radicle.
  - Los textos de Atlas, Pluma y los flujos (RAD-195, RAD-196 y RAD-201) dicen que tu Claude hace el trabajo y no hablan de costos.

## Consecuencias

- Radicle funciona igual sin internet y sin cuentas de proveedores. No hay costos de IA que mostrar, como ya pedía la D8 de la ADR 0047.
- Lo que antes la app respondía sola, como el chat de Docs o resumir una página, ahora necesita un cliente MCP conectado.
- Una instancia con un proveedor configurado lo pierde al pasar a v0.2.0. RAD-213 decide cómo se borra la llave guardada.
- La búsqueda de Docs deja de depender de los embeddings del proveedor y usa el modelo local (RAD-203).
- Exportar un agente nunca incluye secretos: ni sus tokens ni llaves de nadie.
