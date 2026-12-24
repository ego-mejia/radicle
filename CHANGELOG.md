# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Unreleased]

### Added

- Paquetes de skills (ADR 0066, RAD-194): **Skills › Paquetes** ofrece 11 repositorios públicos de GitHub con 212 skills. Se instala el paquete completo o las skills que elijas, se prende o apaga cada una y se dice qué agentes la cargan. Se bajan solo al instalar, en el commit que revisó SkillSpector y comparando cada archivo con su hash; lo de riesgo alto llega apagado. **Buscar cambios** manda lo nuevo a Por aprobar, una versión por skill, y desinstalar quita el paquete completo. Por aprobar enseña ahora los cambios de todos los archivos de una skill, no solo de `SKILL.md`. MCP: `list_skill_packs`, `install_skill_pack`, `update_skill_pack`, `uninstall_skill_pack` y `allow_skill` (155 tools en total, migración 0089).
- Editor de flujos (ADR 0065, RAD-115): **Agentes › Flujos** lista los flujos de cada proyecto y sus plantillas, y cada uno se arma en un lienzo como en n8n. Arrastras o das clic en Paso, Revisión, Aprobación, Condición y Repetir; conectas las salidas; y escribes agente, skills e instrucciones dentro del nodo. El borrador se guarda solo, dice qué le falta, se publica y se prueba con un ticket. La caja **Escribirle al flujo** arma el prompt para tu Claude, y lo que él cambia por MCP aparece en el lienzo. API: `since` en `POST /api/v1/flows/{slug}/versions` responde 409 si alguien más cambió el flujo.
- Tabla de proyectos en Planeación (ADR 0064, RAD-188): una fila por proyecto con responsable, inicio, fin, avance, estado y siguiente milestone. Se guarda con un nombre junto con sus proyectos, columnas, estados y las fechas que escribas; se comparte con personas y grupos, para ver o editar, y con un link público de solo lectura que se revoca cuando quieras. Cada quien ve solo las filas de sus proyectos, y el link solo muestra los que administra quien lo creó. Se baja en CSV o como imagen. MCP: `list_planning_views`, `get_planning_table`, `save_planning_view` y `share_planning_view` (150 tools en total). Migración 0088.
- Buscar por significado con el Ollama de tu computadora (ADR 0063, RAD-216): en **Folio › Admin › Modelos para buscar** se prende, apagado por defecto, y corre Qwen3 Embedding 4B o EmbeddingGemma. Radicle solo le pide embeddings, solo acepta direcciones de esta computadora y nunca descarga un modelo ahí: si falta, da el comando para copiar. Si Ollama está cerrado la búsqueda sigue por palabras, y los docs publicados mientras tanto se ponen al día solos. API: `PUT /api/v1/admin/embeddings/ollama`.
- Olas y carga de un milestone (ADR 0061, RAD-214): cada milestone tiene su página, con sus tickets en olas según qué bloquea a qué, la ola en curso, cuánto toma cada una y la carga por ticket, en barras o en tabla. Un ticket se mueve de ola arrastrando, con su menú o por MCP, y puede volver a seguir sus dependencias. Los tickets guardan sus minutos con agentes, probable y máximo. La misma vista sale en el chat con `get_milestone_waves` y en páginas de Docs con `::waves{project=PA milestone="V1"}`.
- Libreta del developer (ADR 0058, RAD-166): una página de Pendientes y otra de Cerrado por persona, que solo ve su dueño. Le dices a tu Claude qué tienes pendiente y lo guarda por MCP con fecha, links, etiquetas y fotos; "¿dónde me quedé?" da el resumen del día en el chat y en la app. Desde una entrada se valida, se pospone o se empieza creando su ticket.
- Portadas de Docs (ADR 0060, RAD-186): el espacio y cada página eligen un color, un degradado, una imagen de la galería, una propia o una foto de Unsplash con el crédito del autor (se enciende con su llave en Admin › Integraciones). Sin portada, la tarjeta y la página quedan limpias. MCP: `list_covers` y `set_cover`.
- Corridas de flujos (ADR 0055, RAD-114): un ticket corre la versión publicada de un flujo y Radicle guarda cada paso; nunca corre al agente. Tu Claude lo mueve por MCP con `start_flow`, `get_flow_run`, `start_step`, `finish_step`, `ask_human`, `review_step` y `cancel_flow_run` (88 tools en total). Al entregar una etapa se toma la salida que dijo el agente (su condición o su puerto), se respeta `max_loops` y se aplica el gate: automático abre la siguiente etapa y se la asigna al agente de su rol, nunca a una persona; de agente espera la revisión de otro agente; de persona espera en Por aprobar, igual que las preguntas de un agente. Cada etapa lista, cada espera y cada fin salen por el outbox: avisan al agente o a los admins del proyecto y llegan a webhooks, chat y reglas como `flow.step_ready`, `flow.step_waiting` y `flow.run_finished`. API: `GET` y `POST /tickets/{key}/flow-runs`, `POST /tickets/{key}/flow-run/` con `start-step`, `finish-step`, `ask`, `answer`, `decide` y `cancel`, y `GET /flow-approvals`. El ticket muestra su corrida, solo de lectura (migración 0079).
- Agentes que vienen con Radicle (ADR 0056, RAD-189): cada carpeta de `backend/radicle/docket/builtin_agents/` es un agente, con la forma de la carpeta que exporta `export_agent`. Al arrancar, una instalación nueva o una que ya existía recibe los que le faltan, apagados, con su prompt y sus skills aprobados, sus tareas fijas y sus casos de prueba (migración 0084). Se prenden y apagan con un switch en Agentes. Solo leen, comentan y proponen: `PATCH /users/{handle}` no les da otras tools (422 `builtin_agent_tools`) y `GET /agents` dice `builtin`. Un prompt o una skill nuevos en otra versión de Radicle llegan a Por aprobar. Los corre tu Claude, no Radicle. El setup inicial cuenta solo personas, y la app de Mac le da al dueño un handle libre si un agente ya tiene el suyo.
- Archivo `.radicle` para compartir un agente (con su prompt y sus skills), un skill o un prompt con otra instancia (ADR 0054): un zip con `manifest.json` y los archivos tal cual. Botón Compartir en la página del agente, del skill y en Prompts; Importar .radicle en Agentes y en Skills, o soltar el archivo en la app, muestra qué trae y qué crea o actualiza, y todo entra a Por aprobar. Importar dos veces no duplica. REST: `GET /api/v1/agents/{handle}/bundle`, `GET /api/v1/agents/{handle}/prompt/bundle`, `GET /api/v1/skills/{slug}/bundle`, `POST /api/v1/bundles/preview` y `POST /api/v1/bundles/import`; MCP: `export_bundle` e `import_bundle`. Nunca lleva tokens, llaves, emails ni datos de tickets; el lector rechaza bombas zip, rutas que salen del archivo y archivos de más de 5 MB. En la app de Mac, soltar archivos en la ventana ya llega a la app (RAD-183).
- Un agente se exporta como carpeta ICM (ADR 0052: Radicle nunca llama a modelos ni corre agentes; Claude, Codex o cualquier cliente MCP hace el trabajo). `GET /api/v1/agents/{handle}/folder` la lista archivo por archivo, `GET /api/v1/agents/{handle}/folder.zip` la baja como zip y la tool del MCP `export_agent` la entrega: `AGENTS.md`, `CONTEXT.md`, el prompt aprobado con todas sus versiones, las skills aprobadas, permisos, tareas fijas, el set de evaluación y `agent.json`. Nunca incluye un token (RAD-205).
- La app de Mac se descarga de GitHub: la versión v0.1.0 trae `Radicle_0.1.0_aarch64.dmg` y el README (inglés y español) explica cómo abrirla aunque todavía no esté firmada por Apple. El README estrena el logo nuevo y capturas de la UI actual, hechas con datos de prueba (RAD-180).
- La app de Mac abre sin iniciar sesión (ADR 0051): cada arranque hace una llave que solo conoce la ventana, y `GET /api/v1/desktop/enter` abre la sesión del dueño. La primera vez crea al dueño con tu usuario de macOS, sin contraseña ni email. La contraseña es opcional: quien no tiene una la pone sin escribir una anterior, y la app de Mac nunca pide la actual. `/me` dice `has_password` y `desktop`, y el menú de perfil no muestra Cerrar sesión en la Mac.
- `radicle reset-password <usuario o email>`: una contraseña nueva para quien olvidó la suya en un servidor; cierra sus sesiones.
- Radi brinca en la pantalla de arranque de la app de Mac, con el arte de brote; si no arranca, se ve caído. Con movimiento reducido queda quieto.
- Agentes con brote (ADR 0050): cada agente se dibuja como Radi, en plano, con su color y su propio brote (dos hojas, rayo, pixeles, lupa, pluma o abanico). Su rol sugiere uno y un admin lo cambia en la página del agente (migración 0074). Radi usa el mismo arte y suma el guiño. Tool del MCP `update_agent_profile` (68 en total).
- Ícono nuevo: Radi brotando sobre un cuadro lima, en la app de Mac, el favicon, los íconos del teléfono y el logo.
- Portada de Docs sencilla: los proyectos en tarjetas y una tabla con los docs que cambiaron al último (página, proyecto, estado y cuándo). `GET /folio/nodes` devuelve el estado de cada doc.
- Agentes, skills y prompts (ADR 0049): página de Agentes con todos en una fila, y por agente sus tickets, su prompt con versiones, sus permisos del MCP y sus tareas fijas. Catálogo de skills (`SKILL.md` con archivos, borradores, revisión, pruebas y asignación por agente). Laboratorio de prompts que compara la versión propuesta con la que está en uso y guarda casos de prueba con el puntaje de cada versión (migración 0072).
- **Por aprobar** es la página de inicio (ADR 0047, D3): una bandeja para prompts, skills y páginas de Docs, con el cambio línea por línea y los atajos <kbd>j</kbd>, <kbd>k</kbd>, <kbd>a</kbd> y <kbd>c</kbd>. El login, el SSO, el logo y la app de Mac abren ahí.
- Sidebar completo: Por aprobar, Radi, Planeación, Tickets y Docs, el grupo Agentes (Agentes, Skills, Prompts) con contadores, proyectos y vistas guardadas. En el teléfono, una barra abajo.
- MCP: 15 tools nuevas en los grupos *Agentes y prompts* y *Skills* (67 en total).
- Crear un proyecto con sus áreas (color e ícono) en un solo paso, y un aviso que lleva a crearlos cuando quieres un ticket y no hay proyecto o área.
- App de Mac (RAD-68, ADR 0048): `desktop/scripts/build-mac.sh` arma `Gumball Factory.app` y su `.dmg` con un shell de Tauri, el servidor congelado con PyInstaller y PostgreSQL 16 con pgvector incluido. Corre todo local, con los datos en `~/Library/Application Support/Gumball Factory/`, y la versión con Docker no cambia.
- La UI de Gumball Factory queda decidida en la ADR 0047 y en `docs/gumball-factory/ui.md`.

