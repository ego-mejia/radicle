# Gumball Factory: spec de la UI

Fecha: 2026-12-20 · Decisiones: ADR 0047 · Tickets: RAD-96 a RAD-148 y los nuevos de la ADR 0047

Describe las pantallas que el dueño aprobó en las maquetas (`assets/labs/`, fuera de git). Cada sección dice qué se ve, qué hace y qué tools de MCP hacen lo mismo. Si algo aquí choca con un ticket, gana este documento.

## Identidad

| Token | Valor |
|---|---|
| Nombre | Gumball Factory. Organización de ejemplo: Ego Machina |
| Primario | lima `#C6F432`, texto negro encima |
| Lima como texto | oscurecido hasta contraste 4.5:1 sobre el fondo |
| Fondos | tono frío, claro por defecto, con tema oscuro |
| Sidebar | tinta (oscura) en los dos temas |
| Esquinas | medianas |
| Títulos | Bricolage Grotesque 800 |
| Texto | Figtree |
| Gráficas | paleta Suave, validada en claro y oscuro |
| Agentes | 3D con acabado cel, el render real de Radi |
| Ícono | Radi como esfera cel, sin fondo, mirada al frente. En la app de Mac, sobre un cuadro blanco |

Todo sale de `src/styles/theme.ts` (ADR 0001). Ningún color suelto.

## Navegación

Barra lateral (opción A), de arriba a abajo:

1. Por aprobar, con el número pendiente.
2. Planeación.
3. Tickets.
4. Docs, con las páginas que esperan aprobación.
5. **Agentes:** Agentes, Skills (con versiones pendientes), Prompts (con propuestas) y Equipos y flujos.
6. **Proyectos:** uno por proyecto, con su letra.
7. **Vistas guardadas.**
8. Abajo: Radi y MCP, y la persona con su rol.

En móvil: barra inferior con Por aprobar, Planeación, Tickets y Más.

Radi no va en la barra lateral ni en la barra del teléfono: su chat se abre con su botón abajo a la derecha o con Hablar con Radi en ⌘K (RAD-185, pedido del dueño el 23 de diciembre de 2026).

## Por aprobar (home)

Bandeja (opción A). La lista va a la izquierda y el detalle a la derecha, con la evidencia: diff, archivos, pruebas y quién lo pide. Atajos: A aprueba, C pide cambios, J y K mueven entre elementos.

Tipos de elemento: gate de un flow, versión de skill, versión de prompt, página de Docs y acción que un agente pide por MCP. Cada uno trae su contexto. Aprobar desde aquí o desde el chat de Radi deja el mismo registro.

MCP: `list_approvals`, `approve_gate`, `approve_skill_version`, `approve_prompt_version`, `approve_publication` y `request_changes`.

## Radi

Chat dentro de la app (opción A). Es la única conversación: no hay canales ni mensajes directos.

- Radi responde con vistas dentro del chat: un ticket, un diagrama, la ficha de una skill o una tabla.
- Antes de crear, cambiar o aprobar algo, muestra una tarjeta de confirmación con lo que va a hacer.
- Lo mismo funciona en la terminal: Radi pide la misma confirmación como texto.

MCP: `show_view` y `show_chart` para las vistas; las acciones usan las tools de cada pantalla.

## Planeación

Roadmap, Milestones y Sprint como pestañas de una sola página. La página de un milestone muestra su avance, sus tickets y su pronóstico (`get_milestone_progress`).

Muestra todos los proyectos que ves (RAD-187). Arriba, Todos o uno o varios proyectos; lo elegido y la pestaña quedan en el link (`/planning?p=RAD,VG&tab=sprints`). Cada fila lleva la clave y el color de su proyecto. Quien no ve un proyecto no ve sus filas, ni pidiéndolo por su clave.

MCP: `get_planning`, `get_milestone_progress`.

## Tickets

Tablero, Flujo, Mapa y Línea, más Personalizar vista para guardar una vista propia.

El ticket abre en Etapas (opción A):

- arriba, las etapas del flow con la etapa actual marcada;
- la caja de aprobación, cuando la etapa tiene gate;
- los criterios de aceptación, los archivos y la conversación.

## Docs

- **Home: Biblioteca (opción B).** Todas las páginas de todos los espacios en una tabla, con filtros por espacio y estado. Se ordena por cambio reciente.
- **Espacio de un proyecto: Panel (opción B).** Tablero de salud del espacio: qué hay que aprobar, qué está desactualizado y quién escribe. Arriba lleva un selector para cambiar de proyecto.
- **Página:** estilo Manual (Figtree, claro). Bloques nuevos:
  - SVG en línea, saneado;
  - diagrama de secuencia desde texto, con vista previa mientras se edita;
  - gráfica de datos;
  - HTML aislado (ADR 0047 D12).
- Cada bloque tiene Resultado y Código. En modo edición, `/` abre el menú de bloques.

MCP: `list_spaces`, `insert_block`, `insert_chart`, `search_docs` y las tools de Folio que ya existen.

## Agentes

- **Lista:** los agentes en fila, en 3D, agrupados por departamento.
- **Ficha:** prompt, permisos, tareas y tickets. Nada de costos.
- **Equipos y flujos:** los equipos de agentes y sus flows. En el editor, un clic en una etapa la edita y un clic en un rombo pone o quita un gate.

## Skills

Una skill es una carpeta con `SKILL.md`, scripts en Python, referencias y casos de prueba. Pertenece a la organización y lleva el proyecto como etiqueta.

- **Catálogo:** tarjetas con su estado (borrador, por aprobar, aprobada), quién la usa y su proyecto.
- **Página: Ficha (opción B).** Se lee de arriba abajo:
  - cuándo se carga;
  - las instrucciones;
  - el código, plegado;
  - las pruebas, con su consola;
  - a qué agentes está asignada, con un interruptor por agente.
- **Pruebas:** el botón Probar pide al Claude del usuario que corra los casos por MCP. La consola muestra cada caso, y la app guarda el resultado con la versión.
- **Versión nueva:** entra a Por aprobar. Un agente solo carga versiones aprobadas.

MCP: `list_skills`, `get_skill`, `create_skill`, `update_skill_file`, `run_skill_test`, `approve_skill_version` y `assign_skill`.

## Prompts

Es el único lugar donde se habla directo con un agente. El prompt tiene versiones. El laboratorio compara dos versiones contra el eval set del agente, con los resultados que manda el Claude del usuario. Una versión propuesta entra a Por aprobar.

MCP: `get_prompt`, `propose_prompt_version`, `add_eval_case`, `run_prompt_eval` y `approve_prompt_version`.

## Radi y MCP

La carpeta `radi/` para el Claude del usuario y el catálogo de tools. Cada tool dice qué pantalla reemplaza.

## Fuera de esta versión

- Pantalla de costos y presupuestos (ADR 0047 D2).
- Chat entre personas y agentes, canales y threads (D1).
