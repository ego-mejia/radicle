# 0056. Los agentes que vienen con Radicle

Fecha: 2026-12-23 · Estado: aceptada · RAD-189 (RAD-190, RAD-191, RAD-192, RAD-195 y RAD-196) · sigue la ADR 0052

## Contexto

RAD-189 pide que una instalación nueva ya traiga agentes que leen los planes, los tickets y los milestones, sin que nadie los cree. Cada agente es un subticket: Rayo (RAD-190), Lupa (RAD-191), Pixel (RAD-192), Atlas (RAD-195) y Pluma (RAD-196).

El ticket dejaba una pregunta abierta: quién los corre, el runner (RAD-118) o el worker con el modelo de Radi. La ADR 0052 ya la contestó: ninguno de los dos. Radicle no llama a modelos ni corre agentes; un agente es una carpeta que el Claude o el Codex del dueño usa por MCP.

Faltaba decidir cómo llegan esos agentes a cada instancia, cómo se prenden y qué pueden hacer.

## Decisión

- **D1. Los corre tu Claude.** Quien trabaja como el agente es el Claude, el Codex o cualquier cliente MCP del dueño, con su propio modelo y su propia cuenta. Entra con un token del agente y lee su prompt, sus skills y sus tareas fijas con `get_prompt`, `get_skill` y `list_agent_tasks`, o abre la carpeta que exporta `export_agent`. Ni el runner (RAD-118, fuera de v0.2.0) ni el worker corren agentes. Las tareas fijas son texto que lee el cliente; el servidor no las programa.
- **D2. Un agente que viene con Radicle es un dato.** Vive en `backend/radicle/docket/builtin_agents/<clave>/`, con la misma forma que la carpeta que exporta la ADR 0052:
  - `agent.json`: `format` (`radicle-agent`), `format_version` (1) y `agent` con `handle`, `display_name`, `department`, `role`, `color`, `sprout` y `mcp_tools`; además `skills` (`slug`, `name`, y si quieres `description` y `when_to_use`), `tasks` (`trigger`, `action`, `enabled`) y `eval_cases` (`name`, `input`, `expected`). Los demás campos del export se ignoran.
  - `prompt/PROMPT.md`: el prompt. Si trae el encabezado `---` del export, se quita.
  - `skills/<slug>/`: los archivos de cada skill, con su `SKILL.md`.

  Agregar un agente es agregar una carpeta: no cambia código ni migraciones. Un test carga y valida todas las carpetas del catálogo.
- **D3. Llegan al arrancar, apagados.** Cada vez que la app arranca agrega los agentes del catálogo que falten, en una instalación nueva o en una que ya existía, con su perfil, su prompt, sus skills, sus tareas y sus casos de evaluación. Llegan apagados.
  - `agent_profiles.builtin` guarda la clave del catálogo (migración 0084).
  - Si el handle ya es de otra persona o agente, ese agente no se agrega y queda un aviso en el log.
  - Un agente que sale del catálogo no se borra: ya es un dato de la instancia.
  - El setup inicial cuenta solo personas, para que estos agentes no lo den por hecho. Si el usuario de macOS del dueño se llama igual que uno de ellos, la app de Mac le pone otro handle libre.
  - Si algo falla, la app arranca igual y lo intenta en el siguiente arranque.
- **D4. Prender y apagar.** Prendido quiere decir que el usuario del agente está activo. Un admin de instancia lo cambia con un clic en Agentes, que usa `PATCH /api/v1/users/{handle}` con `is_active`, como en Admin → Agentes. Apagado, sus tokens dejan de servir. Prenderlo no le da proyectos: como cualquier agente, lee los proyectos donde es miembro (Ajustes → Miembros), y su Claude entra con un token que se crea en Admin → Agentes.
- **D5. Solo leen, comentan y proponen.** Sus `mcp_tools` son una lista, nunca todas (`NULL`), y solo pueden tener:
  - cualquier tool que solo lee (ADR 0031);
  - `add_comment`;
  - las tools cuyo resultado espera a una persona: `propose_prompt_version`, `create_skill`, `update_skill_file`, `submit_skill_version`, `run_skill_test`, `run_prompt_eval`, `create_page`, `update_draft`, `submit_for_publication`, `propose_estimate` (ADR 0069), `save_rule` (ADR 0070), `propose_cleanup` (ADR 0077) y `save_report` (ADR 0079).

  Un admin les puede quitar tools pero no darles otras: `PATCH /users/{handle}` responde 422 `builtin_agent_tools` y dice cuáles sobran. Para un agente que cambie tickets, se crea uno propio.
- **D6. Lo que proponen entra a Por aprobar.** Nunca cambian solos lo que ya está en uso:
  - Sus prompts propuestos, sus skills en revisión y sus páginas de Docs esperan a una persona, como los de cualquier agente.
  - La primera versión del prompt y de cada skill llega aprobada, porque viene revisada con la versión de Radicle.
  - Si una versión nueva de Radicle trae otro prompt o otra skill, llegan como versión propuesta o en revisión. Un texto que la instancia ya tuvo, aprobado o rechazado, no se vuelve a proponer.
  - Los tipos de propuesta que todavía no existen los agrega el ticket de cada agente, como elementos de Por aprobar con su propia tool de proponer, y esa tool se suma a la lista de D5.

## Consecuencias

- RAD-190, RAD-191, RAD-192, RAD-195 y RAD-196 escriben su carpeta y nada más, salvo que necesiten un tipo de propuesta nuevo (D6).
- Una tarea fija o un caso de evaluación que se agrega al catálogo después no llega a un agente que ya existe; solo el prompt y las skills, como propuesta.
- El límite de D5 es el del MCP (ADR 0031). El token del agente también sirve en la API REST, donde mandan los permisos de su rol en el proyecto. Para que solo lea y comente también ahí, se agrega como Viewer y se le permite comentar en la matriz de permisos del proyecto.
- Un agente recién prendido no trae token: Radicle no guarda secretos que nadie pidió.