### Removed

- Las funciones que llamaban a un modelo de lenguaje (RAD-213, ADR 0057): el proveedor de IA de Admin con su llave, Radi con LLM, el chat de Docs con sus preguntas sin respuesta, la IA del editor (resumir, reescribir y sugerir al publicar), la tool `ask_docs` y `/radicle ask`. Tu Claude hace lo mismo por MCP con cinco prompts nuevos en `/mcp/folio`: `ask_your_docs`, `summarize_page`, `rewrite_page`, `review_before_publishing` y `build_glossary`.
- API: se van `/admin/ai`, `/admin/assistant`, `/folio/ai/*`, `/folio/chat/*` y `/folio/admin/chat/unanswered`, y los campos `mode`, `notice` y `autoplay` de Radi, `ai_enabled` de los spaces y `unanswered` de la analítica. Las variables `RADICLE_ASSISTANT_*` se ignoran.
- La migración 0083 borra la llave guardada, las llamadas registradas y las conversaciones del chat. Volver atrás recrea las tablas vacías. Los vectores que hizo el proveedor se borran: elige un modelo local en Docs → Admin → Modelos para buscar para buscar por significado.

### Changed

- Iniciar sesión acepta el usuario además del email.
- La app de Mac abre y cierra más rápido (ADR 0051): conserva su puerto al reabrir, así que no se pierde la sesión; corre las migraciones solo cuando la actualización trae nuevas; arranca el worker cuando la app ya responde; cerrar la ventana la oculta y el ícono del Dock la regresa al instante; ⌘Q cierra todo en 1,3 s (antes 6,3 s) porque el stream de notificaciones ya no detiene el apagado.
- El proyecto se llama Radicle otra vez, también por dentro (ADR 0050): el paquete `radicle`, el comando `radicle`, las variables `RADICLE_*` (las `GUMBALL_FACTORY_*` se siguen leyendo con un aviso en el log), las cookies (la sesión abierta no se pierde), los servidores MCP `radicle` y `radicle-folio` y `Radicle.app`. La app de Mac mueve sola tus datos de `Gumball Factory` a `Radicle` y conserva su base. Los webhooks siguen mandando también los headers `Gumball-Factory-*`. Migración 0073.
- La app dice Tickets y Docs (nunca Docket ni Folio) y tiene un solo sidebar oscuro; ya no hay switch de apps. Identidad de Gumball Factory: tonos fríos, Bricolage y Figtree. Los spaces de Docs tienen encabezado claro con un selector de space y un panel de salud.
- El proyecto se llama Gumball Factory (ADR 0046). Cambian el paquete `gumball_factory`, el comando `gumball-factory`, las variables `GUMBALL_FACTORY_*` (las `RADICLE_*` se siguen leyendo con un aviso en el log), las cookies (la sesión abierta no se pierde), los servidores MCP `gumball-factory` y `gumball-factory-folio` con recursos `gumball-factory://`, los headers `Gumball-Factory-*` de los webhooks (los `Radicle-*` se siguen mandando) y los defaults de base, imagen y volumen. Los tokens siguen empezando con `rdc_`.

