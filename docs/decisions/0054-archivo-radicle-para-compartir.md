# 0054. El archivo .radicle para compartir agentes, skills y prompts

Fecha: 2026-12-23 · Estado: aceptada · RAD-183 · usa la carpeta del agente de la ADR 0052

## Contexto

Hoy un skill, un prompt o un agente viven en una sola instancia. Para pasárselo a otro equipo hay que copiar archivo por archivo.

Ya existe casi todo lo que hace falta:

- La ADR 0052 exporta un agente como carpeta ICM, con `agent.json` "para que otra instancia los importe".
- Las versiones de skill y de prompt ya pasan por Por aprobar (ADR 0049): una persona las aprueba antes de que un agente las cargue.

Falta un archivo que lleve todo junto, que se pueda revisar antes de importarlo y que nunca cargue secretos.

## Decisión

- **D1. Un zip con extensión `.radicle`.** Lleva `manifest.json` en la raíz y los archivos tal cual, sin transformarlos:

  | Qué comparte | Archivos | Nombre |
  |---|---|---|
  | Un skill | `skills/<slug>/SKILL.md` y el resto de sus archivos | `<slug>.radicle` |
  | Un prompt | `prompt/PROMPT.md`, con sus datos arriba (frontmatter) | `<agente>-prompt-v<N>.radicle` |
  | Un agente | La carpeta de la ADR 0052 tal cual: `AGENTS.md`, `CONTEXT.md`, el prompt y sus versiones, sus skills aprobados, permisos, tareas, evaluaciones y `agent.json` | `<agente>.radicle` |

  Para el agente no hay un segundo serializador: el archivo usa `agent_folder.export_folder` y el importador lee `agent.json`.

- **D2. `manifest.json`.** Dice qué trae:

  ```json
  {
    "format": "radicle",
    "format_version": 1,
    "radicle_version": "0.2.0",
    "exported_at": "2026-12-23T18:00:00+00:00",
    "kind": "skill",
    "name": "Importar Jira",
    "version": 3,
    "contents": [
      {"kind": "skill", "ref": "import-jira", "name": "Importar Jira", "version": 3,
       "status": "approved", "description": "...", "when_to_use": "..."}
    ]
  }
  ```

  - `kind` es `agent`, `skill` o `prompt`; `name` y `version` son los de lo que se comparte. La versión de un agente es la de su prompt en uso.
  - `contents` tiene una entrada por cosa que se crea o se actualiza al importar. Un agente trae la suya, la de su prompt y una por cada skill aprobado.
  - `ref` es la llave con la que la otra instancia lo encuentra: el handle del agente o el slug del skill.

- **D3. Nunca lleva secretos ni datos de tickets.**
  - No lleva tokens, llaves, emails de usuarios ni nada de un ticket. Los serializadores solo leen agentes, prompts y skills, y un test lo prueba con un token, emails y un ticket asignado al agente.
  - Si un archivo de un skill o un prompt parece un secreto (un token de Radicle, una llave privada, llaves de Anthropic, OpenAI, AWS o Google, tokens de GitHub o Slack), exportar falla y dice qué archivo lo tiene. Importar revisa lo mismo.

- **D4. Exportar.**
  - REST: `GET /api/v1/skills/{slug}/bundle`, `GET /api/v1/agents/{handle}/prompt/bundle` y `GET /api/v1/agents/{handle}/bundle`. El skill sale en su última versión aprobada (o la más nueva si no hay) y el prompt en la versión en uso (o la más nueva); `?version=N` elige otra.
  - UI: botón Compartir en la página del agente, del skill y en Prompts.
  - MCP: `export_bundle`, que regresa el archivo en base64.
  - Exporta cualquiera que haya iniciado sesión, igual que la carpeta del agente.

- **D5. Importar: todo entra a Por aprobar.**
  - `POST /api/v1/bundles/preview` dice qué trae y qué va a crear, actualizar o dejar igual, sin escribir nada. `POST /api/v1/bundles/import` lo hace. En la UI se arrastra el archivo a la app o se elige con un botón; en el MCP, `import_bundle`.
  - Un skill se busca por slug. Si no existe, se crea con su v1 en revisión. Si existe y una versión no rechazada tiene los mismos archivos, queda igual. Si la más nueva está en borrador o en revisión, se reemplazan sus archivos y queda en revisión; si no, nace una versión nueva en revisión. El nombre y la descripción de un skill que ya existe no cambian.
  - Un prompt va al agente con el mismo handle, o al que elijas. Si una versión aprobada o propuesta tiene el mismo texto, queda igual. Si la más nueva está propuesta, se reemplaza su texto; si no, se propone una versión nueva.
  - Un agente se busca por handle. Si no existe, se crea sin tokens, con su perfil y sus permisos del MCP. Si existe, se actualiza su perfil, pero sus permisos no cambian: se cambian a mano en su página. Se suman las tareas y los casos de evaluación que no tiene (por texto y por nombre), su prompt y sus skills siguen las reglas de arriba y los skills quedan asignados.
  - Importar dos veces el mismo archivo no duplica nada: la segunda vez todo queda igual.
  - Importar un agente es de un admin de la instancia, porque crea un agente o cambia uno. Un skill lo importa cualquiera; un prompt, quien puede proponerlo (un agente, solo el suyo). Nadie aprueba al importar: una persona lo hace en Por aprobar.

- **D6. Defensas al leer un archivo.**
  - El archivo pesa hasta 5 MB. Trae hasta 300 archivos, cada uno de hasta 1 MB, y en total hasta 10 MB ya descomprimidos. Cada archivo se lee con tope, así que un encabezado que miente no sirve para una bomba zip; un archivo que se infla más de 100 veces se rechaza.
  - Se rechazan rutas absolutas, con `..`, con `\`, con letra de unidad o con caracteres de control, los enlaces simbólicos, los archivos cifrados y los que no son texto UTF-8. Se ignoran `__MACOSX/` y los archivos ocultos.
  - Nada se escribe en disco: los archivos van de memoria a la base.

- **D7. Versiones del formato.** `format_version` sube solo si cambia algo que un importador viejo no entiende. Un archivo de una versión más nueva se rechaza con un mensaje que pide actualizar Radicle. `radicle_version` es informativo.

## Consecuencias

- Compartir un agente con otro equipo es mandar un archivo. Lo que llega espera a una persona en Por aprobar.
- Un agente importado no tiene tokens: un admin le crea uno en su página para conectarlo.
- Los permisos de un agente que ya existe no cambian por importar un archivo; si el archivo trae otros, se avisa.
- RAD-144 (export al harness de Claude Code) puede usar la misma carpeta; RAD-194 (paquetes de skills) puede instalar archivos `.radicle`.
