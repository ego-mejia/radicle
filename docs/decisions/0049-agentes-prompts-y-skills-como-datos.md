# 0049. Agentes, prompts y skills como datos

Fecha: 2026-12-20 · Estado: aceptada · RAD-98, RAD-145, RAD-144, RAD-150 · sigue la ADR 0047 (D5 a D8)

## Contexto

La spec de la UI (`docs/gumball-factory/ui.md`) pide la sección Agentes:

- la lista de agentes por departamento;
- la ficha de cada agente, con su prompt, sus permisos, sus tareas y sus tickets;
- Prompts con versiones y un eval set;
- Skills con versiones, pruebas y asignación por agente.

Un agente ya es un `User` con `kind = agent`. Sus permisos ya existen: `users.mcp_tools` (ADR 0031). Falta todo lo demás.

## Decisión

Todo vive en la app `docket`, igual que los usuarios y los agentes de hoy. La ADR 0034 sigue igual: `platform` no importa nada de esto.

- **Perfil del agente.** `agent_profiles`, una fila por agente, con departamento, rol, color y el resto de su ficha.
  - El departamento es texto libre por ahora. La lista agrupa por ese texto.
  - Los departamentos como entidad propia llegan con RAD-106.
- **Tareas fijas.** `agent_tasks`, con:
  - cuándo corre (texto libre, por ejemplo "Cada lunes, 9:00");
  - qué hace;
  - si está activa.

  La app guarda las tareas y las muestra. El Claude de cada quien las lee por MCP; no hay un scheduler en el servidor.
- **Prompts.** `agent_prompt_versions` lleva números consecutivos por agente y estos estados:
  - `proposed`: propuesta, espera decisión;
  - `approved`: aprobada;
  - `rejected`: rechazada.

  El prompt en uso es la última versión aprobada. Aprobar o rechazar lo hace una persona administradora; un agente nunca. El eval set vive en `prompt_eval_cases`. El resultado de cada caso con cada versión vive en `prompt_eval_results` y lo manda el Claude del usuario (D6).
- **Skills.** `skills` pertenece a la organización y puede llevar un proyecto como etiqueta. Cada versión va en `skill_versions`:
  - guarda sus archivos en JSONB: `SKILL.md`, scripts, referencias y casos;
  - pasa por `draft`, `in_review` y `approved` (o `rejected`);
  - guarda el último resultado de sus pruebas.

  `skill_assignments` dice qué agentes cargan cada skill. Un agente solo carga la última versión aprobada.
- **Por aprobar.** Las versiones de prompt propuestas y las de skill en revisión son elementos de Por aprobar, junto con las páginas de Docs en revisión.

## Consecuencias

- La ficha del agente no muestra costos (D8).
- Las pruebas no corren en el servidor (D6). La API solo recibe y guarda resultados.
- Si más adelante una organización tiene varios departamentos con director y presupuesto (RAD-106), el texto del perfil se migra a una llave foránea.