### Added

- Folio con navegación nueva (RAD-57): sidebar fijo como el de Docket con el switch de suite en el mismo lugar, cada space abre en su portada (hero con búsqueda, participantes y secciones, y bento), secciones configurables de Specs, Decisiones de arquitectura, Guías y Documentación, tablas con filtros que escalan (proyecto → feature), modo Administrar del space, ruta y anterior/siguiente al leer, y Radi en Folio con citas y sugerencias.
- Folio fase 5 (integraciones externas): páginas públicas con link revocable, exportar a PDF, Word, HTML y Markdown, importar desde Confluence, Notion, Word y Markdown con dry run, Slack y Teams (avisos por space, `/radicle search` y `/radicle ask`, vista previa de links), webhooks firmados, reglas de automatización, plugins con bloques para el editor, calendarios por space con milestones de Docket y feed iCal, y analytics con búsquedas sin resultados y el audit de Folio.
- Folio fase 4 (Docket + IA): smart links de tickets con estado en vivo, tabla de tickets por RQL, crear un ticket desde una selección o un action item, panel Docs en los tickets y milestones de Docket, build spec a tickets con checklist y bloque de avance en vivo, ligas de docs a proyectos, milestones y áreas, chat de los docs con citas a la sección exacta, IA en el editor (resumir, reescribir, sugerir metadata) con glosario, y prompts del MCP para agentes que escriben desde un codebase.
- Folio fase 3 (contenido rico): templates de página y de space (con "Equipo de ingeniería" incluido), editor de la home en un grid de 12 columnas, bloque Visual en sandbox, diagramas Mermaid, gráficas, timeline, comparación, fórmulas KaTeX, lista por label, whiteboards de Excalidraw en tiempo real, databases con vistas de tabla, tarjetas y tablero, y embeds con vista previa de links.
- Folio fase 2 (colaboración): avisos in-app y por email con preferencias, edición en tiempo real con carets y punteros con nombre, comentarios al pie e inline anclados al texto, menciones, reacciones, seguir, favoritos, compartir, action items con Mis tareas, live docs con snapshots, mover, copiar y archivar páginas, dueño y estados con vencimiento, recientes y el feed Para ti.

### Changed

- Radi gira la cabeza: sus ojos y su brillo van sobre una esfera y se proyectan con perspectiva, así que el ojo lejano se achica al mirar de lado (técnica del Bible Strong avatar lab).
- El parser, la gramática y las fechas de RQL viven en `platform/query`, compartidos por Docket y Folio.
- Screenshots del README actualizados (logo con el switch de suite, tarjetas con área y milestone) y nuevos de Folio.
- El logo es Radi: su cuadro verde con sus ojos.
- El CI de GitHub Actions queda en pausa (solo manual); los checks se corren local antes de cada push.
- Board con look de Jira, columna **In Review** en el board Main y carriles plegables con **Collapse all**.
- List: botón **Filter**, **Group by**, filtros guardados en menú y subtickets desplegables bajo su padre.
- Members: buscador para agregar personas, agentes o grupos y cambiar su rol.
- Licencia AGPL-3.0-only confirmada y archivo `LICENSE` agregado.
- Los datos de demo (`scripts/seed.py`) ahora son en inglés.

### Fixed

- Radicle ya no se queda cargando con seis pestañas abiertas o tras varias recargas seguidas: cada página guardaba una conexión de notificaciones y el navegador solo permite seis por sitio. Ahora la tiene solo la pestaña que ves, que se pone al día al volver a ella.
- El día empieza a tu medianoche: la web guarda tu zona horaria (`timezone` en `GET` y `PATCH /me`) y la app de Mac usa la del sistema, así que la libreta, los reportes y las búsquedas por fecha ya no dan por atrasado lo que vence hoy cuando en UTC ya es mañana. Los tickets que vencen hoy tampoco salen vencidos por la tarde, y las fechas de Docs dicen tu día.
- El .dmg de la app de Mac ya no lleva rutas de la máquina donde se compiló (y con ellas el usuario de macOS): Postgres se compila con un prefijo neutro, Rust remapea las rutas de sus dependencias, no se copian los `__pycache__` de las migraciones y el `_sysconfigdata` del Python de uv va con la ruta reemplazada. `build-mac.sh` falla si queda `$HOME` dentro de la app (RAD-180).
- Las páginas dicen que Radicle no responde, con Reintentar, cuando el servidor o su base de datos no contestan, en vez de decir que el proyecto o el ticket no existe o de mostrar una pantalla de error en blanco (RAD-179).
- Si Postgres se apaga con la app de Mac abierta, la app lo vuelve a levantar sola en unos segundos, y también al worker; si quedó colgado algún proceso del Postgres anterior, lo cierra antes de arrancar. Mientras tanto la API responde 503 `database_unavailable` con `Retry-After` en vez de 500 (RAD-179).
- El modo noche ya no se cambia a modo día al pasar de Docs a Tickets: el botón de tema guarda tu elección en tus preferencias, y la pantalla principal ya no aplica el tema viejo al montarse.
- La app de Mac ya no se cae al abrir una actualización que trae migraciones: Alembic importaba SQLAlchemy al mismo tiempo que el hilo que carga la API, y el import se rompía. Ahora la API termina de cargar antes de migrar.
- Docs: el menú `/` abre después de signos de puntuación y desde el botón +, y no abre dentro de links ni de código.
- Folio: el diálogo Escribir se cierra al abrir la página nueva.
- Folio: importar el mismo export a otro space ya no actualiza las páginas del primero; el PDF de un doc en español sale en español; el botón Exportar de la lectura ya no se encoge; las reglas de ejemplo salen una vez; Slack muestra las negritas de `/radicle`; los bloques de plugins reciben el idioma de quien lee; crear tickets desde un doc arranca en su proyecto de Docket; el panel Docs de un ticket lista cada doc una vez.
- Folio: las respuestas del chat se guardan (antes se perdían y dejaban una conexión abierta), también si el lector se va en cuanto llegan; los tickets que crea Folio salen en el idioma del doc; la propuesta de reescritura de la IA ya no tapa los botones de comentar y crear ticket; las tareas del editor alinean su texto con la casilla; el menú ⋯ de la página muestra su icono.
- Folio: un whiteboard o una database sin elegir ya no impiden guardar el borrador en el editor en tiempo real; el iframe de un visual ya no se pinta blanco en modo oscuro y se encoge a su contenido; la vista y la columna default de una database se traducen.
- Folio: una tarea que te asignas tú mismo ya no te avisa (y los avisos de tareas dicen quién la asignó); los tipos de aviso en Perfil se traducen.

- Folio: la barra superior tapaba la barra del editor; portada vacía en las páginas; preguntas sin todas sus palabras no encontraban nada; fragmentos de búsqueda con marcas de Markdown; Editar visible pese a una restricción de edición; el tag de tipo no se veía en modo oscuro.
- E2E de etapas 1 y 3: el arrastre de tarjetas y el carril de área vuelven a pasar con los botones de área y milestone en las tarjetas.
- Board: soltar una tarjeta en Done la cierra como Done sin pedir resolución.
- My tickets y List: el encabezado de la tabla ya no se desfasa de las filas.
- Boards: un ticket en In Review o QA Verified se puede regresar al primer estado (nuevas transiciones *Back to To Do*, *Back to Reported* y *Back to New* en el template default y sus proyectos ligados), y soltar una tarjeta rápido ya no se ignora.
- Timeline: los tickets con una sola fecha se dibujan como barra, no como punto.
- CI: versión de pnpm, llave secreta para exportar el OpenAPI y conteo de archivos generados en `PR size`.
- Board: la tarjeta soltada se queda donde la sueltas (ya no regresa animada a su columna) y se puede mover de In Progress a In Review.
- Radi con modelos nuevos de OpenAI (`gpt-6.1-sol`): usa la Responses API.
- La gráfica de barras horizontal (Open by area) mostraba solo una etiqueta de cada dos.

### Added

- Folio 3.5, whiteboards: Excalidraw dibujado entre varios en tiempo real (Yjs) con presencia y punteros con nombre, exportar PNG y SVG, el texto en la búsqueda y el bloque `whiteboard` en páginas; E2E con dos personas dibujando a la vez (`e2e/suite-folio3-whiteboard.spec.ts`).
- Folio 3.6, databases: columnas tipadas, vistas de tabla, tarjetas y tablero con filtros y orden en el servidor, edición en línea, el bloque `databaseView` en páginas y las tools `query_database` y `add_database_rows`.
- Folio fase 1, la suite de documentación: spaces con árbol y blog, editor TipTap a pantalla completa con menú `/`, publicación con metadata obligatoria y versiones inmutables con diff y restaurar, roles globales, permisos por space y restricciones por página, envíos de agentes con cola de aprobación, búsqueda híbrida (texto en español e inglés y semántica con pgvector), RQL de docs, home bento, lectura revista y modo enfoque, y 12 tools en `/mcp/folio`.
- Folio fase 2 (en curso): bus de eventos con avisos en la app (SSE) y por email (SMTP), preferencias por tipo y canal; archivar, copiar y mover páginas entre spaces; estados In review, Verified y Outdated con vencimiento por space y aviso al dueño; transferir dueño; seguir, favoritos, reacciones y recientes.
- Folio: edición en tiempo real con Yjs (carets, presencia y punteros con nombre, ediciones de agentes con su etiqueta) y live docs siempre editables con snapshots cada 10 minutos, restaurar y las tools `create_live_doc` y `append_to_live_doc`; E2E con tres personas escribiendo a la vez (`e2e/suite-folio2-live.spec.ts`).
- Los límites de tools MCP por agente aplican a todas las apps, con los grupos "Folio: leer docs" y "Folio: escribir docs".
- E2E de Folio fase 1 (`e2e/suite-folio1.spec.ts`).
- Folio fase 0: el backend se parte en `platform`, `docket` y `folio` sin cambiar Docket; autorización genérica con un proveedor por app; `audit_log.app`; proveedor de IA para chat y embeddings (Admin → Settings → AI provider, con prueba de conexión); switch de suite en el logo con `g d` / `g f`; Folio en `/folio` con roles globales (Admin → Global roles), `/api/v1/folio` y `/mcp/folio` con `whoami`.
- Áreas con icono: se elige de un set de iconos SVG y se pinta con el color del área; se ve en tarjetas, carriles y timeline.
- Tarjetas del board con área, milestone y número de subtickets (campos de tarjeta `area`, `milestone` y `children`, prendidos en todos los boards); el área y el milestone se cambian desde la tarjeta.
- Crear ticket: pegar o soltar imágenes y archivos en la descripción; se suben al crear el ticket.
- MCP: tools `create_area`, `update_area`, `create_milestone` y `update_milestone` para que un agente cree, edite, archive y cierre áreas y milestones (solo admins del proyecto).
- Agentes: crear un agente (LLM o worker) desde Users y elegir con checks qué tools del MCP puede usar; el servidor MCP esconde y rechaza las demás. `GET /api/v1/mcp/tools` describe el catálogo.
- Radi, el asistente: bolita verde que sigue el cursor, chat con la guía de uso o con un LLM (Anthropic, OpenAI o compatible) configurable en la app o por `RADICLE_ASSISTANT_*`, y recorridos en pantalla que abren páginas, iluminan campos y los explican.
- Celebración de milestone: al cerrar el último ticket salen confeti, Radi y las métricas, con imagen para compartir en LinkedIn; endpoint `GET /projects/{key}/milestones/{name}/recap`.
- Destello al mover una tarjeta en el board, más brillante al llegar a Done.
- Editar nombre y descripción de proyectos; token nuevo de agente en un diálogo.
- README en inglés con guía de cada función, screenshots y diagramas; `README.es.md`; `CONTRIBUTING.md`; plantillas de PR e issues; check `PR size` (rama `tipo/descripcion`, menos de 500 líneas y 100 archivos).
- 1.1: base del monorepo, Docker Compose, CI, setup inicial, login con sesión y CSRF, usuarios, agentes, tokens personales y de agente, errores RFC 9457, pantalla de estado con tema lima e idiomas inglés y español.
- 1.2: proyectos con key, workflows default sembrados, miembros con rol, áreas y milestones, permisos por rol con 404 para no miembros.
- 1.3: tickets Task, Bug y Draft con campos fijos, checklist, menciones, colaboradores, ticket padre, versionado optimista, soft delete e historial inmutable.
- 1.4: transiciones por tipo con resolutions obligatorias en Done, cierre anticipado, reabrir, cambio de tipo y errores con las transiciones válidas.
- 1.5: links entre tickets con su inverso y aviso de bloqueado, comentarios markdown con menciones y reacciones.
- 1.6: lenguaje de queries RQL con full-text en inglés y español, errores con posición, autocompletado y seed de 10,000 tickets.
- 1.7: servidor MCP en `/mcp` con 19 tools, guía de RQL como recurso y autenticación por token de agente.
- 4.7: E2E de la etapa 4 (formulario público → Buzón → seguimiento, permisos, restringidos). Fixed: celdas de la matriz de impacto, calificaciones seguidas que chocaban por versión, slug default de keys de dos letras.
- 4.6: audit log inmutable con 39 acciones, antes y después, visor con filtros, CSV y retención configurable.
- 4.5: SSO con OpenID Connect (Authlib, PKCE), alta por dominio, liga por email verificado, sync de grupos y password apagable con salida de emergencia.
- 4.4: formulario público sin cuenta con ALTCHA, anti-spam, adjuntos y página de seguimiento; `RADICLE_SECRET_KEY` obligatoria para cifrar secretos.
- 4.3: Buzón con origen, clasificación, impacto y esfuerzo, matriz, triage, aprobar y convertir en el mismo ticket, duplicados con votos y tools MCP.
- 4.2: tickets restringidos con niveles de seguridad por proyecto y un único filtro de visibilidad en búsqueda, boards, reportes, dashboards, adjuntos y MCP.
- 4.1: grupos, rol efectivo por grupo y matriz de permisos por proyecto con una sola función de autorización en API, MCP y UI.
- 3.7: dashboards con diez widgets, visibilidad privada, de proyecto o de instancia, datos con los permisos de quien ve, modo edición con drag y resize, y un Resumen por proyecto.
- 3.5 y 3.6: reportes agile y generales con gráficas, tabla, CSV y tools MCP `get_report` y `get_milestone_progress`; pronóstico en milestones.
- 3.4: timeline (Gantt) con milestones, pronóstico, drag de fechas, dependencias en rojo y tickets sin fechas; `start_date` editable.
- 3.3: Scrum con sprints, backlog con capacidad, compromiso al iniciar, cierre con traspaso y reporte guardado; RQL `sprint` y `start`; tools MCP de sprints.
- 3.2: varios boards por proyecto con origen RQL, columnas por estado o categoría, WIP suave o duro, swimlanes, quick filters, campos de tarjeta y pantalla de configuración.
- 3.1: periodos de estado por ticket reconstruidos del historial y mantenidos en vivo, snapshots diarios y comandos de backfill.
- 2.8: filtros guardados y `filter =` en RQL, ranking manual con drag, `next_ticket` atómico para agentes, preferencias, atajos de teclado y paleta ⌘K.
- 2.7: clonar con opciones, mover entre proyectos con alias de la key vieja, edición masiva con dry run y jobs con progreso.
- 2.6: votos 🙋, worklogs, estimado original y restante automático o manual, RQL de tiempo y votos, tools MCP de tiempo.
- 2.5: adjuntos en disco o S3 con detección por contenido, EXIF borrado, reducción de imágenes, variantes, URLs firmadas, pegar y arrastrar en la UI y tools MCP.
- 2.4: screens por tipo y operación con esquema de formulario en API, MCP y UI; campos obligatorios y de solo lectura validados igual en todos los canales.
- 2.3: reglas de transición (conditions, validators y post-functions del catálogo), política de bloqueo avisar o impedir con forzado para admins.
- 2.2: templates con propagación a proyectos ligados por el worker, mapeo de estados borrados, desligar, guardar proyecto como template y editor de workflows con diagrama.
- 2.1: worker de jobs en segundo plano (Procrastinate, servicio `worker`), campos custom de 7 tipos por proyecto con RQL `cf.<key>`, en API, MCP y UI.
- 1.8: UI web completa: board con drag and drop, lista con RQL, detalle de ticket, settings, admin, perfil, tema lima claro y oscuro, inglés y español.
