# Progreso

Estado de cada entregable. Se actualiza al cerrar cada uno.

## Etapa 1: Core + MCP

| # | Entregable | Estado |
| --- | --- | --- |
| 1.1 | Base, auth y usuarios | Aceptado |
| 1.2 | Proyectos, miembros, áreas y milestones | Listo |
| 1.3 | Tickets e historial | Listo |
| 1.4 | Workflows y transiciones | Listo |
| 1.5 | Links, comentarios y reacciones | Listo |
| 1.6 | RQL y búsqueda | Listo |
| 1.7 | Servidor MCP | Listo |
| 1.8 | UI web | Listo |

### 1.1 Base, auth y usuarios

**Qué se hizo**

- Monorepo `backend/` (FastAPI, SQLAlchemy async, Alembic) y `frontend/` (React 18, Vite, styled-components, i18n en/es, tema lima claro y oscuro).
- Migración `0001`: `users`, `api_tokens`, `sessions` con extensiones `citext` y `pg_trgm`.
- `/health`, `/api/v1/health`, `/api/v1/version`, `/api/v1/setup/status`, `/api/v1/setup`.
- Login con email y password (argon2id), sesión en cookie HttpOnly de 14 días deslizantes, CSRF, rate limit de 10 intentos por minuto por IP, logout.
- `/me` (GET, PATCH), tokens personales `/me/tokens`.
- Admin de instancia: `/users`, `/agents`, `/users/{handle}`, tokens de agente.
- Tokens `rdc_` + 40 base62, guardados como sha256, mostrados una sola vez; revocables y con expiración opcional.
- Errores RFC 9457 en toda la API.
- Dockerfile multi-stage (SPA + API en una imagen), `docker-compose.yml` con `app` y `db`, migraciones al arrancar.
- CI: lint, tipos, tests con cobertura, migraciones up/down/up, cliente OpenAPI al día, build de imagen y smoke.
- Pantalla temporal de estado en `/` (salud del servidor, setup pendiente, tema e idioma). La reemplaza la UI de 1.8.
- Decisiones: [0001](decisions/0001-frontend-styled-components.md), [0002](decisions/0002-cookies-secure-automatico.md), [0003](decisions/0003-csrf-y-endpoints-de-admin.md).

**Cómo verificarlo**

```bash
scripts/smoke.sh                       # levanta todo, hace setup, crea agente y usa su token
cd backend && uv run pytest --cov      # 109 tests contra Postgres real (requiere Docker)
cd frontend && pnpm check && pnpm build
```

A mano, con `docker compose up`:

```bash
curl -c jar -H 'Content-Type: application/json' localhost:8000/api/v1/setup \
  -d '{"handle":"monica","display_name":"Mónica","email":"monica@example.com","password":"cambia-esto"}'
CSRF=$(awk '$6=="radicle_csrf"{print $7}' jar)
curl -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  localhost:8000/api/v1/agents -d '{"handle":"agent-backend","display_name":"Backend agent"}'
curl -H "Authorization: Bearer rdc_..." localhost:8000/api/v1/me
```

**Cobertura al cerrar:** 93% total; `services/` entre 90% y 100%.



### 1.2 Proyectos, miembros, áreas y milestones

**Qué se hizo**

- Migración `0002`: `projects` (key inmutable por trigger), `project_members`, `areas`, `milestones`, `statuses`, `transitions` y los enums de rol, tipo, categoría, resolution y estado de milestone.
- Al crear un proyecto se siembran los workflows de Task, Bug y Draft del spec y el creador queda como admin.
- Endpoints de proyectos, archivar y desarchivar (solo lectura mientras está archivado), miembros (nunca sin admin), áreas (crear, editar, archivar y restaurar), milestones (crear, editar, cerrar, reabrir) y workflows.
- `/me` y el login regresan los proyectos con rol.
- Permisos en `services/access.py`, usados por todos los routers. Decisión: [0004](decisions/0004-admin-de-instancia-en-proyectos.md).
- El conteo por categoría de los milestones ya está en la respuesta; se llena con tickets reales en 1.3.

**Cómo verificarlo**

- `tests/integration/test_projects.py::test_acceptance_project_with_areas_and_milestone`: ProyectoA (PA) con Legal, Marketing, Backend, Frontend y V1.
- `tests/integration/test_project_permissions.py`: matriz de 10 acciones por 6 roles; viewer recibe 403 al editar y no miembro 404 en todo.

### 1.3 Tickets e historial

**Qué se hizo**

- Migración `0003`: `tickets` (con `search_vector` generado en inglés y español, índices GIN de tags, full-text y trigramas), `ticket_collaborators`, `mentions` y `ticket_events`.
- `ticket_events` es de solo inserción: un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE` aunque se haga desde SQL.
- CRUD de tickets con todos los campos fijos, áreas y milestones por nombre, personas por handle y padre por key. Errores con las opciones válidas (por ejemplo, "Valid areas: Legal, Marketing...").
- Numeración sin huecos ni duplicados con `UPDATE ... RETURNING` sobre `projects.ticket_seq`.
- Versionado optimista: `PATCH` exige `If-Match` o `expected_version`; si no coincide, 409 con el ticket actual.
- Un evento `field_changed` por campo con valor anterior y nuevo; `created`, `checklist_item_toggled`, `collaborator_added/removed`, `deleted`, `restored`.
- Checklist parseado de la descripción (ignora código, assignee por último `@handle`, `assignee_unknown`); `PATCH /checklist/{index}` reescribe solo esa línea.
- Menciones guardadas al crear o editar la descripción (fuera de código, sin contar emails).
- Soft delete y restore; los hijos pierden el padre con su evento.
- Rank con fractional indexing (máximo 4 caracteres tras 10,000 inserciones al final).
- Conteos reales por categoría en milestones y tickets abiertos por proyecto.

**Cómo verificarlo**

- `tests/integration/test_concurrency.py`: 50 creaciones en paralelo con commits reales dan PA-1 a PA-50.
- `tests/integration/test_history_integrity.py`: `UPDATE`, `DELETE` y `TRUNCATE` sobre el historial fallan.
- `tests/integration/test_tickets.py::test_patch_fields_and_history`: cada cambio con valor anterior y nuevo.
- `tests/integration/test_ticket_permissions.py`: matriz de 8 acciones por 6 roles.

### 1.4 Workflows y transiciones

**Qué se hizo**

- Motor de transiciones en `services/workflow_engine.py` (lógica pura, probada sin base de datos).
- `GET /tickets/{key}/transitions` con destino, categoría y resolutions permitidas.
- `POST /tickets/{key}/transitions` con `to_status`, `resolution` y opcionalmente `transition` cuando varias llegan al mismo destino (gana la que sale del estado actual sobre la de "cualquier estado").
- Transición inexistente: 409 con la lista de válidas en el mensaje y en `valid_transitions`. Done sin resolution o con una no permitida: 422 con `allowed_resolutions`. Una sola resolution permitida se pone sola (Draft Approve).
- Entrar a done llena `resolved_at`; salir limpia `resolution` y `resolved_at`.
- `POST /tickets/{key}/type`: estado inicial del nuevo workflow, limpia la resolution, pide `area` al pasar a Task o Bug sin área; eventos `type_changed`, `status_changed` y `field_changed` de área.
- Aviso `blocked` en transiciones a in_progress o done; se prueba en 1.5, cuando existen los links.

**Cómo verificarlo**

- `tests/integration/test_transitions.py::test_acceptance_task_lifecycle`: To Do a Done solo por Close con wont_do o duplicate, Complete pide resolution, Reopen la limpia.
- `tests/unit/test_workflow_engine.py`: 13 casos del motor.

### 1.5 Links, comentarios y reacciones

**Qué se hizo**

- Migración `0004`: `ticket_links`, `comments`, `comment_reactions` y la llave de `mentions.comment_id`.
- Links blocks, relates to, duplicates y clones; cada ticket los ve con su etiqueta (blocks / is blocked by, etc.). No se duplican en ningún sentido, ni hacia el mismo ticket. Evento `link_added` o `link_removed` en ambos tickets.
- `blocked` en el ticket y aviso `blocked` al moverlo a in_progress o done mientras un bloqueante no está en done.
- Comentarios markdown con menciones; editar solo el autor; borrar el autor o un admin del proyecto. Un comentario borrado queda como placeholder vacío y el historial registra `comment_deleted`. El historial guarda solo el id del comentario, no su texto.
- Reacciones con un emoji Unicode (incluye tonos de piel, secuencias ZWJ y banderas).
- Los tickets borrados desaparecen de los links.

**Cómo verificarlo**

- `tests/integration/test_links.py::test_acceptance_blocked_link_both_sides_and_warning`: PA-5 bloqueado por PA-4, etiqueta en ambos, aviso al mover PA-5.
- `tests/integration/test_comments.py::test_acceptance_comment_lifecycle`: comentar, reaccionar, editar, borrar y verlo en el historial.

### 1.6 RQL y búsqueda

**Qué se hizo**

- Gramática Lark (`query/grammar.lark`), árbol en `query/ast.py` (desde Folio 1.6 en `platform/query/`, compartidos con Folio), parser con errores que dicen posición, qué se encontró y qué se esperaba.
- Catálogo de 23 campos con operadores, IN y EMPTY (`query/fields.py`); sugerencias por distancia de edición ("Did you mean 'priority'?").
- Compilador a SQLAlchemy sin acceso a base de datos (`query/compiler.py`), probado comparando SQL generado.
- `GET /tickets?q=&limit=&cursor=` con filtro de permisos siempre aplicado (solo proyectos donde eres miembro, nunca tickets borrados), `total` y `warnings`.
- `GET /search/fields?project=PA`: campos, operadores, funciones, palabras clave y valores del proyecto (estados, áreas, milestones, handles, tags más usados).
- `scripts/seed.py --tickets 10000` crea un proyecto realista para medir y para demos.
- Decisión: [0005](decisions/0005-rql-cursor-y-semantica.md).

**Cómo verificarlo**

- `tests/integration/test_search.py::test_spec_examples`: los 7 ejemplos del spec regresan lo esperado.
- `tests/unit/test_rql_parser.py` (más de 60 casos) y `tests/unit/test_rql_compiler.py`: errores con posición.
- `tests/integration/test_performance.py` con 10,000 tickets: búsqueda p95 de 53 ms y board de 600 tickets en 122 ms (límites 300 ms y 1 s).

### 1.7 Servidor MCP

**Qué se hizo**

- SDK oficial `mcp` 2.x montado en la misma app en `/mcp` (Streamable HTTP, stateless, JSON).
- 19 tools con descripciones escritas para un LLM; cada una llama a la API REST en proceso con el token del agente, así comparten validaciones, permisos e historial.
- Respuestas compactas en listas (`compact`) y completas en `get_ticket` (con subtickets y últimos comentarios).
- Errores como tool errors con el mensaje accionable de la API, incluidas las transiciones válidas.
- Recursos `radicle://guide/rql` (generado del catálogo de campos) y `radicle://projects/{key}/schema`.
- `/mcp` rechaza con 401 conexiones sin token, con token desconocido o revocado.
- `scripts/smoke.sh` ahora hace `initialize`, `whoami` y `create_ticket` por MCP contra el contenedor.
- README con cómo conectar Claude Code, clientes JSON y `mcp-remote`. Decisión: [0006](decisions/0006-mcp-transporte-y-tools.md).

**Cómo verificarlo**

- `tests/mcp/test_agent_flow.py`: el agente hace `whoami`, `my_tickets`, `get_ticket`, mueve PA-4 a In Progress, marca el checklist, comenta, liga PA-4 bloqueando PA-5 y busca; el historial muestra cada evento con el agente como actor.
- `tests/mcp/test_tools.py`: éxito y error de cada tool, viewer sin permiso de crear, token revocado sin conexión.
- `scripts/smoke.sh` contra Docker.

### 1.8 UI web

**Qué se hizo**

- SPA en React 18 con TanStack Router y TanStack Query, styled-components con la paleta lima en claro y oscuro, inglés y español (`react-i18next`), organizada como vitaegap ([0001](decisions/0001-frontend-styled-components.md)).
- Pantallas: setup, login, proyectos, board, lista con RQL, detalle de ticket (página y panel lateral), milestones, settings (general, miembros, áreas, milestones y workflows en solo lectura), mis tickets, admin (usuarios, agentes y proyectos) y perfil.
- Board con columnas por categoría, tarjetas con key, tipo, prioridad, assignee (bot para agentes), tags, bloqueado y progreso del checklist; Drafts con borde punteado e ícono de semilla; drag and drop con dnd-kit que respeta las transiciones; filtros en la URL.
- Lista con barra RQL que autocompleta campos, operadores y valores y subraya el error en su posición; columnas ordenables que reescriben el `ORDER BY`; scroll infinito.
- Detalle: título editable, botón de estado con transiciones y resolutions, menú (cambiar tipo, copiar link, borrar), descripción con CodeMirror 6 y autocompletado de `@handle`, checklist clicable con avatares, campos editables en línea, subtickets, links agrupados, comentarios con reacciones e historial con diff de la descripción. Un 409 muestra "Alguien más cambió este ticket" y recarga sin perder lo escrito.
- Crear ticket en modal con "Más campos" y "Crear otro"; atajos `c` (crear) y `/` (buscar).
- Admin de agentes: el token se muestra una vez con botón copiar y los snippets de conexión MCP ya llenos.
- Estados vacíos con ilustraciones de plantas en línea delgada.
- Decisión: [0007](decisions/0007-ui-web.md).

**Cómo verificarlo**

```bash
cd frontend && pnpm check && pnpm build          # tipos, lint, formato y 15 tests de componentes
docker compose down -v && docker compose up -d --build
cd frontend && pnpm e2e                           # recorrido completo de la etapa en Playwright
```

El E2E cubre: setup, login, crear PA con 4 áreas y V1, crear Task, Bug y Draft (PA-1 a PA-3), mover en el board con drag and drop, comentar con mención, ligar "bloquea" y ver el aviso, buscar con RQL con error en posición, convertir Draft a Task y crear un agente copiando su token.

## Etapa 2: Configuración y trabajo diario

| # | Entregable | Estado |
| --- | --- | --- |
| 2.1 | Worker y campos custom | Listo |
| 2.2 | Templates y editor de workflows | Listo |
| 2.3 | Reglas de transición | Listo |
| 2.4 | Screens | Listo |
| 2.5 | Adjuntos | Listo |
| 2.6 | Votos y tiempo real invertido | Listo |
| 2.7 | Clonar, mover y bulk edit | Listo |
| 2.8 | Filtros, ranking, atajos y cmd+k | Listo |

### 2.1 Worker y campos custom

**Qué se hizo**

- Procrastinate como cola de jobs. Los jobs se encolan dentro de la transacción de la petición y el comando `radicle worker` los corre. Servicio `worker` en docker compose con la misma imagen. Decisión: [0008](decisions/0008-worker-y-cola-de-jobs.md).
- Tabla `jobs` con progreso y resultado, consultable en `GET /jobs/{id}` por quien lo inició.
- Migración `0005`: esquema de Procrastinate, `jobs`, `custom_field_definitions` y `tickets.custom_fields` (jsonb con índice GIN `jsonb_path_ops`).
- Campos custom por proyecto de 7 tipos (text, number, date, select, checkbox, user, url), restringibles por tipo de ticket y área. CRUD en `/projects/{key}/fields`; borrar archiva y conserva los valores. Decisión: [0009](decisions/0009-campos-custom.md).
- Los tickets aceptan `custom_fields` al crear y editar (solo cambian las keys enviadas; `null` limpia). Errores con las opciones válidas. Evento `custom_field_changed` en el historial.
- RQL `cf.<key>` con los operadores de cada tipo, autocompletado incluido.
- MCP: `create_ticket` y `update_ticket` aceptan `custom_fields`; `get_project` los lista.
- UI: pestaña Campos en Settings (crear, editar opciones con color, aplicar a tipos y áreas, archivar y restaurar) y campos editables en el panel del ticket, con "opción eliminada" cuando el valor ya no está entre las opciones.

**Cómo verificarlo**

- `tests/integration/test_custom_fields.py::test_acceptance_environment_select_on_bugs`: campo select "environment" en Bugs, se llena, se filtra con `cf.environment = prod` y un valor inválido da 422 con las opciones.
- `tests/integration/test_custom_fields.py`: validación por tipo, campo que no aplica, opción eliminada, archivar y restaurar, operadores RQL de cada tipo y permisos.
- `tests/integration/test_jobs.py`: el job encolado desaparece con un rollback y `queueing_lock` evita duplicados.
- `scripts/smoke.sh` comprueba que el contenedor `worker` está corriendo.

### 2.2 Templates y editor de workflows

**Qué se hizo**

- Migración `0006`: `templates`, `template_sync_runs`, `template_ref` en estados y transiciones, columnas de template y `blocked_policy` en proyectos, y el usuario `system`. Crea el template "Radicle default" con los workflows de la etapa 1 y liga a él los proyectos existentes. Decisión: [0010](decisions/0010-templates-y-propagacion.md).
- `/templates`: listar, crear, ver, editar (con `status_mappings`), archivar y restaurar; progreso de la propagación y reintento por proyecto.
- Proyectos: crear desde template (ligado o independiente), guardar como template, desligar, reemplazar un workflow (`PUT /projects/{key}/workflows/{type}`) y `blocked_policy` (`PUT /projects/{key}/settings`), estos dos solo en proyectos independientes. Editar campos, workflows o settings de un proyecto ligado regresa 409 con el nombre del template.
- Propagación en el worker por proyecto: agrega, renombra, reordena y quita estados y transiciones; agrega, actualiza y archiva campos custom; agrega áreas y tags. Los tickets de un estado borrado pasan al estado mapeado con evento `status_remapped` firmado por `system`.
- MCP: `get_project` incluye template, modo y política de bloqueo.
- UI: pestaña Templates en Admin; editor de template con pestañas General (nombre, áreas, tags, política), Workflows (estados con drag, matriz de transiciones, resolutions y diagrama Mermaid), Campos custom y Propagación (estado por proyecto con reintento). Diálogo de mapeo obligatorio al guardar con estados borrados. En el proyecto: banner "Ligado a Radicle default v1" con Desligar, editor de workflows si es independiente, campos en solo lectura si está ligado, "Guardar como template" y selector de template con vista previa al crear proyecto.

**Cómo verificarlo**

- `tests/integration/test_templates.py::test_acceptance_template_propagates_to_linked_projects_only`: "Producto digital" desde PA, PB ligado y PC desligado; agregar "Blocked" al template llega a PB y no a PC.
- `test_removing_a_status_needs_a_mapping_and_moves_tickets`: quitar In Review sin mapeo da 422 con los tickets afectados; con mapeo el ticket pasa a In Progress con `status_remapped` por `system`.
- `test_rename_reorder_and_fields_by_ref`, `test_failed_sync_does_not_stop_others_and_can_be_retried`, `test_independent_project_workflow_editor` y validaciones de configuración.
- `scripts/smoke.sh`: un cambio al template llega a un proyecto ligado a través del contenedor `worker`.

### 2.3 Reglas de transición

**Qué se hizo**

- Migración `0007`: `transition_rules` y `tickets.time_spent_minutes`.
- Catálogo completo del spec: conditions (`only_assignee`, `only_reporter`, `only_roles`, `only_user_kind`, `not_blocked`), validators (`checklist_complete`, `field_required`, `has_estimate`, `children_done`, `has_worklog`, `comment_required`) y post-functions (`assign_to_actor`, `unassign`, `set_field`, `clear_field`, `add_tag`, `remove_tag`, `add_comment`). Decisión: [0011](decisions/0011-reglas-de-transicion.md).
- Orden de ejecución: conditions, política de bloqueo, validators, cambio de estado, comentario y post-functions, todo en una transacción.
- Política de bloqueo `warn` o `enforce` con `force` para admins registrado en el historial.
- API: `include_unavailable` en las transiciones; `comment` y `force` al transicionar. MCP: `transition_ticket` acepta `comment` y `get_project` resume las reglas por transición.
- UI: panel de reglas por transición en el editor de workflows (template y proyecto independiente), contador de reglas en la matriz; al mover un ticket se ven las transiciones no disponibles con su motivo, se pide comentario cuando es obligatorio, los validators fallidos se listan exactos y un admin puede forzar un ticket bloqueado.

**Cómo verificarlo**

- `tests/integration/test_transition_rules.py::test_acceptance_checklist_complete_blocks_complete`: con `checklist_complete` en Complete, un ticket con dos items abiertos no pasa y el error los nombra.
- El mismo archivo prueba cada regla con caso que pasa y que falla, el orden de ejecución, el rollback de una post-function fallida, `warn` y `enforce` con `force`, y que las reglas viajan con el template.

### 2.4 Screens

**Qué se hizo**

- Migración `0008`: `screens` por proyecto, tipo de ticket y operación (create, edit o una transición).
- `GET` y `PUT /projects/{key}/screens` (editar solo en proyectos independientes) y `GET /projects/{key}/schema?type&operation&transition` con tipo, obligatorio y opciones de cada campo. Decisión: [0012](decisions/0012-screens.md).
- Validación en el servicio: obligatorios al crear, campos de solo lectura y obligatorios al editar, y campos de la screen al transicionar (se pueden mandar en `fields`). Mismo mensaje en UI, API y MCP.
- Las screens viajan en el template y se propagan a los proyectos ligados.
- MCP: tool `get_ticket_schema`; `transition_ticket` acepta `fields`.
- UI: crear ticket se arma con el esquema (obligatorios marcados con * y validados antes de enviar, opcionales en "Más campos"); el panel del ticket deja en solo lectura lo que no está en la screen de edición; al transicionar se piden los campos de su screen. Editor de screens en el template y en Settings del proyecto.

**Cómo verificarlo**

- `tests/integration/test_screens.py::test_acceptance_required_custom_field_same_in_api_and_mcp`: un Bug sin Environment falla en la API y en el MCP con el mismo mensaje.
- El mismo archivo prueba el esquema con y sin screen, solo lectura en edición, la screen de una transición, validaciones y propagación por template.
- `frontend/src/features/tickets/components/CreateTicketModal/CreateTicketModal.test.tsx`: el formulario sale del esquema y no envía sin los obligatorios.

### 2.5 Adjuntos

**Qué se hizo**

- Migración `0009`: `attachments`. Storage local (volumen compartido por app y worker) o S3 compatible. Decisión: [0013](decisions/0013-adjuntos.md).
- Subida multipart con límite `RADICLE_MAX_UPLOAD_MB` (413), tipo por contenido, EXIF borrado, orientación corregida y reducción a original, large, medium o small. Variantes `thumb` y `preview` hechas por el worker.
- `POST /attachments/{id}/resize` reduce una imagen ya subida (nunca la agranda) con evento `attachment_resized`; borrar por quien la subió o un admin. URLs firmadas de 5 minutos; en S3, redirección a URL prefirmada.
- `GET /tickets/{key}` incluye los adjuntos. MCP: `upload_attachment` (hasta 10 MB), `list_attachments` y `read_attachment` (texto hasta 200 KB).
- UI: sección Adjuntos con miniaturas, visor de imágenes con flechas, menú Reducir tamaño y borrar; subir con botón o arrastrando. En la descripción y los comentarios se puede pegar o arrastrar archivos, con barra de progreso; al pegar una imagen se elige el tamaño con el default preseleccionado. `![x](attachment:id)` se ve como imagen.

**Cómo verificarlo**

- `tests/integration/test_attachments.py::test_acceptance_screenshot_in_comment_resized_to_medium`: un screenshot en un comentario, preview hecho por el worker, reducido a mediano y su tamaño baja.
- El mismo archivo prueba presets exactos, EXIF, tipo por contenido, el 413, la expiración de la firma, permisos y borrado. `tests/integration/test_storage_s3.py` prueba S3 contra un servidor real.
- `frontend/src/features/tickets/components/UploadStatus/UploadStatus.test.tsx`: pegar una imagen pide tamaño y deja el markdown en el editor.

### 2.6 Votos y tiempo real invertido

**Qué se hizo**

- Migración `0010`: `ticket_votes`, `worklogs` y en tickets `original_estimate_hours`, `remaining_hours`, `remaining_mode` y `vote_count`. Decisión: [0014](decisions/0014-votos-y-tiempo.md).
- Votos 🙋: `PUT` y `DELETE /tickets/{key}/vote` y `GET /tickets/{key}/voters`; un voto por persona, sin notificaciones, los agentes no votan.
- Worklogs: registrar, listar, editar y borrar (propios o como admin); estimado original fijo, restante automático o manual. `log_minutes` al transicionar.
- RQL `votes`, `spent`, `remaining` y `original_estimate`, y `ORDER BY votes DESC`.
- MCP: `log_work` y `list_worklogs`; `transition_ticket` acepta `log_minutes`; `get_ticket` trae `vote_count` y el tiempo.
- UI: botón 🙋 con conteo y quién votó al pasar el cursor; columna Votos ordenable en la lista; barra estimado contra invertido que se pone en warning al pasar el original; restante editable con "volver a auto"; Registrar tiempo ("1h 30m"); pestaña Tiempo; tiempo opcional al mover un ticket.

**Cómo verificarlo**

- `tests/integration/test_votes_time.py::test_acceptance_agent_logs_two_hours`: el agente registra 2 h por MCP y el restante baja de 5 a 3.
- `test_votes_and_backlog_by_votes`: el backlog se ordena por votos. `tests/integration/test_concurrency.py::test_parallel_votes_keep_vote_count_exact`: 8 personas votando 3 veces a la vez dejan `vote_count = 8`.

### 2.7 Clonar, mover y bulk edit

**Qué se hizo**

- Migración `0011`: `ticket_key_aliases`. Decisión: [0015](decisions/0015-clonar-mover-bulk.md).
- `POST /tickets/{key}/clone` con proyecto destino, mapeo de áreas e `include` (descripción, estado del checklist, tags, campos custom, colaboradores, adjuntos, subtickets con su árbol). Link `clones` y evento `cloned_from`.
- `POST /tickets/{key}/move` (admin en origen, member en destino) con mapeo de áreas y estados, milestone y subtickets; la key vieja sigue resolviendo en API, MCP y UI.
- `POST /tickets/bulk` por keys o RQL, hasta 500 tickets, con `dry_run`; arriba de 100 corre como job con progreso en `GET /jobs/{id}` y resultado por ticket.
- MCP: `clone_ticket`, `move_ticket` y `bulk_update` (dry run por default).
- UI: Clonar y Mover en el menú del ticket con sus opciones y mapeos; la URL vieja redirige a la nueva; en la lista, checkbox por fila y barra de acciones (Editar campo, Tags, Mover estado, Asignar) con vista previa y progreso.

**Cómo verificarlo**

- `tests/integration/test_clone_move_bulk.py::test_acceptance_move_keeps_old_key`: PA-7 pasa a PB como PB-15 y `GET /tickets/PA-7` regresa PB-15 con `moved_from`.
- `test_acceptance_bulk_120_runs_as_job`: quitar #backlog y poner V1 a 120 tickets, con vista previa, corre como job y reporta por ticket.
- `frontend/src/features/list/components/BulkBar/BulkBar.test.tsx`: vista previa y aplicar.

### 2.8 Filtros, ranking, atajos y cmd+k

**Qué se hizo**

- Migración `0012`: `saved_filters` y `user_preferences`. Decisión: [0016](decisions/0016-filtros-ranking-atajos.md).
- Filtros guardados privados, de proyecto o de instancia (`/filters`), y `filter = "<nombre>"` en RQL, también anidados.
- Ranking manual `POST /tickets/{key}/rank` con evento `rank_changed` y rebalanceo por job.
- `POST /tickets/next` con `claim` atómico (`FOR UPDATE SKIP LOCKED`).
- Preferencias por persona `GET` y `PATCH /me/preferences`.
- MCP: `next_ticket`, `rank_ticket`, `list_filters`, `run_filter` y `save_filter`. Las tools quedaron en módulos por tema (`mcp/tools/`).
- UI: barra lateral de filtros en la lista (míos, del proyecto, de todos) y "Guardar"; arrastrar filas para reordenar cuando la lista va por rank, y soltar una tarjeta sobre otra en el board para ponerla arriba; atajos `c`, `/`, `⌘K`, `?`, `g p`, `g m`, `j`, `k`, `Enter`, `e`, `a`, `m`, `l`, `p` y `Esc` con ayuda en `?`; paleta de comandos con tickets, proyectos, filtros, acciones y recientes; preferencias de atajos, densidad, tema e idioma en el perfil.

**Cómo verificarlo**

- `tests/integration/test_filters_rank_next.py::test_acceptance_agent_claims_next_ticket`: el agente llama `next_ticket` con `claim=true` y queda asignado y en progreso el de más arriba.
- `tests/integration/test_concurrency.py::test_ten_agents_claim_different_tickets`: 10 agentes reclaman a la vez y reciben 10 tickets distintos.
- `frontend/e2e/stage2.spec.ts`, último paso: flujo diario solo con teclado.

## Etapa 2: aceptación

Los criterios de aceptación de la etapa se verifican así:

| Criterio | Dónde |
| --- | --- |
| Template "Producto digital" desde ProyectoA y ProyectoB a partir de él | E2E `template from PA reaches PB...`; `test_templates.py` |
| "Blocked" llega a ProyectoB en segundos y no a ProyectoC desligado | E2E (worker real); `test_acceptance_template_propagates_to_linked_projects_only` |
| Quitar un estado pide a dónde mandar sus tickets y los mueve con historial | `test_removing_a_status_needs_a_mapping_and_moves_tickets`; diálogo de mapeo |
| `checklist_complete` en Complete; el error dice qué falta | E2E; `test_acceptance_checklist_complete_blocks_complete` |
| Política enforce: un ticket bloqueado no pasa a In Progress | `test_blocked_policy_warn_and_enforce` |
| Un Bug exige Environment al crearse en UI, API y MCP | E2E; `test_acceptance_required_custom_field_same_in_api_and_mcp` |
| Pegar un screenshot, reducirlo a mediano y que baje su tamaño | E2E; `test_acceptance_screenshot_in_comment_resized_to_medium` |
| Votar con 🙋 y ordenar el backlog por votos | E2E; `test_votes_and_backlog_by_votes` |
| Un agente registra 2 h por MCP y la barra se actualiza | `test_acceptance_agent_logs_two_hours` |
| Mover PA-7 a ProyectoB y el link viejo sigue funcionando | E2E; `test_acceptance_move_keeps_old_key` |
| Quitar #backlog y poner V1 a 120 tickets con vista previa | `test_acceptance_bulk_120_runs_as_job`; E2E de bulk |
| `next_ticket` con `claim=true` | `test_acceptance_agent_claims_next_ticket` y la prueba de concurrencia |
| Flujo diario solo con teclado y `cmd+k` | E2E `daily work with the keyboard only` |

## Etapa 3: Planeación y visibilidad

| # | Entregable | Estado |
| --- | --- | --- |
| 3.1 | Periodos de estado y snapshots | Listo |
| 3.2 | Boards configurables | Listo |
| 3.3 | Scrum | Listo |
| 3.4 | Timeline | Listo |
| 3.5 | Reportes agile | Listo |
| 3.6 | Reportes generales | Listo |
| 3.7 | Dashboards | Listo |

### 3.1 Periodos de estado y snapshots

**Qué se hizo**

- Migración `0013`: `tickets.start_date`, `ticket_status_periods` (llenada desde `ticket_events` al migrar) y `daily_status_counts`. Decisión: [0017](decisions/0017-periodos-y-snapshots.md).
- Periodos mantenidos en la misma transacción de cada cambio de estado.
- Snapshot diario idempotente en el worker (cada hora recalcula ayer y hoy) y comandos `radicle backfill-periods` y `radicle backfill-snapshots --from AAAA-MM-DD`.

**Cómo verificarlo**

- `tests/integration/test_periods.py::test_backfill_rebuilds_exactly_the_live_periods`: con reapertura, cambio de tipo y movimiento de proyecto, el backfill da exactamente los periodos que se escribieron en vivo.
- `test_snapshot_is_idempotent_and_uses_the_time_zone`: dos snapshots del mismo día no duplican, y el corte del día sigue `RADICLE_TIMEZONE`.

### 3.2 Boards configurables

**Qué se hizo**

- Migración `0014`: `boards` y `board_quick_filters`; cada proyecto recibe un board Kanban "Main" con una columna por categoría y cuatro quick filters (Mis tickets, Solo bugs, #backlog, Bloqueados). Decisión: [0018](decisions/0018-boards-configurables.md).
- API `/projects/{key}/boards`, `/boards/{id}`, quick filters, `/boards/{id}/data` (agrupado por columna y carril, 50 por columna) y `/boards/{id}/move` (transición y rank juntos, WIP duro con forzado de admin).
- MCP: `list_boards` y `get_board`.
- UI: selector de boards, quick filters, carriles plegables con conteo, WIP en rojo al pasarse, campos de tarjeta elegibles y la pantalla `/p/{key}/boards/{id}` para configurar todo.

**Cómo verificarlo**

- `tests/integration/test_boards.py::test_acceptance_review_column_with_wip_3`: columna "Review" con In Review y QA Verified, WIP 3, en rojo con el cuarto.
- Mismo archivo: mover con una, varias y ninguna transición, WIP duro y forzado, cada swimlane, quick filters combinados y tickets no visibles.
- `test_performance.py` (marca `slow`): board de 500 tickets con swimlanes en menos de 1 s.

### 3.3 Scrum

**Qué se hizo**

- Migración `0015`: `sprints`, `sprint_tickets` y `sprint_commitments`, con un solo sprint activo por board y un ticket en a lo más un sprint abierto garantizados por índices. Decisión: [0019](decisions/0019-scrum.md).
- API de sprints (crear, editar según estado, borrar futuros, iniciar con compromiso, cerrar con traspaso, meter y sacar tickets, reporte) y `GET /boards/{id}/backlog`.
- RQL `sprint` (`active`, `future`, nombre, `IS EMPTY`) y `start`; `start_date` editable en API, MCP y UI.
- MCP: `list_sprints`, `get_sprint`, `add_to_sprint`, `remove_from_sprint`, `start_sprint`, `complete_sprint`.
- UI: pestaña Backlog con sprints arriba (capacidad, aviso de tickets sin estimar), backlog abajo, drag entre listas, selección múltiple, diálogos Iniciar y Cerrar sprint; el board Scrum muestra el sprint activo.

**Cómo verificarlo**

- `tests/integration/test_sprints.py::test_acceptance_full_sprint`: planear con capacidad, iniciar, agregar a mitad (cambio de alcance), cerrar mandando lo pendiente a #backlog; el reporte guardado no cambia después.
- Mismo archivo: máquina de estados, un solo activo, un ticket en un solo sprint abierto, traspaso al siguiente sprint, permisos, RQL `start` y `sprint`, snapshot por sprint y las tools del MCP.

### 3.4 Timeline

**Qué se hizo**

- `GET /projects/{key}/timeline` con grupos por milestone (objetivo y pronóstico) o área, tickets sin fechas aparte y dependencias Blocks con conflicto marcado. Decisión: [0020](decisions/0020-timeline.md).
- Pronóstico de milestone en `services/forecast.py` (lo reutiliza 3.6).
- UI `/p/{key}/timeline`: Gantt en SVG con zoom semana, mes y trimestre, línea de hoy, rombo de milestone y marcador de pronóstico, barras por categoría, drag de barra y bordes, panel "Sin fechas" con drag al timeline, flechas en rojo con conflicto, filas virtualizadas y barra RQL.
- Corrección en boards: un estado aparece solo en la primera columna que lo tiene, también cuando una columna toma la categoría completa.

**Cómo verificarlo**

- `tests/integration/test_timeline.py`: grupos, sin fechas, conflicto que se resuelve al mover fechas, historial de fechas y pronóstico "en riesgo"/"en tiempo"/"sin pronóstico".
- E2E `drag a bar on the timeline and see a dependency in red`.

### 3.5 y 3.6 Reportes

**Qué se hizo**

- `GET /reports/{type}` y `/reports/{type}.csv`: burndown, burnup, velocity, cumulative flow, control chart, sprint report, creados vs resueltos, distribución por campo, progreso de milestone con pronóstico y tiempo. Decisión: [0021](decisions/0021-reportes.md).
- Restante reconstruible por día: todo cambio de `remaining_hours` queda en el historial. Nueva variable `RADICLE_WORKDAYS`.
- MCP: `get_report` y `get_milestone_progress`.
- UI `/p/{key}/reports` con Recharts: lista de reportes, filtros comunes (board, sprint, milestone, área, rango), cifras clave, tabla plegable y Exportar CSV. Las tarjetas de milestones muestran el pronóstico y si está en tiempo o en riesgo.

**Cómo verificarlo**

- `tests/integration/test_reports.py`: un sprint sembrado con fechas controladas; cada reporte da los números calculados a mano (burndown ideal y real, burnup, sprint report, velocity, CSV, CFD, cycle time y percentiles, creados vs resueltos, distribución, pronóstico en tiempo y en riesgo, tiempo).
- `test_performance.py` (marca `slow`): CFD de un año con 10,000 tickets en menos de 1 s (unos 80 ms).
- E2E `the sprint report and burndown add up, and V1 has a forecast`.

### 3.7 Dashboards

**Qué se hizo**

- Migración `0016`: `dashboards` y `dashboard_widgets`; cada proyecto recibe su "Summary". Decisión: [0022](decisions/0022-dashboards.md).
- API `/dashboards`, `/dashboards/{id}`, widgets, `/projects/{key}/dashboard` y `/widgets/{id}/data` (datos con los permisos de quien ve).
- Diez widgets: resultados de filtro, conteo, distribución (barras o pastel), progreso de milestone, creados vs resueltos, burndown del sprint, cumulative flow, bloqueados, mis tickets y markdown.
- UI: `/dashboards`, `/d/{id}` con modo edición (catálogo, configuración, drag y resize), compartir, refresco cada 5 minutos, y la pestaña "Resumen" en cada proyecto.

**Cómo verificarlo**

- `tests/integration/test_dashboards.py::test_acceptance_v1_go_to_market`: el dashboard con progreso, bugs por área y bloqueados se comparte con el proyecto y un miembro lo ve con sus permisos (sin los bugs de otro proyecto).
- E2E `build "V1 Go to market" and share it with the project`.

### Aceptación de la etapa 3

| Criterio | Dónde |
| --- | --- |
| Columna "Review" con In Review y QA Verified, WIP 3, en rojo con el cuarto | E2E; `test_acceptance_review_column_with_wip_3` |
| Swimlanes por área y quick filter "Solo bugs" responden al instante | E2E; `test_swimlanes_and_quick_filters` |
| Planear un sprint con capacidad, iniciar, agregar a mitad y cerrar a #backlog | E2E; `test_acceptance_full_sprint` |
| El burndown y el sprint report cuadran con lo que pasó | `test_reports.py` con fechas controladas; E2E de reportes |
| Timeline con V1; arrastrar cambia fechas; dependencia imposible en rojo | E2E; `test_timeline.py` |
| Progreso de V1 con % y pronóstico; "en riesgo" si pasa la fecha | `test_milestone_forecast`, `test_general_reports` |
| Dashboard "V1 Go to market" compartido y visto con permisos propios | E2E; `test_acceptance_v1_go_to_market` |
| Un agente consulta `get_milestone_progress` y `get_sprint` por MCP | `test_mcp_reports`, `test_mcp_sprints` |
| Rendimiento: CFD de un año con 10,000 tickets < 1 s; board de 500 con swimlanes < 1 s | `test_performance.py` (marca `slow`) |

## Etapa 4: Buzón y control de acceso

| # | Entregable | Estado |
| --- | --- | --- |
| 4.1 | Grupos y permisos por rol | Listo |
| 4.2 | Tickets restringidos | Listo |
| 4.3 | Buzón interno | Listo |
| 4.4 | Formulario público | Listo |
| 4.5 | SSO | Listo |
| 4.6 | Audit log | Listo |
| 4.7 | MCP y UI de la etapa | Listo |

### 4.1 Grupos y permisos por rol

**Qué se hizo**

- Migración `0017`: `groups`, `group_members`, `project_group_roles` y `project_role_permissions`. Decisión: [0023](decisions/0023-grupos-y-permisos.md).
- `core/permissions.py`: catálogo, rol efectivo (directo o por grupo, el más alto) y `authorize()`, usado por todas las rutas y tools.
- API: `/groups` (admin de instancia), `/projects/{key}/group-roles`, `/projects/{key}/permissions` (leer, cambiar y restaurar defaults); `/me` y el detalle del proyecto traen los permisos efectivos.
- UI: pestaña Permisos con la matriz, grupos en Miembros con rol efectivo, Admin → Grupos; los botones se ocultan según los permisos.

**Cómo verificarlo**

- `tests/integration/test_permission_matrix.py`: cada permiso del catálogo para member y viewer, directo con default y por grupo con override (76 casos), más las tools del MCP con el permiso quitado; rol efectivo, acceso solo por grupo y pérdida inmediata al salir del grupo.

### 4.2 Tickets restringidos

**Qué se hizo**

- Migración `0018`: `security_levels`, `security_level_grants` y `tickets.security_level_id`. Decisión: [0024](decisions/0024-tickets-restringidos.md).
- `visible_tickets_clause(user)` como único filtro de visibilidad en todo el sistema; 404 para lo restringido; links y padre como "Ticket restringido"; historial sin keys ocultas.
- API de niveles (`/projects/{key}/security-levels`, `/security-levels/{id}`, `/grants`) y `security_level` en el ticket.
- UI: candado en el ticket (con permiso), banner de restringido, pestaña Niveles en Settings.

**Cómo verificarlo**

- `tests/integration/test_restricted.py`: recorre todas las rutas GET y las tools de lectura del MCP como un miembro fuera del nivel y falla si aparece el ticket; 404 por key, alias, comentario, adjunto y worklog; grants por grupo, admins y participantes; `next_ticket`, bulk y permiso `ticket.set_security`.

### 4.3 Buzón interno

**Qué se hizo**

- Migración `0019` con origen, clasificación, impacto, esfuerzo y conversión. Decisión: [0025](decisions/0025-buzon.md).
- `GET /projects/{key}/inbox` con pestañas, filtros y orden; `POST /tickets/{key}/inbox/approve`, `/discard` y `/duplicate`; RQL `origin`, `classification`, `impact`, `effort` y `converted`.
- MCP: `list_inbox`, `score_inbox_item`, `approve_inbox_item`, `discard_inbox_item`, `mark_inbox_duplicate`; `create_ticket` acepta `classification`.
- UI: pestaña Buzón con contador de nuevos, tabla con calificación en línea, matriz impacto por esfuerzo con drag, diálogos de aprobar, descartar y duplicado; en el ticket, datos del Buzón y badge "Vino del Buzón".

**Cómo verificarlo**

- `tests/integration/test_inbox.py`: clasificación obligatoria y origen por canal, pestañas, orden por puntaje y RQL, permiso `inbox.triage`, aprobar y convertir atómico conservando votos, comentarios y origen, descartar y duplicado con traspaso de votos sin repetir, y las tools del MCP.

### 4.4 Formulario público

**Qué se hizo**

- Migración `0020`: `inbox_settings`, `inbox_submissions`, `used_challenges` y el usuario de sistema `inbox`. Decisión: [0026](decisions/0026-formulario-publico.md).
- Página pública `/b/{slug}` (Jinja) con ALTCHA, honeypot, tiempo mínimo, rate limit, máximo de links, adjuntos (imágenes reducidas y PDF) y página de seguimiento `/b/{slug}/t/{code}`.
- `GET/PUT /projects/{key}/inbox-settings` y la pestaña Buzón en Settings con link para copiar.
- `RADICLE_SECRET_KEY` ahora es obligatoria y cifra secretos (AES-GCM).

**Cómo verificarlo**

- `tests/integration/test_public_form.py`: envío sin cuenta con captura que aparece en el Buzón con origen Usuario, seguimiento Recibido, Aceptado y Cerrado con nota y sin datos internos; ALTCHA inválido y reusado, honeypot, tiempo mínimo, links, rate limit del sexto envío, tipos y tamaños de archivos, email obligatorio, escape de HTML y markdown, secretos cifrados y rate limit del seguimiento.

### 4.5 SSO

**Qué se hizo**

- Migración `0021`: `sso_providers`, `instance_settings` e identidad SSO en `users`. Decisión: [0027](decisions/0027-sso.md).
- OIDC con Authlib y PKCE, varios proveedores, alta automática por dominio, liga por email verificado, sync de grupos mapeados, usuarios desactivados fuera y password apagable con salida de emergencia para el primer admin.
- API: `/auth/options`, `/auth/sso/{id}/login` y `/callback`, `/admin/sso-providers` (con Probar conexión) y `/admin/settings`.
- UI: un botón por proveedor en el login, Admin → SSO y Admin → Ajustes.

**Cómo verificarlo**

- `tests/integration/test_sso.py` (marca `slow`, Keycloak en testcontainers): login que crea la cuenta en el grupo mapeado, dominio rechazado, liga por email verificado, sync que agrega y quita solo los mapeados, usuario desactivado rechazado, password apagado con la salida del admin inicial y estado inválido.

### 4.6 Audit log

**Qué se hizo**

- Migración `0022`: `audit_log` con trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE`, y el rol `radicle_audit_retention` para la retención. Decisión: [0028](decisions/0028-audit-log.md).
- Catálogo de 39 acciones (usuarios, tokens, agentes, proyectos, miembros, grupos, permisos, niveles de seguridad, tickets, templates, workflows, Buzón, SSO y ajustes) registradas con antes y después, IP y user agent.
- API: `GET /audit` y `GET /audit.csv` con filtros por actor, acción, proyecto y fechas; admins de proyecto ven solo sus proyectos.
- Job diario `audit_retention` con `RADICLE_AUDIT_RETENTION_DAYS` (730).
- UI: Admin → Audit log y Configuración del proyecto → Audit log, con filtros, detalle antes/después y CSV.

**Cómo verificarlo**

- `tests/integration/test_audit.py`: cada acción del catálogo deja su entrada, filtros y CSV, admin de proyecto filtrado y member con 403, `UPDATE`/`DELETE`/`TRUNCATE` fallan, la retención borra solo lo vencido.

### 4.7 MCP y UI de la etapa

**Qué se hizo**

- Tools MCP del Buzón (`list_inbox`, `score_inbox_item`, `approve_inbox_item`, `discard_inbox_item`, `mark_inbox_duplicate`); el MCP queda con 48 tools que siguen la matriz de permisos y los niveles de seguridad.
- Pantallas: Settings → Permisos, Grupos con rol, Niveles de seguridad y Buzón; Admin → Grupos, SSO, Audit log y Ajustes; Buzón con tabla y matriz; login con SSO; página pública y seguimiento.
- Correcciones que salieron del E2E: la matriz de impacto acomodaba mal las celdas (las etiquetas de cuadrante ocupaban su lugar), calificar impacto y esfuerzo seguidos perdía uno por choque de versión (ahora se guardan en orden), y el slug default de un proyecto con key de dos letras no pasaba la validación (ahora 2 a 40 caracteres).

**Cómo verificarlo**

- E2E `frontend/e2e/stage4.spec.ts`: queja con screenshot desde un navegador sin sesión, aparece en el Buzón con origen Usuario, se califica y aparece en la matriz, se aprueba como Bug en Backend y el seguimiento dice Accepted; quitar `comment.create` a member esconde el botón de comentar; un ticket restringido no se ve ni se encuentra para otro member. Los 25 E2E de las etapas 1 a 4 pasan.

### Aceptación de la etapa 4

| Criterio | Dónde |
| --- | --- |
| Grupo equipo-legal en ProyectoA como member, sus integrantes trabajan sin agregarlos uno por uno | `test_group_only_members_see_the_project`, `test_effective_role_is_the_highest` |
| Quitar `ticket.transition` a member lo bloquea en UI, API y MCP | `test_permission` (matriz parametrizada), `test_mcp_follows_the_matrix`; E2E con `comment.create` |
| Nivel "Legal confidencial": nadie más lo ve, ni por key, links, reportes o MCP | `test_nothing_leaks_through_get_routes` (enumera todas las rutas GET), `test_mcp_tools_do_not_leak`, `test_next_ticket_bulk_and_aliases_skip_it`; E2E |
| Buzón activo, queja con screenshot en incógnito y código de seguimiento | `test_acceptance_send_a_complaint_and_track_it`; E2E |
| Origen Usuario, matriz, aprobar como Bug en Backend conservando votos, comentarios y origen | `test_acceptance_approve_and_convert`; E2E |
| Seguimiento dice Aceptado sin nada interno | `test_acceptance_send_a_complaint_and_track_it`, `test_discarded_shows_the_public_note`; E2E |
| Duplicado pasa sus votantes al original | `test_discard_and_duplicate` |
| El sexto envío en una hora desde la misma IP se bloquea | `test_sixth_submission_in_an_hour_is_blocked` |
| Entrar con Keycloak crea la cuenta en el grupo mapeado | `test_acceptance_login_creates_the_user_in_the_mapped_group` (marca `slow`) |
| Todo queda en el audit log y no se puede modificar | `test_every_action_of_the_catalog_is_logged`, `test_the_log_cannot_be_changed` |
| Un agente lista el Buzón, califica un Draft y descarta otro por MCP | `test_mcp_inbox_tools` |
| Reglas generales del documento de control | CI: ruff, mypy estricto, cobertura, migraciones up/down/up y `alembic check`, E2E |


## Después de la etapa 4: mejoras de uso y Radi

Fuera del spec de etapas, pedidas al probar la app (ADRs 0032 y 0033 para el board):

- Board con look de Jira, la tarjeta cae donde se suelta, destello al moverla (más brillante en Done), columna In Review en Main y carriles plegables.
- List con botón Filter, Group by, filtros guardados en menú y subtickets bajo su padre.
- Members con buscador de personas, agentes y grupos; edición de proyectos; agentes desde Admin → Users con permisos de tools MCP.
- Radi: asistente con la guía de uso y LLM opcional (app o `RADICLE_ASSISTANT_*`), recorridos en pantalla y logo nuevo.
- Celebración de milestone con recap, confeti e imagen para LinkedIn.
- El CI de GitHub Actions queda en pausa; los checks se corren local antes de cada push.
- Tarjetas con área, milestone y subtickets (editables desde la tarjeta), áreas con icono SVG en su color, pegar imágenes al crear un ticket y Done sin modal de resolución.
- MCP: `create_area`, `update_area`, `create_milestone` y `update_milestone` (paridad con la API; piden `project.settings`). El MCP queda con 52 tools (`tests/mcp/test_area_milestone_tools.py`).

## Folio fase 0: Plataforma compartida

Folio es la suite de documentación de Radicle; sus specs están en `docs/folio/`. Tickets en el proyecto RAD (área Folio, milestones Folio Fase 0 a 5).

| # | Entregable | Estado |
| --- | --- | --- |
| 0.1 | Reorganizar el backend | Listo |
| 0.2 | Autorización genérica | Listo |
| 0.3 | Servicios compartidos | Listo |
| 0.4 | Frontend compartido y switch | Listo |
| 0.5 | Esqueleto de Folio | Listo |

Decisiones: [0034](decisions/0034-folio-fase-0-1-reorganizar-backend.md), [0035](decisions/0035-autorizacion-generica.md), [0036](decisions/0036-frontend-compartido-sin-carpeta-platform.md).

### 0.1 Reorganizar el backend

**Qué se hizo**

- `radicle/platform` (config, cifrado, errores, seguridad, sesión de base de datos, modelos y servicios de usuarios, tokens, SSO, grupos, audit y jobs, storage, cola, imágenes, Markdown, validación, piezas comunes de la API y el cliente MCP en proceso) y `radicle/docket` (todo lo de tickets). En `radicle/` solo queda la composición: `main.py`, `cli.py`, `seed.py` y `worker/`.
- Primero se cortaron los imports de `platform` hacia Docket: la consulta del audit log y los roles de grupos en proyectos pasaron a módulos de Docket, y el catálogo de tools del MCP se registra al arrancar. Luego se movió todo con `scripts/move_modules.py` (`git mv` más reescritura de imports, sin cambios de lógica).
- `tests/unit/test_dependencies.py`: falla si `platform` importa de una app o si `folio` toca tablas de `docket`.

**Cómo verificarlo**

- La suite de Docket pasa sin tocar aserciones; `scripts/export_openapi.py` no cambia `frontend/openapi.json`; `test_tool_catalog` lista las mismas tools.

### 0.2 Autorización genérica

**Qué se hizo**

- `platform/authz.py`: `authorize(db, user, app, permission, resource)` devuelve un `Decision` (403 o 404 y un motivo accionable) y `visible(user, app, model)` el filtro SQL. Una app o un recurso desconocido se niega.
- El proveedor de Docket envuelve su `authorize`, `can_see` y `visible_tickets_clause` sin cambiarlos. `platform.services.groups.group_ids` cachea los grupos de cada usuario 60 s para las apps que los resuelven en Python (Folio); Docket los sigue resolviendo en su SQL, y salir de un grupo ahí sigue siendo inmediato.

**Cómo verificarlo**

- `tests/integration/test_authz.py`: matriz de Docket, ticket restringido (404), app desconocida, proveedor de prueba y caché a 59 y 61 s.

### 0.3 Servicios compartidos

**Qué se hizo**

- Migración `0028`: `audit_log.app` (platform, docket o folio; lo anterior queda docket). `GET /audit` lo regresa.
- Migración `0029`: `ai_settings`, un solo proveedor de IA para chat y embeddings (none, anthropic, openai, openai_compatible, ollama) con la llave cifrada. `GET` y `PUT /admin/ai` y `POST /admin/ai/test`, que genera un embedding de prueba y da dimensiones y latencia. Anthropic no tiene embeddings y el error lo dice.
- UI: tarjeta **AI provider** en Admin → Settings.

**Cómo verificarlo**

- `tests/integration/test_ai_settings.py` con un proveedor simulado; `test_audit.py` para la columna `app`.

### 0.4 Frontend compartido y switch

**Qué se hizo**

- El logo es el switch de suite (`components/layout/SuiteSwitch`), con el diseño aprobado del canvas: apps visibles para el usuario, la actual marcada, atajos, administración para admins de instancia. Cada app reabre en su última página.
- `g d` y `g f` cambian de app. `/folio` tiene su propio shell.

**Cómo verificarlo**

- `e2e/suite.spec.ts`: login, cambiar a Folio con el logo y con `g f`, regresar con `g d` sin volver a entrar, y Folio ausente para alguien sin rol.

### 0.5 Esqueleto de Folio

**Qué se hizo**

- `radicle/folio`. Migración `0030`: `folio_global_grants` (reader, creator o admin para una persona, un grupo o todos; semilla everyone = reader). El rol efectivo es el más alto entre el directo, el de sus grupos y el de todos; el admin de instancia siempre es admin.
- `GET /api/v1/folio/health`, `GET /folio/me`, y `GET`, `POST` y `DELETE /folio/admin/grants` para admins de Folio, con audit `app = folio`.
- `/mcp/folio` con `whoami`, con el mismo token que `/mcp`.
- UI: shell de Folio con home vacía y **Admin → Global roles**.

**Cómo verificarlo**

- `tests/integration/test_folio_roles.py`, `test_folio.py` y `tests/mcp/test_folio_mcp.py`; en el E2E, dar rol creator a un grupo desde Admin de Folio.

### Aceptación de la fase

| Criterio | Dónde |
| --- | --- |
| Todo Docket funciona igual: tests, API y MCP | Suite completa (798), OpenAPI sin diff en los movimientos, `test_tool_catalog` |
| Entro una vez y cambio entre Docket y Folio desde el logo y con atajos | `e2e/suite.spec.ts` |
| Doy rol creator a un grupo y se refleja en `/api/v1/folio/me` de sus miembros | `test_folio.py::test_group_role_reaches_its_members`, `e2e/suite.spec.ts` |
| Configuro el proveedor de embeddings y la prueba de conexión pasa | `test_ai_settings.py::test_configure_encrypt_test_and_audit` |
| Un agente llama `whoami` en los dos MCP con el mismo token | `test_folio_mcp.py::test_whoami_on_both_servers_with_one_token` |
| Reglas generales | ruff, mypy estricto (también `folio.services`), cobertura 95%, migraciones up/down/up, E2E completo (28) en una instancia limpia |

Nota: los E2E `stage1` y `stage3` estaban rotos desde #60 (botones de área y milestone en las tarjetas); se arreglaron en #78.

## Folio fase 1: Core de publicación + MCP

Spec: `docs/folio/fase-1.md`. Decisión de base: [0037](decisions/0037-pgvector-y-dimension-de-embeddings.md). Tickets RAD-16 a RAD-23 cerrados con screenshots; milestone Folio Fase 1 cerrado.

| # | Entregable | Estado | PRs |
| --- | --- | --- | --- |
| 1.1 | Spaces y árbol | Listo | #84–#87, #139, #144, #145 |
| 1.2 | Editor base | Listo | #88–#92, #119, #127, #130, #140, #146, #163 |
| 1.3 | Publicación y versiones | Listo | #93–#96, #121, #124, #153, #154, #165 |
| 1.4 | Permisos | Listo | #97–#100, #162 |
| 1.5 | Agentes y aprobación | Listo | #101, #102, #131, #148 |
| 1.6 | RAG, búsqueda y RQL | Listo | #103–#113, #149, #152, #157, #164, #166 |
| 1.7 | MCP de Folio | Listo | #111, #114, #115, #168 |
| 1.8 | UI | Listo | #116, #118, #125–#159 y los arreglos de abajo |

**Qué se hizo**

- **Spaces y árbol:** spaces de equipo y personales, páginas, folders y blog posts con rank fraccional (`COLLATE "C"`), mover dentro del árbol, eventos de nodo append-only.
- **Editor:** esquema TipTap validado en el servidor, Markdown en los dos sentidos (directivas en `docs/folio/markdown.md`), borradores, assets (imágenes, archivos, video), ícono y portada. En la UI: TipTap a pantalla completa con menú `/`, atajos de Markdown, subir al pegar y autoguardado.
- **Publicación:** catálogos de tipos, audiencias e idiomas; metadata obligatoria con errores por campo; versiones inmutables (trigger), diff por bloques y de metadata, restaurar como versión nueva.
- **Permisos:** roles globales, permisos por space y restricciones de vista y edición por página, con la regla de visibilidad en SQL (CTE recursivo). `tests/integration/test_folio_leaks.py` enumera todas las rutas GET de Folio y falla si una no está cubierta.
- **Agentes:** lo que publica un agente es un envío pendiente; los admins lo aprueban o lo rechazan con comentario.
- **Búsqueda:** chunks por sección con metadata, pgvector con índices HNSW por dimensión, búsqueda de texto (español e inglés), semántica e híbrida (RRF), con visibilidad en SQL antes de rankear. Si ninguna página tiene todas las palabras, busca con cualquiera (#164). RQL de docs sobre el motor de Docket, que pasó a `platform/query`.
- **MCP:** 12 tools en `/mcp/folio`; un solo catálogo de tools con límites por agente para todas las apps (`platform/mcp_tools.py`, `platform/mcp/server.py`).
- **UI:** home bento (`GET /folio/home`), space con árbol arrastrable, lectura revista y modo enfoque, editor, publicar, historial con diff, cola de aprobación, catálogos y búsqueda con barra RQL. Hecha en paralelo por cuatro agentes, cada uno en su worktree.

**Bugs encontrados al probar en Chrome y corregidos:** la barra de Folio tapaba la del editor (#163); la portada de las páginas salía vacía (#163); una pregunta sin todas sus palabras no encontraba nada (#164); los fragmentos de búsqueda mostraban Markdown (#166); los títulos largos del árbol se cortaban sin "…" y el diff se veía como texto plano (#165); Editar se mostraba aunque una restricción de edición lo impidiera (#162); el tag de tipo no se veía en modo oscuro (#169); una página titulada como su primera sección caía en la intro (#113).

### Aceptación de la fase

| Criterio | Dónde |
| --- | --- |
| Space con folder, páginas anidadas y blog post, en su sidebar y en la home | `test_folio_tree.py`, `test_folio_home.py`, screenshots en RAD-16 |
| Guía con todos los bloques y una imagen pegada | `folio_docs.EVERY_BLOCK` (round-trip servidor y editor), `test_folio_assets.py` |
| Sin descripción no publica; completarla publica | `test_folio_publish.py`, `e2e/suite-folio1.spec.ts` |
| Comparar la versión 1 con la 3 y restaurar la 1 | `test_folio_versions.py`, screenshot en RAD-18 |
| Rol creator solo para un grupo; los demás no ven Escribir | `test_folio_roles.py`, `e2e/suite.spec.ts`, screenshot en RAD-19 |
| Una página restringida desaparece para los demás, también en la búsqueda semántica | `test_folio_leaks.py`, `test_folio_search.py`, `tests/mcp/test_folio_mcp_read.py` |
| Un agente por MCP propone un post a partir de un repo; queda pendiente y se aprueba en la cola | `tests/mcp/test_folio_mcp_write.py`, `e2e/suite-folio1.spec.ts` |
| "cómo conecto un agente" da la guía correcta en la sección correcta | `test_folio_search.py::test_acceptance_the_right_guide_at_the_right_section` |
| Lectura revista y modo enfoque, claro y oscuro | Screenshots en RAD-23 |
| Docket sigue pasando todos sus tests | Suite completa y E2E: 31/31 en Chrome sobre una instancia limpia |

## Folio fase 2: Colaboración

Cerrada el 21 de octubre de 2026 (RAD-24 a RAD-30, milestone "Folio Fase 2"). Spec: `docs/folio/fase-2.md`. Decisiones: [0038](decisions/0038-eventos-y-notificaciones-en-platform.md), [0039](decisions/0039-tiempo-real-con-pycrdt-sin-pycrdt-websocket.md), [0040](decisions/0040-anclas-de-comentarios-por-contexto.md).

| # | Entregable | Estado |
| --- | --- | --- |
| 2.1 | Bus de eventos y notificaciones en platform | Listo (#120, #122, #123, #129, #176, #178, #182, #187, #293) |
| 2.2 | Tiempo real | Listo (#174, #185, #188, #192, #235, #236, #239, #251) |
| 2.3 | Comentarios | Listo (#155, #179, #181, #189, #196, #200, #212, #216, #218, #220, #228) |
| 2.4 | Menciones, reacciones, watch, compartir y action items | Listo (#140, #160, #161, #191, #195, #197, #199, #210, #217, #288) |
| 2.5 | Live docs | Listo (#198, #208, #241, #242, #251) |
| 2.6 | Organización | Listo (#142, #147, #201, #204, #219) |
| 2.7 | Calidad y navegación | Listo (#133, #151, #172, #173, #175, #184, #190, #205, #207, #211) |

- **Eventos:** outbox en la misma transacción, despacho con `SKIP LOCKED`, entregas únicas por evento, persona y canal, preferencias por tipo y canal, email por SMTP con reintentos, y un stream SSE sobre `LISTEN/NOTIFY`.
- **Tiempo real:** Yjs con `pycrdt` en el servidor y sala propia sobre su protocolo, sin pycrdt-websocket ([0039](decisions/0039-tiempo-real-con-pycrdt-sin-pycrdt-websocket.md)). WebSocket `/api/v1/folio/collab/{node_id}` solo para quien edita (sesión o bearer), una sala por documento en el proceso, máximo 50 editores. Los updates van a `folio_yupdates` y se compactan en `folio_ydocs` cada 30 s o al vaciarse la sala; el `content_json` del borrador se regenera cada 5 s. Los borradores de fase 1 se convierten la primera vez. Publicar toma el estado del Y.Doc. Las ediciones de agentes por REST o MCP entran al Y.Doc con su etiqueta. En el editor: carets y selecciones en el color de cada quien, avatares de presencia y punteros de mouse con nombre (≤30 por segundo, se ocultan tras 10 s quietos).
- **Live docs:** `kind=live_doc`, siempre editables, sin publicar, metadata ni RAG. Snapshot cada 10 minutos con sus autores, historial con restaurar (`GET /nodes/{id}/snapshots`, `POST /snapshots/{id}/restore`) y en el MCP `create_live_doc` y `append_to_live_doc`.
- **Comentarios:** al pie con hilos e inline anclados a la cita con su contexto ([0040](decisions/0040-anclas-de-comentarios-por-contexto.md)); resolver, reabrir y huérfanos cuando se borra el texto. Comentar es el permiso `comment` del space, que por defecto solo tienen sus admins (los defaults de fase 1: everyone con `view`).
- **Social y tareas:** reacciones, seguir, favoritos, compartir con mensaje, y action items con asignado y fecha que llegan a Mis tareas. Quien se asigna una tarea a sí mismo no recibe aviso (#288).
- **Calidad y navegación:** dueño, estados (publicada, en revisión, verificada con vencimiento por space, desactualizada), recientes, favoritos y el feed Para ti.
- **E2E:** `RADICLE_LOGIN_RATE_LIMIT_PER_MINUTE` se puede subir para correrlos (las specs entran más de diez veces por minuto).

### Aceptación de la fase

Probada en el navegador sobre un stack aislado (main `f06a60e`), en claro y oscuro, con capturas en cada ticket. Dos navegadores editan el mismo doc y se ven caret y puntero con nombre; un comentario inline sigue en su cita después de editar el párrafo; una mención avisa al instante; las tareas llegan a Mis tareas por vencimiento; el live doc guarda snapshots con autores.

Pendiente: los títulos de los avisos los arma el servidor en inglés; las preferencias ya se traducen (#293).

## Folio fase 3: Contenido rico

Cerrada el 21 de octubre de 2026 (RAD-31 a RAD-37, milestone "Folio Fase 3"). Spec: `docs/folio/fase-3.md`. Decisiones: [0041](decisions/0041-vista-previa-de-la-home-con-los-permisos-del-admin.md).

| # | Entregable | Estado |
| --- | --- | --- |
| 3.1 | Templates de página y de space | Listo (#177, #180, #183, #194, #202, #206, #209, #267, #269) |
| 3.2 | Editor de la home | Listo (#222, #224, #230, #233, #238, #243, #244, #247, #255) |
| 3.3 | Bloque Visual | Listo (#221, #249, #252, #259, #270, #274, #322, #328) |
| 3.4 | Suite visual | Listo (#223, #256, #261, #264, #265, #271, #276, #277) |
| 3.5 | Whiteboards | Listo (#266, #268, #272, #273, #275, #278, #279, #283, #295, #318) |
| 3.6 | Databases | Listo (#226 a #263, #309) |
| 3.7 | Embeds y vista previa de links | Listo (#214, #215, #225) |

- **Templates:** seis templates de página incluidos (entre ellos Build spec) con variables y metadata default, y el template de space "Equipo de ingeniería" (#269). Crear página o space desde un template con vista previa de su estructura; admin en **Folio → Admin → Templates**.
- **Home:** grid de 12 columnas que arma un admin con nueve tipos de bloque, borrador, vista previa, publicar e historial con restaurar. Cada lector ve los bloques con sus permisos y los vacíos no aparecen. La vista previa usa los permisos del admin ([0041](decisions/0041-vista-previa-de-la-home-con-los-permisos-del-admin.md)).
- **Visuales:** el bloque Visual corre SVG o HTML en un iframe con `sandbox="allow-scripts"` y CSP sin red; el tema llega por `postMessage` con los tokens `--rdc-*` (más `--rdc-on-accent`, #322). Mermaid, KaTeX, gráficas Recharts (también desde la tabla de arriba), timeline, comparación y lista por label. Las librerías pesadas cargan solo cuando se usan. MCP: `validate_visual`, `insert_visual`, `insert_diagram`, `insert_chart`, `insert_timeline` y el recurso `folio://guide/visuals`.
- **Embeds:** fetch seguro (SSRF, IP fija, 5 s, 1 MB), vista previa OpenGraph/oEmbed con caché, iframe en sandbox para proveedores permitidos (YouTube, Figma y otros) y tarjeta para el resto.

### Arreglos al cerrar la fase

Encontrados al probar en Chrome sobre un stack aislado:

- #326: un whiteboard o una database recién insertados (sin elegir todavía) hacían que el editor en tiempo real dejara de guardar el borrador por completo; ahora el bloque espera fuera del borrador y el resto se guarda.
- #322: en modo oscuro el iframe de un visual se pintaba blanco detrás del contenido.
- #328: el marco de un visual no se encogía a su contenido.
- #309: la vista y la columna default de una database salían en inglés en la UI en español.
- #318: el test de búsqueda de whiteboards fallaba la mitad de las veces (el segundo cliente borraba antes de sincronizar).

### Aceptación de la fase

Probada en el navegador sobre un stack aislado (main `f3fc8f6`), en claro y oscuro, con capturas en cada ticket. La home se arma desde el panel y se publica; un build spec sale de su template con sus secciones; el space Plataforma sale del template de space con su estructura; el visual animado responde a clics y cambia con el tema; diagrama, gráfica, timeline, comparación y fórmula se insertan desde `/`; el inventario de AI Tools se ve como tablero y arrastrar una tarjeta cambia su estado; YouTube se incrusta como reproductor, Figma con su visor y otros links como tarjeta. La suite completa del backend pasó (1352 tests, con el flaky de whiteboards arreglado en #318).

Pendiente: las filas de las databases no entran a la búsqueda ni al RAG (declarado en `docs/folio/databases.md`); quien solo lee un whiteboard ve los cambios con hasta 10 s de retraso.

### 3.5 Whiteboards

Listo: #266, #268, #272, #273, #275, #278, #279, #283, #295. Referencia en `docs/folio/whiteboards.md`.

- **Modelo:** nodo `kind=whiteboard` (migración 0047, downgrade reconstruye el enum) y `folio_whiteboards` con la escena en JSON y su texto. Nunca se publica ni tiene draft: quien lo ve lo lee como está.
- **Tiempo real:** la misma sala de 2.2 ([0039](decisions/0039-tiempo-real-con-pycrdt-sin-pycrdt-websocket.md)). La escena es `Y.Map("elements")`, un elemento de Excalidraw por id; gana la versión más alta y, si empatan, el `versionNonce` menor, igual en el servidor y en cada cliente. La sala guarda la escena cada 5 s y al cerrarse.
- **Búsqueda:** el texto de los elementos entra al índice cuando cambia; sus chunks no tienen versión (migración 0048 hace opcional `folio_chunks.version_id`).
- **API:** `GET /whiteboards/{id}` (la escena actual y `can_edit`), en `test_folio_leaks.py` y `test_restricted.py`. Para dibujar, el WebSocket de `/collab/{id}`.
- **UI:** Excalidraw 0.18.1 con sus fuentes servidas por Radicle (no un CDN) y en su propio chunk. Página del whiteboard con presencia y punteros con nombre, exportar PNG y SVG; quien solo lee ve la escena guardada, refrescada cada 10 s. "Nuevo whiteboard" en el space e icono en el árbol. Bloque `whiteboard` desde `/` y en la lectura, solo para ver, con aviso de sin acceso; en Markdown `::whiteboard{id=…}`.
- **Fuera de alcance:** imágenes dentro del whiteboard (la herramienta está apagada; los archivos no se sincronizan) y tools del MCP para whiteboards.

| Aceptación | Prueba |
| --- | --- |
| Dos personas dibujan en el mismo whiteboard | `test_folio_whiteboards.py::test_two_people_draw_together_and_the_scene_is_kept`, `whiteboard/sync.test.ts`, `e2e/suite-folio3-whiteboard.spec.ts` |
| Se incrusta en una página | `WhiteboardBlock.test.tsx`, `e2e/suite-folio3-whiteboard.spec.ts` |
| Export PNG y SVG; textos indexados | `e2e/suite-folio3-whiteboard.spec.ts`, `test_folio_whiteboards.py::test_its_text_is_found_by_search` |

### 3.6 Databases

Listo: #226, #227, #229, #231, #234, #237, #240, #245, #246, #248, #250, #254, #257, #258, #260, #262. Referencia en `docs/folio/databases.md`.

- **Modelo:** nodo `kind=database` (migración 0046, downgrade reconstruye el enum), `folio_databases` (columnas y vistas en JSONB) y `folio_db_rows` (valores JSONB, rank fraccional, borrado suave). Nueve tipos de columna; un cambio de tipo convierte lo que cabe y la respuesta dice cuántos valores borró (`cleared`). Límites: 50 columnas, 20 vistas, 10,000 filas.
- **API:** `GET/PATCH /databases/{id}`, `GET/POST /databases/{id}/rows?view` con filtros y orden en el servidor, `POST .../rows/batch` (hasta 100, todo o nada), `PATCH/DELETE /rows/{id}`. Los permisos siguen al nodo; las dos rutas GET están en `test_folio_leaks.py` y `test_restricted.py`.
- **MCP:** `query_database` y `add_database_rows` (por nombre de columna), en el catálogo y en las pruebas de páginas restringidas y sin acceso.
- **UI:** página de la database con barra de vistas (tabla, tarjetas y tablero agrupado por una columna select, con arrastre entre grupos), edición de celdas por tipo, agregar y borrar filas, editar vistas (filtros, orden, columnas visibles) y columnas (agregar, renombrar, cambiar tipo, opciones de los select). Bloque `databaseView` desde `/` y en la lectura, con aviso de sin acceso; en Markdown `::database{id=… view=…}`.
- **Fuera de alcance:** las filas no entran a la búsqueda ni al RAG en esta fase.

| Aceptación | Prueba |
| --- | --- |
| Inventario de AI Tools visto como tablero por estado | `test_folio_databases.py`, `test_folio_databases_api.py::test_build_and_read_a_board`, `tests/mcp/test_folio_mcp_databases.py` |


## Folio fase 4: Docket + IA

Cerrada el 21 de octubre de 2026 (RAD-38 a RAD-44, milestone "Folio Fase 4"). Spec: `docs/Docket/fase-4.md`. Referencias: `docs/folio/chat.md`, `docs/folio/agents.md`, `docs/folio/markdown.md`.

| # | Entregable | Estado |
| --- | --- | --- |
| 4.1 | Tickets dentro de los docs | Listo (#282, #285, #289, #290, #292, #298, #301, #305, #311) |
| 4.2 | Crear ticket desde texto | Listo (#308, #315, #359) |
| 4.3 | Build spec a tickets | Listo (#320, #323, #325, #327, #329, #359) |
| 4.4 | Liga a milestones y áreas | Listo (#324, #330, #332) |
| 4.5 | Chat RAG | Listo (#281, #287, #296, #299, #302, #304, #310, #314, #317, #319, #321, #357, #383) |
| 4.6 | IA en el editor y glosario | Listo (#280, #284, #291, #294, #300, #306, #307, #312, #316, #363) |
| 4.7 | Agente desde el codebase | Listo (#333) |

- **Docket desde Folio:** Folio solo usa `radicle.docket.public` (`get_tickets`, `get_tickets_by_id`, `search`, `create_ticket`, `get_milestone`, `get_area`), con los permisos de Docket de quien lee; un ticket que no puede ver sale como "Ticket restringido" (el test de dependencias lo vigila). `folio_ticket_links` guarda las ligas por sección (mención al publicar, creado desde texto, entregable de build spec o manual).
- **En los docs:** smart link `:ticket[PA-4]` con estado y responsable en vivo, bloque `::tickets{rql=…}` y `::progress{}`, "Crear ticket" junto a "Comentar" al seleccionar y en cada action item. En Docket, panel Docs en el ticket y docs en cada milestone. La metadata opcional `docket_project`, `docket_milestones` y `docket_areas` se elige al publicar.
- **Chat:** búsqueda híbrida por sección dentro de lo que el lector puede ver, top 8 re-rankeados, respuesta en SSE con citas `[n]` que abren el párrafo, aviso si una fuente está Outdated, pulgares con nota y preguntas sin respuesta en Admin. Sin pasajes no llama al modelo. Evaluación de 50 preguntas: recall@8 1.00 (umbral 0.95) y citas correctas 0.84 (umbral 0.80). MCP `ask_docs`.
- **IA en el editor:** `ai.chat` y `ai.stream` en platform (Anthropic, compatible con OpenAI y Ollama) con `ai_calls` sin contenido; resumir, reescribir, sugerir metadata y glosario aprobado por un admin. Todo es propuesta; sin proveedor, con `folio_editor` apagado o con la IA apagada en el space no aparece.
- **Agentes:** prompts del MCP `weekly_changes_post`, `document_module` y `build_spec_from_discussion`, que terminan en `submit_for_publication`; tools `link_ticket`, `unlink_ticket`, `get_docs_for_ticket`, `get_build_spec_items` y `create_tickets_from_build_spec` (`dry_run=true` por default).

### Arreglos al cerrar la fase

Encontrados al probar en Chrome sobre un stack aislado:

- #357 y #383: el chat no guardaba sus respuestas. La sesión de la petición se confirmaba antes de que empezara el streaming, así que la respuesta y su fila en `ai_calls` nunca se confirmaban, y cada pregunta dejaba una conexión "idle in transaction". Ahora se confirma al mandar `done`, protegido de la cancelación si el lector se va.
- #359: los tickets que crea Folio (build spec y selección) decían "From" y "Acceptance criteria" en un doc en español; ahora siguen el idioma del doc.
- #363: en el editor, la propuesta de reescritura de la IA tapaba los botones Comentar y Crear ticket; las tareas del editor dejaban su texto una línea abajo de la casilla.
- #393: el menú ⋯ de la página se veía como un punto en la barra de la lectura.

### Aceptación de la fase

Probada en el navegador sobre un stack aislado, en claro y oscuro, con capturas en cada ticket. La IA corrió contra un modelo simulado determinista (`frontend/e2e/fixtures/fake-ai.mjs`, compatible con OpenAI): pegar PA-6 muestra su estado y PA-4 lista los docs que lo mencionan; una frase seleccionada crea PA-13 ligado a "Cómo conectarlo"; el build spec crea sus cuatro tareas con su criterio como checklist y el bloque muestra "1 de 4 terminados"; el milestone V1 lista sus tres docs; el chat cita la sección correcta y la abre resaltada, y dice cuando no está en los docs; Publicar propone descripción, labels y tipo; el glosario muestra su definición al pasar el cursor. Un agente siguió `weekly_changes_post` por MCP con el log real de esta fase: el post quedó pendiente de aprobación con su diagrama y sus tickets ligados por sección. E2E nuevo `e2e/suite-folio4-docket-ai.spec.ts` (#386): build spec a tickets y de regreso, panel Docs y chat con cita (en CI se salta el chat si Docker no alcanza al modelo simulado).

Pendiente: los diagramas Mermaid anchos se ven con letra chica; no hay filtros de docs en las listas de tickets de Docket. (Arreglados al cerrar la fase 5: el diálogo de crear ticket y el asistente arrancan en el `docket_project` del doc, #424, y el panel Docs lista cada doc una vez, #425.)

## Folio fase 5: Integraciones externas

Cerrada el 22 de octubre de 2026 (RAD-45 a RAD-53, milestone "Folio Fase 5"). Spec: `docs/Docket/fase-5.md`. Referencias: `docs/folio/calendars.md`, `docs/folio/plugins.md`, `docs/folio/analytics.md`, ADR 0042 (eventos públicos, webhooks e integraciones) y ADR 0043 (plugins).

| # | Entregable | Estado |
| --- | --- | --- |
| 5.1 | Páginas públicas | Listo (#341, #353, #373, #374, #379) |
| 5.2 | Exportar | Listo (#387, #388, #392, #395, #399, #403, #407, #408, #415, #418, #422, #423) |
| 5.3 | Importar | Listo (#337–#394, #428, #429) |
| 5.4 | Slack y Teams | Listo (#361, #369, #372, #378, #380, #382, #386, #410, #412, #426) |
| 5.5 | Webhooks | Listo (#338, #342, #346, #352, #355, #364, #406) |
| 5.6 | Automatización | Listo (#389, #395, #397, #398, #402, #413, #421) |
| 5.7 | Plugins | Listo (#405, #411, #414, #416, #417, #419, #427) |
| 5.8 | Calendarios | Listo (#335, #343, #344, #362, #365, #368, #370, #376, #377, #384, #390, #396, #401, #404, #420) |
| 5.9 | Analytics y audit | Listo (#336, #340, #349, #351, #358, #366, #375, #409) |

- **Públicas:** `folio_public_links` por página o space, solo los admins del space; `/pub/{token}` sin sesión en la vista revista, sin datos de personas, con `X-Robots-Tag: noindex` por default; lo restringido, archivado o borrado nunca sale, y revocar da 404.
- **Exportar:** PDF con Chromium sin interfaz (Playwright) sobre una vista de impresión con token firmado, Word con python-docx (visuales como imagen), sitio HTML estático y Markdown con front matter; MCP `export_page`. La imagen crece unos 290 MB con Chromium (`--build-arg PDF=false` lo deja fuera). Los bloques con datos en vivo (tablas de tickets, listas, databases, whiteboards, calendarios) salen como una nota.
- **Importar:** Confluence (export HTML), Notion (Markdown y CSV; los CSV se vuelven databases), Word y carpetas de Markdown, con lectura segura del zip (límites y sin rutas que salgan), dry run por página con autores por email, borradores que se publican si la metadata default los completa, y re-importar sin duplicar por `folio_external_refs`, que es por space (migración 0064).
- **Platform (la reusa Docket):** eventos públicos en el bus, webhooks firmados `Radicle-Signature: t=…,v1=…` con reintentos de 1 min a 6 h y SSRF revisado al guardar y al mandar; integraciones de Slack y Teams con credenciales cifradas, avisos por space y evento, `/radicle search` y `/radicle ask` con los permisos del usuario ligado (por email en Slack; con un link para conectar la cuenta en Teams), y vista previa de links en Slack; motor de reglas con triggers por evento u horario, acciones de Folio y protección de loops; plugins en JSON sin código de servidor con el hook `folio.register_blocks`.
- **Calendarios:** `folio_calendars` y `folio_events`, vistas de mes y semana, milestones de Docket por `docket.public`, feed iCal de solo lectura por token y bloque `::calendar{id=… view=week}`; MCP `list_calendar_events` y `add_calendar_event`.
- **Analytics y audit:** vistas por página y día, lectores solo si el space lo permite, tiempo de lectura estimado, búsquedas sin resultados y preguntas sin respuesta en Admin → Analytics; MCP `get_page_analytics` y `get_search_gaps`; restricciones, links públicos, exports e imports en el audit log con `app = folio`.

### Arreglos al cerrar la fase

Encontrados al probar en Chrome sobre un stack aislado:

- #421: cada regla de ejemplo salía dos veces en Admin → Integraciones (las acciones de Folio se registraban al arrancar la app y otra vez al importarlas el worker).
- #422: el PDF de un doc en español decía "Oct 22, 2026 · 1 min read": la vista de impresión ahora usa el idioma del doc.
- #423: en la barra de lectura, el botón Exportar se encogía a 40 px y su texto tapaba Editar (la regla del menú ⋯ de #393 alcanzaba a cualquier menú).
- #426: Slack mostraba `**negritas**` literales en las respuestas de `/radicle`; ahora usa su `*negrita*`.
- #427: el bloque del plugin de ejemplo decía "days until…" en una página en español; los bloques reciben el idioma como `window.radicle.lang`.
- #428: importar el mismo export a otro space actualizaba las páginas del primero; las referencias externas ahora son por space.
- #424 y #425: pendientes de la fase 4 (proyecto default del doc al crear tickets y el panel Docs sin duplicados).

### Aceptación de la fase

Probada en el navegador sobre un stack aislado (puerto 8100) con main al día, en claro y oscuro, con capturas en cada ticket:

- **Importar:** el export de Confluence de muestra entra con su árbol, autores, archivos y labels; importarlo otra vez marca las 4 páginas como "Actualiza" y no duplica.
- **Link público:** abre en un contexto sin sesión con `noindex` y, al revocarlo, da 404.
- **PDF:** el de una página con visual SVG, Mermaid, gráfica y KaTeX se ve como la lectura.
- **Slack, webhooks y la regla de vencimiento:** el worker corrió con un transporte que registra cada request en lugar de mandarlo, porque no hay workspace real y Radicle no llama direcciones privadas.
  - Publicar en Anuncios manda el aviso a su canal.
  - `/radicle ask` responde con la cita correcta en el `response_url` (con firma inválida, 401).
  - Un receptor recibe `page.published` con una firma que valida con su secreto.
  - La regla avisa en el canal cuando una página pasa a Desactualizada.
- **iCal:** el feed lo lee `icalendar` con sus eventos y el milestone de PA. No se suscribió desde Google Calendar, porque necesita una URL pública.
- **Analytics:** Admin → Analytics lista lo buscado sin encontrar, y un agente lo recibe con `get_search_gaps` por MCP.
- **Plugin:** el bloque de cuenta regresiva se ve en un post.
- **E2E nuevo** `e2e/suite-folio5-import-public.spec.ts` (#429): importar Confluence dos veces, publicar y compartir con un link público que se revoca.

Pendiente:

- No se ha probado con exports reales de Confluence o Notion; las muestras están hechas a mano en su formato.
- Teams no muestra vistas previas de links, y su `/radicle ask` contesta en la misma petición, así que con un modelo lento se puede pasar del tiempo.
- Los avisos que manda Radicle a Slack y Teams están en inglés.

## Navegación de Folio (RAD-57)

Cerrada el 22 de octubre de 2026. Diseño iterado en el canvas de diseño y probado en un MVP navegable; ADR 0044 (navegación con sidebar fijo y secciones) y ADR 0045 (tablas de Specs y Decisiones de arquitectura).

- **Shell:** sidebar fijo como el de Docket (#437, #440, #444); el switch de suite queda en la misma caja en las dos apps (prueba E2E con ±1 px). Inicio, Buscar, Para ti, Mis tareas, Aprobaciones, Favoritos, spaces, Admin de Folio y el usuario; en el teléfono es un cajón. Para ti y Favoritos (#439). Rutas de Folio en su archivo (#435).
- **Space como portada (K2):** hero negro de borde a borde con conteos y participantes (admins con anillo lima), búsqueda dentro del space, pastillas de secciones y bento (#433, #436, #442, #443, #447, #463).
- **Secciones configurables:** Specs, Decisiones de arquitectura, Guías y Documentación, cada una por tipo de doc (migración 0065).
  - Specs: tabla con filtros proyecto → feature (áreas de Docket), estado y dueño, con un selector que escala y pastillas que se quitan (#434, #441, #445, #446).
  - Decisiones de arquitectura: vigentes por default, qué reemplaza a qué (#438, #448).
  - Guías con el camino de primeros pasos (#450) y Documentación por módulo (#452), con la sugerencia de Radi sobre páginas vencidas (#460, #461).
- **Modo admin (Administrar):** Páginas, Permisos, Secciones y Ajustes (#454, #456, #459).
- **Lectura:** ruta Space / Sección / carpetas / página y anterior/siguiente (#449).
- **Radi en Folio:** el botón de Radi abre el chat de los docs con citas, las herramientas que usó y "Escribir un borrador con esto" (#451); la tarjeta oscura de sugerencias (#453, #455).
- **Arreglos al cerrar:** el diálogo Escribir se queda abierto sobre el editor porque el botón ahora vive en la barra (#465); WriteButton pasa a los componentes compartidos (#462).
- **Pruebas:** `e2e/suite-folio-navigation.spec.ts` (#464) y las pruebas de live docs y whiteboards ajustadas a Administrar (#466). Suite de Playwright completa sobre un stack aislado: 52 de 52. Backend: 1,564 pruebas pasan con 95% de cobertura; frontend: 571 pruebas y el build.

## Gumball Factory: fase 1, rename

- Radicle pasa a llamarse Gumball Factory (ADR 0046). No cambia el comportamiento.
- Compatibilidad: variables `RADICLE_*`, cookies viejas, headers `Radicle-*` de webhooks, `window.radicle` en plugins y llaves `radicle.*` de localStorage siguen funcionando.
- Migración 0066: el usuario system y la plantilla default se renombran (con downgrade).
- Pasos manuales: renombrar el repo en GitHub, `git remote set-url`, fijar en el `.env` de la instalación viva `COMPOSE_PROJECT_NAME`, `POSTGRES_*` y la imagen viejos, actualizar los clientes MCP y el comando de Slack.

## Gumball Factory: app de Mac (RAD-68)

Cerrada el 20 de diciembre de 2026. ADR 0048 (Tauri con el servidor empaquetado y Postgres incluido). El orden sale de la ADR 0047, que también deja escrita la UI elegida en las maquetas (#472).

- **Servidor (#473):** `gumball_factory.desktop` arranca Postgres en 127.0.0.1, migra, lanza el worker y sirve la API y la SPA. Imprime `READY <url>` para el shell y apaga el worker y Postgres con SIGTERM o si el shell muere. Los puertos fijos son 47800 y 47801.
- **Shell y build (#474):** Tauri 2 con pantalla de carga de Radi. `desktop/scripts/build-mac.sh` arma la SPA, Postgres 16.16 con pgvector 0.8.0 (solo librerías de macOS), el servidor con PyInstaller, el `.app` y el `.dmg`. Ícono: Radi cel sobre cuadro blanco.
- **Pruebas:**
  - El primer arranque tarda 9 s (crea la base y migra hasta 0066); los siguientes, de 4 a 6 s.
  - `citext`, `pg_trgm` y `vector` activos.
  - Salir apaga el servidor, el worker y Postgres.
  - `codesign --verify --deep --strict` pasa. El `.app` pesa 189 MB y el `.dmg` 97 MB (arm64).
  - Backend: 1,576 pruebas pasan con 95% de cobertura.
- **Arreglo de paso (#471):** la prueba del recap de milestones tenía la fecha de V1 fija y fallaba desde el 15 de diciembre.

Pendiente:

- Firma con Developer ID y notarización (necesitan la cuenta de Apple del dueño).
- Exportar a PDF en la app (no lleva el driver de Playwright).
- Build para Intel o universal.
- Widgets, barra de menús con el avance de los flows y notificaciones del sistema.

## Gumball Factory: UI, agentes, skills y prompts

Del 20 de diciembre de 2026. La UI sale de la ADR 0047 y de `docs/gumball-factory/ui.md`; agentes, prompts y skills como datos, de la ADR 0049 (#493). La lista que se revisa en la app de Mac es RAD-157.

- **Identidad y nombres:** sidebar oscuro con tonos fríos, Bricolage y Figtree (#476). La app dice Tickets y Docs (#478, #483), con un solo sidebar para las dos (#480, #481) y sin switch de apps (#482). Tickets abre los tickets abiertos de todos los proyectos (#479).
- **Proyectos fáciles:** crear un proyecto con sus áreas, color e ícono en un paso (#484, #486), desde el sidebar (#487), y un aviso que lleva a crearlos al querer un ticket sin proyecto o área (#488).
- **Docs:** el menú `/` abre tras puntuación y desde el botón + (#489, #490); encabezado claro del space con selector (#491) y panel de salud (#492).
- **Agentes (backend):** perfiles, tareas fijas, versiones del prompt y resumen por agente (#494 a #497). **UI:** página del agente con tickets, Prompt, Permisos y Tareas (#498 a #500) y la página de Agentes con todos en una fila y Nuevo agente (#501 a #503).
- **Skills:** modelo, borradores, revisión, resultados de pruebas y asignación (#504 a #506). Página de la skill, agentes y versiones, catálogo, acciones (mandar, aprobar, asignar, crear) y editor de archivos (#507 a #511).
- **Por aprobar:** revisión de un prompt contra el que está en uso (#512) y la bandeja de prompts, skills y páginas de Docs con j/k/a/c (#513). Es la página de inicio: login, SSO, logo y app de Mac (#521).
- **Prompts:** laboratorio que compara la propuesta de cada agente (#514); set de evaluación por agente con resultados por versión (#518, migración 0072) y su pestaña Casos de prueba (#520).
- **Navegación:** sidebar completo con Por aprobar, Radi, Planeación, Tickets, Docs y el grupo Agentes con contadores (#515); barra abajo en el teléfono (#516).
- **MCP:** 15 tools nuevas en los grupos Agentes y prompts y Skills (#517, #519); 67 en total.
- **Portada de Docs:** los proyectos en tarjetas y una tabla de los docs recientes, con el estado de cada uno desde la API (#523, #524, RAD-158).
- **Otra vez Radicle (ADR 0050, #525):** ícono de Radi brotando sobre lima (#526, RAD-160); agentes y Radi dibujados con brote, con guiño nuevo (#527, #528); el nombre Radicle también por dentro, con compatibilidad para los nombres de Gumball Factory (#529, RAD-159); el brote de cada agente, con su selector y la tool `update_agent_profile` (#530, #531, RAD-161).
- **Pruebas:** backend 1,606 pasan; frontend 244 archivos de pruebas pasan; smoke OK.

Pendiente:

- Planeación como una página con pestañas (hoy lleva al timeline del primer proyecto).
- La página Radi y MCP (hoy el link lleva al perfil).
- Equipos y flujos, con gates y acciones de agentes en Por aprobar (necesitan los flows, RAD-113 a RAD-115).
- Vistas Flujo, Mapa y Etapas en Tickets; Panel y Resultado/Código en Docs (la portada sencilla reemplazó a la Biblioteca).
- Los avatares de agentes en tickets y comentarios todavía no traen el color ni el brote del agente: la referencia de usuario de la API no los incluye.
- La paleta Suave y el chat de Radi con vistas.

## App de Mac: abrir rápido, sin iniciar sesión y Radi cargando

Del 21 de diciembre de 2026, con la ADR 0051 (#533). Tickets RAD-163, RAD-164 y RAD-165.

- **Abrir y cerrar (RAD-163):** el puerto guardado se conserva aunque siga en TIME_WAIT, así que reabrir no pierde la sesión; las migraciones solo corren cuando el bundle trae nuevas; la API se carga mientras arranca Postgres y el worker arranca después; cerrar la ventana la oculta y el Dock la regresa (#534). ⌘Q ya no espera al stream de notificaciones (#538).
- **Sin iniciar sesión (RAD-164):** llave por arranque y `GET /api/v1/desktop/enter`; la primera vez crea al dueño con el usuario de macOS; contraseña opcional; entrar con usuario o email; `radicle reset-password` (#535). Perfil con Poner contraseña y menú sin Cerrar sesión en la Mac (#536).
- **Radi cargando (RAD-165):** Radi con brote brinca en la pantalla de arranque, se ve caído si falla y queda quieto con movimiento reducido (#537).
- **Medido en Radicle.app con los datos de prueba:** ⌘Q 6,3 s → 1,3 s, sin procesos sueltos. Abrir de nuevo, 2,4 a 2,5 s, en el mismo puerto (antes 2,6 s y a veces otro puerto). Con migraciones, 3,4 s (antes 3,6 s). Una instalación nueva queda lista en 3,1 s con el dueño ya dentro.
- **Pruebas:** backend 1,622 pasan; frontend 246 archivos de pruebas pasan.

Pendiente:

- Arranque en frío ≤1,5 s: cargar la API toma 1,6 s (1 225 modelos y 418 rutas). Necesita cargar las rutas por partes; falta decidirlo.
- Cerrar con el botón rojo y volver desde el Dock no se pudo probar en automático (la sesión no tiene permiso de accesibilidad); falta que el dueño lo pruebe.

## App de Mac publicada y README al día (RAD-180)

Del 21 de diciembre de 2026.

- **Versión v0.1.0 en GitHub** con `Radicle_0.1.0_aarch64.dmg` y su SHA-256 en las notas. Antes de subirlo se armó de nuevo sin rutas de la máquina que lo compila; `build-mac.sh` falla si el bundle trae `$HOME` (#546).
- **README:** cómo descargar la app y abrirla sin firma de Apple (Configuración del Sistema → Privacidad y seguridad → Abrir de todas formas), y la compilación queda como opción. Logo nuevo y las 54 capturas otra vez, con la UI actual y datos de prueba (Mónica, Ana, Luis y la tienda Acme Store).

## Agentes que vienen con Radicle (RAD-189)

**Qué se hizo**

- ADR 0056: los agentes que vienen con Radicle son datos y los corre el Claude o el Codex del dueño por MCP; ni el runner (RAD-118) ni el worker.
- Catálogo en `backend/radicle/docket/builtin_agents/<clave>/` con `agent.json`, `prompt/PROMPT.md` y `skills/<slug>/`, la misma forma que la carpeta exportada. El cargador revisa cada campo como lo hace la API y solo acepta tools de leer, comentar y proponer.
- Al arrancar, la app agrega los agentes que faltan, apagados (`agent_profiles.builtin`, migración 0084). Un handle ocupado se deja en paz y queda en el log; un error no detiene el arranque.
- `GET /agents` dice `builtin`; `PATCH /users/{handle}` no les da tools de más (422 `builtin_agent_tools`). Un prompt o una skill nuevos del catálogo llegan como versión por aprobar.
- Switch para prender y apagar cualquier agente en su tarjeta y en su página, con la marca Viene con Radicle.

**Cómo verificarlo**

- `uv run pytest tests/unit/test_builtin_agents_catalog.py tests/integration/test_builtin_agents.py tests/integration/test_builtin_agents_api.py`.
- Los agentes concretos (RAD-190, RAD-191, RAD-192, RAD-195 y RAD-196) llegan en olas siguientes: mientras el catálogo esté vacío, en Agentes solo se ve el switch en cada agente.

## Corridas de flujos (RAD-114)

**Qué se hizo**

- ADR 0055: el gate es la salida de la etapa; una corrida por ticket; la salida se elige por su condición o su puerto; `max_loops` se respeta; se asigna al agente de la etapa o al primero con su rol, nunca a una persona; el estado del ticket no se mueve.
- `flow_runs` y `flow_steps` (migración 0079) y el motor en `docket/services/flow_runs.py`: empezar, tomar, entregar, preguntar, contestar, decidir y cancelar, más lo que espera a cada quien.
- Eventos por el outbox (`docket/services/flow_events.py`): avisos al agente o a los admins del proyecto y los eventos públicos `flow.step_ready`, `flow.step_waiting` y `flow.run_finished`, sin tickets restringidos.
- REST: `GET` y `POST /tickets/{key}/flow-runs`, `/tickets/{key}/flow-run/{start-step,finish-step,ask,answer,decide,cancel}` y `GET /flow-approvals`. MCP: `start_flow`, `get_flow_run`, `start_step`, `finish_step`, `ask_human`, `review_step` y `cancel_flow_run`; `list_approvals` suma las etapas que esperan.
- UI: Por aprobar lista las etapas de flujo (aprobar, regresar con nota o contestar) y el ticket muestra su corrida, solo de lectura. El editor visual es RAD-115.
- RAD-99 y RAD-100 siguen abiertos: aquí solo se usa su parte mínima (la regla etapa, rol, agente y Por aprobar para los pasos de flujo).

**Cómo verificarlo**

- `uv run pytest tests/integration/test_flow_runs.py tests/integration/test_flow_run_events.py tests/integration/test_flow_runs_api.py tests/mcp/test_flow_run_tools.py tests/integration/test_restricted.py`.
- En la app: publica un flujo en un proyecto, córrelo en un ticket con `start_flow` y entrega etapas con `finish_step`; la etapa con gate de persona aparece en Por aprobar y el panel Flujo del ticket muestra cada paso.

## Radicle sin modelos de lenguaje (RAD-213)

Del 23 de diciembre de 2026, con la ADR 0057.

- **Se fue** todo lo que llamaba a un proveedor: Radi con LLM, el chat de Docs, la IA del editor, el proveedor de Admin con su llave y sus tablas (migración 0083).
- **En su lugar,** cinco prompts del MCP de Docs para que tu Claude pregunte, resuma, reescriba, revise y arme el glosario (`docs/folio/preguntar.md`). `get_page` puede leer el borrador.
- **Buscar por significado** usa solo el modelo local de RAD-203.
- **Una prueba lo vigila:** `tests/unit/test_no_llm_clients.py` falla si alguien agrega un cliente o la dirección de un proveedor.

## Portadas de Docs (RAD-186)

Del 23 de diciembre de 2026, con la ADR 0060 y la maqueta S.

- **Elegir portada:** ocho colores, ocho degradados, seis imágenes dibujadas en Radicle, una imagen propia o una foto de Unsplash. Sirve en la tarjeta Empieza aquí del espacio (admins del espacio) y en cada página (quien la edita). Migración 0082.
- **Sin portada queda limpio:** se fue el dibujo de raíces de la tarjeta, de la lectura y de los links públicos.
- **Unsplash** se enciende con su llave en Admin › Integraciones. La foto se enlaza y lleva el crédito del autor; Radicle no guarda una copia porque las reglas de Unsplash no lo permiten.
- **MCP:** `list_covers` y `set_cover` en el servidor de Docs.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_folio_covers.py tests/integration/test_folio_unsplash_covers.py tests/integration/test_unsplash.py tests/mcp/test_folio_mcp_covers.py`.
- En la app: Docs, un espacio, Agregar portada en la tarjeta Empieza aquí.

## Libreta del developer (RAD-166)

Del 23 de diciembre de 2026, con la ADR 0058 y la maqueta R5.

- **Libreta** en el sidebar (`/notebook`): Pendientes y Cerrado, solo para su dueño, con lo que cerraste ayer y lo que vence hoy arriba.
- **Anotar** en una línea, con su día y sus links; validar, posponer, empezar (crea el ticket si eliges un proyecto), editar, agregar imagen, borrar y reabrir.
- **Por MCP**, nueve tools: `list_notes`, `get_notebook_summary`, `add_notes`, `update_note`, `close_note`, `reopen_note`, `start_note`, `delete_note` y `attach_note_image`. El resumen se dibuja en el chat.
- Migración 0080.

**Cómo verificarlo**

- `uv run pytest -k notebook` y `pnpm vitest run notebook`.
- En el chat: "apunta que mañana reviso PA-4", confirma y abre Libreta.

## Olas y carga de un milestone (RAD-214)

Del 23 de diciembre de 2026, con la ADR 0061 y las maquetas T1 y T2.

- **Página del milestone** (`/p/PA/milestones/V1`, desde Milestones o desde el ticket): cifras, pestaña Olas y pestaña Carga.
- **Olas:** una columna por ola con el estado, el tamaño y el aviso de cada ticket. Se mueve arrastrando la agarradera, con el teclado o con el menú, y queda en el historial.
- **Carga:** lo probable como barra y lo máximo como línea, por ticket y por tipo, y como tabla.
- **Minutos con agentes** en el panel del ticket y por MCP (`create_ticket`, `update_ticket`). Migración 0087.
- **En el chat** con `get_milestone_waves`, y **en Docs** con el bloque Olas de un milestone.

**Cómo verificarlo**

- `uv run pytest -k "waves or agent_minutes"` y `pnpm vitest run milestones Waves AgentTime`.
- En el chat: "muéstrame las olas de V1".

## Buscar por significado con tu Ollama (RAD-216)

Del 23 de diciembre de 2026, con la ADR 0063.

- **Folio › Admin › Modelos para buscar**, tarjeta Con tu Ollama: se prende con una casilla, apagada por defecto, y ofrece Qwen3 Embedding 4B y EmbeddingGemma.
- Si Ollama está cerrado o falta el modelo, dice qué hacer y da el comando para copiar. Radicle no descarga ni enciende nada ahí.
- Solo acepta direcciones de esta computadora, y un modelo de la nube de Ollama no cuenta.
- Cambiar de modelo recalcula los docs en segundo plano; lo publicado con Ollama cerrado se pone al día solo.
- Probado con los dos modelos en la instancia de prueba, desde Docker.

**Cómo verificarlo**

- `uv run pytest -k ollama` y `pnpm vitest run SearchModels`.

## Tabla de proyectos que se comparte (RAD-188)

Del 23 de diciembre de 2026, con la ADR 0064 y la maqueta S.

- **Planeación › Tabla de proyectos**: una fila por proyecto. Sin vista guardada se eligen columnas y estados; con nombre se escriben también fechas y responsables, y cada cambio se guarda solo.
- **Compartir**: personas y grupos de tus proyectos, para ver o editar; link público de solo lectura, que se copia y se revoca ahí mismo; CSV e imagen.
- Quien no ve un proyecto no ve su fila ni sabe que existe. El link muestra solo proyectos que administra quien lo creó, y lo revisa cada vez que se abre.
- Por MCP se lee, se guarda y se comparte. El link público solo lo crea una persona en la app.

**Cómo verificarlo**

- `uv run pytest -k planning` y `pnpm vitest run planning`.
- En el chat: "muéstrame la tabla de mis proyectos".

## Editor de flujos (RAD-115)

Del 23 de diciembre de 2026, con la ADR 0065 y la maqueta S.

- **Agentes › Flujos**: los flujos de cada proyecto y las plantillas. Uno nuevo empieza en blanco, con uno ya armado (resolver un ticket, arreglar un bug, revisar un PR) o con la copia de una plantilla.
- **Lienzo**: nodos con entrada y salidas, conexiones que se arrastran, condición, repetición con límite, zoom, minimapa, deshacer y acomodar. El agente, los skills y las instrucciones van dentro del nodo; lo demás, en el panel.
- **Borrador que se guarda solo** y dice qué falta. Publicar lo hace una persona que administra el proyecto; probarlo pide un ticket y lo abre.
- **Escribirle al flujo** arma el prompt para tu Claude, y su cambio aparece en el lienzo en unos segundos.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_flows.py` y `pnpm vitest run flows canvas`.
- En la app: Agentes › Flujos › Nuevo flujo › Resolver un ticket.

## Paquetes de skills (RAD-194)

Del 24 de diciembre de 2026, con la ADR 0066 y la maqueta S.

- **Skills › Paquetes**: 11 tarjetas con la foto del dueño, qué hace, licencia, tipos de skill y un ejemplo de antes y después.
- **Instalar** todo o lo que elijas con casillas; las que dejaste fuera se agregan después. Cada skill se prende o apaga, y con un clic se dice qué agente la carga.
- **Revisión honesta**: cada aviso dice qué encontró SkillSpector. Lo de riesgo alto llega apagado, y BugHunter completo.
- **Buscar cambios** compara con GitHub sin escribir nada. Al mandarlos entran a Por aprobar, donde se ven todos los archivos que cambian.
- **Desinstalar** quita el paquete con sus skills, después de confirmar.

**Cómo verificarlo**

- `uv run pytest -k "pack"` y `pnpm vitest run skills approvals`.
- En la app: Skills › Paquetes › Ponytail › Instalar.

## GitHub en el proyecto (RAD-198)

Del 24 de diciembre de 2026, con la ADR 0067 y la maqueta S.

- **Pestaña GitHub** en cada proyecto: conectar un repo del Contexto con los pasos para sacar el token, sus issues y PRs con filtros, y el aviso cuando algo falla. En Contexto, cada repo de GitHub tiene su botón para conectarlo.
- **Ligas**: solas cuando el título o la rama nombran un ticket; con un clic desde la tabla o desde el ticket.
- **En el ticket**, una tarjeta con sus issues y PRs, y Abrir issue en GitHub, que enseña el texto antes de publicarlo.
- **Issues nuevos al Buzón** como borradores, con un switch por repo.
- **Eventos** `github.*` para automatizaciones, chats y webhooks. Arrancar flujos con ellos es RAD-197.
- Lee cada dos minutos; en un servidor también por webhook. La GitHub App queda para después.

**Cómo verificarlo**

- `uv run pytest -k github` y `pnpm vitest run github GitHubPanel`.
- En la app: un proyecto con un repo de GitHub en Contexto › GitHub › Conectar.

## Catálogo de UI en Docs (RAD-193)

Del 24 de diciembre de 2026, con la ADR 0068 y la maqueta S.

- **Sección UI** en cada espacio: los elementos en mosaico, con chips por categoría y buscador. Vacía, ofrece empezar con los ocho de Radicle.
- **La ficha de un elemento** es su página: vista previa de día y de noche y en cada estado, código con Copiar, variantes, cuándo usarlo y cuándo no, y tokens con su color.
- **Nuevo elemento** abre el editor con las secciones puestas. Publicar sin vista previa o sin código dice qué falta.
- **MCP de Docs**: `get_ui_catalog`, `get_ui_element` y `save_ui_element`. Lo que propone un agente pasa por Aprobaciones.
- Publicar desde el editor ya no borra datos que el formulario no muestra.

**Cómo verificarlo**

- `uv run pytest -k ui_element` y `pnpm vitest run Ui NewElementDialog PublishDialog`.
- En la app: Docs › un espacio › UI › Empezar con los de Radicle.

## Rayo, el agente de estimación (RAD-190)

Del 24 de diciembre de 2026, con la ADR 0069 y la maqueta S.

- **Estimado contra real**, en la página de Rayo y en Reportes: por área, tipo, tag o milestone, con los tickets que más se pasaron, los minutos que toma cada estimado y CSV.
- **Al crear un ticket** con estimado, Rayo comenta los minutos con agentes, probable y máximo, en el idioma del ticket. La ventana los enseña mientras se escribe.
- **Propuestas de estimado** en Por aprobar: cambiar o dejar como está. Aprobar guarda las horas y los minutos con agentes.
- **Agente** `rayo`: su prompt, la skill `estimate-vs-real`, su tarea de los lunes y sus casos de prueba. Llega apagado.
- **MCP**: `get_calibrated_estimate`, `propose_estimate` y `decide_estimate`; `get_report` acepta `estimates` y `list_approvals` trae los estimados.
- Probado en local con los tickets cerrados de dos proyectos reales. Un proyecto que cierra sus tickets sin pasarlos a en curso usa el punto de partida de Radicle.

**Cómo verificarlo**

- `uv run pytest -k "estimate or calibration"` y `pnpm vitest run Estimate WorkTab CreateTicketModal ApprovalsView`.
- En la app: Agentes › Rayo › prender, agregarlo a un proyecto en Ajustes › Miembros y crear un ticket con estimado.

## Lupa, el agente de patrones de bugs (RAD-191)

Del 24 de diciembre de 2026, con la ADR 0070 y la maqueta S.

- **Bugs y arreglos** de un proyecto con lo que dice por qué pasó cada uno: `list_fixes`. Los tickets con nivel de seguridad no salen.
- **Reglas del equipo**: páginas de Docs de tipo `rule`, con la regla, el porqué, cómo revisarla y los tickets donde pasó. Salen en Guías.
- **Por aprobar** enseña cada regla por partes, con **Publicar la regla** y **Rechazar**.
- **La página de Lupa** enseña lo que se repite en un proyecto, cuántas veces y su regla. **Copiar para CLAUDE.md** copia las publicadas.
- **Agente** `lupa`: su prompt, la skill `bug-patterns`, su tarea de los viernes y sus casos de prueba. Llega apagado.
- **MCP**: `list_fixes`, y en el de Docs `list_rules` y `save_rule`.
- Probado en local con 17 bugs reales de un proyecto: salieron dos patrones, con dos casos cada uno.

**Cómo verificarlo**

- `uv run pytest -k "rule or fixes"` y `pnpm vitest run RulesWork RuleText SubmissionReview WorkTab`.
- En la app: Agentes › Lupa › prender, agregarla a un proyecto y a un espacio de Docs, y pedirle a tu Claude, con su token, que haga la revisión de la semana.

## Cuentas desde la app de Mac (RAD-182)

Del 24 de diciembre de 2026, con la ADR 0071 y la maqueta S.

- **Nueva cuenta** en Admin › Personas: nombre, usuario y email, y un link listo para mandar con el que la persona crea su contraseña y entra. Dura 7 días y sirve una vez.
- **Nuevo link** para quien lo perdió u olvidó su contraseña. En la lista, **Sin entrar** marca a quien todavía no lo usa.
- **Dejar entrar desde la red local**, solo en la app de Mac: apagado por defecto, con aviso al encenderlo, y se recuerda al volver a abrir. Lo cambia solo su dueño, en esa Mac.
- **Quien entra por la red** tiene su cuenta normal: con Cerrar sesión y con su contraseña actual para cambiarla.
- **MCP**: `invite_person`, solo para admins de instancia.
- Probado con el servidor de la app de Mac y datos de prueba: la cuenta de Mónica, su link abierto en la dirección de la red, su contraseña y su entrada en la misma Mac, y la red que se recuerda al reiniciar y se apaga.

**Falta**

- Repetirlo en la app compilada de la 0.2.0 y entrar desde otro equipo de la red.

**Cómo verificarlo**

- `uv run pytest -k "invite or local_network or lan_door or desktop"` y `pnpm vitest run UsersTab InviteView LocalNetworkCard`.
- En la app: Admin › Personas › Nueva cuenta, encender la red desde ahí y abrir el link en otro equipo de la misma red.

## Flujos como prompt, en vivo y plantillas (RAD-201)

Del 24 de diciembre de 2026, con la ADR 0072 y la maqueta S.

- **Copiar como prompt** en cada flujo y plantilla: eliges el ticket y sale el texto para Claude, Codex o tu agente, en español o inglés. También como prompt del MCP (`run_flow`).
- **Lienzo en vivo** (`/flows/<slug>?project=PA&ticket=PA-4`): verde lo hecho, ámbar lo que espera a una persona, y a un lado lo que entregó cada paso. Se aprueba, se regresa o se responde ahí mismo. Desde el ticket se abre con **Verlo en vivo**.
- **Usar con un ticket**: otro agente, skills o instrucciones por paso, solo para ese ticket.
- **Guardar como plantilla** y **Duplicar**, con `copy_flow` en el MCP.
- **Una persona aprueba en la app** lo que entregó su propio Claude. Con un token sigue sin poder.

**Cómo verificarlo**

- `uv run pytest -k "flow"` y `pnpm vitest run src/features/flows FlowRunPanel`.
- En la app: Agentes › Flujos › un flujo publicado › Copiar como prompt, pegarlo en tu Claude y ver el lienzo.

## Disparadores e historial de flujos (RAD-197)

Del 24 de diciembre de 2026, con la ADR 0073 y la maqueta S.

- **Inicio**, el primer bloque de cada flujo: a mano, por horario o con un evento de GitHub (push, PR abierto o cerrado, issue nuevo). Se guarda por proyecto y dice cuándo sigue, cuándo fue la última y por qué no arrancó.
- **Al arrancar** queda un ticket con el primer paso asignado a su agente. Un PR o un issue que ya tiene ticket usa ese.
- **Correr ahora** en un ticket o en uno nuevo, con el tiempo y los tokens que puede tomar.
- **Corridas**: qué arrancó cada una, sus pasos, tiempo, tokens y estado. Cada una abre su lienzo.
- **MCP**: `set_flow_trigger`, `run_flow_now`, `list_flow_runs` y `tokens` en `finish_step`.
- Probado con un push a un repo privado de prueba en GitHub: Radicle creó el ticket y dejó el primer paso asignado. También con un horario, un PR y un issue en el laboratorio.

**Cómo verificarlo**

- `uv run pytest -k "flow"` y `pnpm vitest run src/features/flows`.
- En la app: Agentes › Flujos › un flujo publicado › Inicio › Evento de GitHub, hacer un push al repo y ver la corrida en Corridas.

## El canvas de tickets (RAD-199)

Del 24 de diciembre de 2026, con la ADR 0074 y la maqueta S.

- **Planeación › Canvas**: los tickets de un milestone en columnas, una por ola, con flechas de lo que bloquea a lo que espera. Cada tarjeta dice en qué paso va y si espera a una persona.
- **Se arrastra** un ticket a otra ola, su punto al ticket que tiene que esperar, y uno sin milestone al mapa. La flecha se quita en su centro.
- **Entrar a un ticket** abre sus pasos en vivo, o los pasos que seguiría y **Empezar**.
- **Plantilla de 8 pasos**, del problema a las pruebas, con dos aprobaciones. Se crea con un clic y se edita en Flujos.
- **Crear tickets desde tu planeación**: se pega la lista y salen los tickets con su checklist, sus olas y lo que va en paralelo. Por MCP es `plan_tickets`.
- Sin migración: usa las olas, las ligas y las corridas que ya había.

**Cómo verificarlo**

- `uv run pytest -k "ticket_plans or milestone_waves"` y `pnpm vitest run src/features/planning src/features/flows`.
- En la app: Planeación › un proyecto › Canvas › Crear tickets desde tu planeación, pegar una lista, y dar clic en un ticket para empezar sus pasos.

## Versión 0.2.0 publicada

Del 24 de diciembre de 2026.

- **Las cinco olas** de `docs/milestones/v0.2.0.md` están en `main` (la última, #1001).
- **La versión v0.2.0 en GitHub** trae `Radicle_0.2.0_aarch64.dmg` (126 MB) y su SHA-256. La v0.1.0 sigue publicada.
- **Los README** tienen 49 fotos tomadas de nuevo y 17 nuevas, con una tienda de muestra, y secciones propias para agentes, planeación, ramas y vistas.
- **Pruebas de la última ola completa:** 2,413 del servidor (96 % de cobertura; 94.3 % en `services/` y `query/`) y 1,153 de la app.
- **El paquete:** una instalación nueva abre sus 20 pantallas sin errores, con los cinco agentes apagados. Una copia de una base anterior a la 0.1.0 aplicó 39 migraciones y abrió 32 pantallas.

**Falta:**

- Cinco pruebas que necesitan Docker (cuatro de SSO y una de S3) y `scripts/smoke.sh`. El código de SSO y de S3 no cambió desde la 0.1.0.
- Usar la 0.2.0 como app instalada: varios tickets del milestone esperan en revisión a que alguien los vea ahí.
- Si un archivo adjunto se perdió del disco, la API responde 500 en lugar de decir qué falta.
- Firma de Apple: macOS sigue bloqueando la primera apertura.

## Ramas y PRs con su etapa (RAD-171)

**Qué se hizo**

- Pestaña **Ramas** en cada proyecto: de la rama principal salen las que juntan trabajo, como la de una ola, y de ellas una fila por ticket con sus entregables. Arriba, las cifras; al abrir una fila, sus commits, su base, sus pruebas y qué se puede hacer. Filtro **Todas** o **Mías**.
- La lectura de GitHub trae ahora la base de cada rama, cuánto va adelante y atrás, sus líneas, si choca, su revisión y sus pruebas (`docket/services/branch_sync.py`, migración 0107). La etapa se deduce en `branch_stage.py` y el árbol se arma en `branch_tree.py`.
- Un agente avisa sus ramas desde antes de subirlas, con o sin GitHub. **Pedirle a tu agente** da el texto para pegar.
- Dos acciones en GitHub, con confirmación: actualizar desde la base y abrir el PR. Piden un token que escriba, que se escoge en los pasos para conectarlo.
- Bloque `branches`, el 17 del kit: el mismo dibujo en la app, en el chat, en una vista guardada y en Componentes UI.
- REST: `GET`, `PATCH` y `DELETE /projects/{key}/branches`, `POST …/update`, `POST …/pull`, `PUT /tickets/{key}/branches`. MCP: `list_branches`, `report_branches`, `link_branch`, `update_branch` y `open_pull_request` (146 tools de Docket, 203 en total).
- ADR 0084.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_branches.py tests/integration/test_branch_actions.py tests/mcp/test_branch_tools.py` y `pnpm vitest run src/features/branches src/components/blocks/Branches src/features/github`.
- En la app: conecta un repo en **GitHub** y abre **Ramas**. En un Claude conectado pregunta "¿Qué ramas hay en PA?".

## El plan de un milestone (RAD-212)

**Qué se hizo**

- Pestaña **Plan** en cada milestone: una página de Docs ligada, con el bloque vivo de olas. Se empieza pidiéndosela a tu Claude, escribiéndola o con una página que ya existe. Un milestone sin tickets abre en su plan.
- Estados: borrador y validado, con quién y cuándo. Validar lo hace una persona en la app; el historial es el de versiones de la página (`folio/services/milestone_plans.py`, migración 0106).
- Con cambios sin validar enseña solo lo que cambia y la nota de quien lo escribió. La comparación de versiones va ahora punto por punto en las listas, en toda la app.
- **Copiar como prompt** lleva las reglas y los tickets que faltan por ola (`folio/services/plan_prompt.py`). La ventana es la misma de los flujos (`components/blocks/PromptDialog`).
- REST: `GET` y `PUT /folio/plans/{project}/{milestone}`, `PUT` y `DELETE …/page`, `POST …/validate`, `GET …/prompt`. MCP: `get_milestone_plan` y `save_milestone_plan` (57 tools de Docs, 198 en total; nueve de Docs también en `/mcp`).
- ADR 0083.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_milestone_plans.py tests/mcp/test_milestone_plan_tools.py tests/unit/test_plan_doc.py tests/unit/test_folio_diff.py` y `pnpm vitest run src/features/milestones`.
- En la app: abre un milestone, pestaña **Plan**, escribe qué quieres lograr y pega el prompt en un Claude conectado. Valida lo que mande y copia el plan como prompt.

## Recorridos que hace tu Claude (RAD-211)

**Qué se hizo**

- **Ayuda** tiene una caja para pedirle un recorrido a tu Claude y, si ya hay, la sección **Recorridos hechos aquí** con una tarjeta por cada uno. Radi los corre con el cursor, como los suyos.
- Los pasos se revisan contra las partes de la pantalla que existen (`services/assistant/tours.py`): un paso que no se puede correr dice por qué y qué hay parecido. Nunca dan clic en lo que guarda (`docket/services/custom_tours.py`, migración 0105).
- Se comparte con todos, con un enlace que lo empieza al abrirlo, o como archivo `.radicle`.
- Radi cierra la ventana que dejó abierta un paso anterior, salvo que la persona haya escrito en ella.
- La caja para pedirle algo a tu Claude es ahora una sola, en Ayuda, Vistas y Flujos (`components/blocks/AskBox`).
- REST: `GET /assistant/tour-targets`, `GET` y `POST /assistant/tours`, `GET`, `PATCH` y `DELETE /assistant/tours/{id}`, `GET …/bundle`. MCP: `list_tour_targets`, `create_tour`, `list_tours`, `update_tour` y `delete_tour` (141 tools de Docket, 196 en total).
- ADR 0082.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_custom_tours.py tests/mcp/test_custom_tour_tools.py tests/unit/test_assistant_tours.py` y `pnpm vitest run src/features/help src/features/assistant`.
- En la app: en **Ayuda** escribe "cómo crear un proyecto y su primer ticket", pega el prompt en un Claude conectado y abre el enlace que te da.

## Paquetes con un link de GitHub (RAD-210)

**Qué se hizo**

- **Pega un link de GitHub** en **Skills › Paquetes**: un repositorio público, una rama o una carpeta. Se lee en el worker, con su avance a la vista, y queda en la lista sin instalar nada (`docket/services/linked_packs.py` y `pack_link.py`, migración 0104).
- Su página enseña la licencia, la imagen, el commit fijo y qué hace cada skill. Lo que no cabe en una skill se queda fuera y se dice cuál.
- Revisión con SkillSpector si está en la computadora (`skill_review.py`), sin modelos de lenguaje. Si no está, la página trae el comando para instalarlo.
- Sin licencia, sin revisión completa o con avisos, instalar pide un sí, en la app, en la API (`accept`) y por MCP.
- REST: `POST /skill-packs`, `DELETE /skill-packs/{id}/link`, `GET /skill-packs/{id}/picture`. MCP: `add_skill_pack` (136 tools de Docket, 191 en total).
- ADR 0081.

**Cómo verificarlo**

- `uv run pytest tests/unit/test_pack_link.py tests/unit/test_skill_review.py tests/integration/test_linked_packs.py` y `pnpm vitest run src/features/skills`.
- En la app: pega `https://github.com/ego-mejia/skills` en **Skills › Paquetes**. Salen 6 skills con licencia MIT. Sin SkillSpector dicen que nadie las revisó y, al instalar, pregunta. Con `uv tool install --python 3.13 skillspector`, **Volver a leer** las revisa.

## Buscar skills por lo que hacen (RAD-209)

**Qué se hizo**

- **Parecidas a lo que buscas** en **Skills**, en **Paquetes** y en la pestaña **Skills** de un agente: las que hacen algo como lo que escribes, instaladas o no, con las palabras que coinciden marcadas y su aviso de riesgo. Desde ahí se instala esa sola skill y se le da al agente.
- El catálogo de paquetes ya dice qué hace cada una de sus 212 skills (`docket/core/skill_about.json`), también al elegir qué instalar.
- Búsqueda por significado con el modelo local y por palabras siempre (`docket/services/skill_search.py`), con un índice que se arregla solo (`skill_index.py`, migración 0103).
- REST: `GET /skill-search`. MCP: `search_skills`, que dice por qué salió cada una y cómo cargarla (135 tools de Docket, 190 en total).
- **Docs › Admin** se puede abrir en su pestaña de modelos con `?tab=models`.
- ADR 0080, con las 40 preguntas con las que se midió.

**Cómo verificarlo**

- `uv run pytest tests/unit/test_skill_search.py tests/integration/test_skill_search.py` y `pnpm vitest run src/features/skills`.
- En la app: activa un modelo en **Docs › Admin › Modelos para buscar**, abre **Agentes › Rayo › Skills** y escribe "escribir las pruebas antes que el código". Sale `test-driven-development` sin estar instalada, y **Instalar y dársela a Rayo** hace las dos cosas.

## Elegir las skills de un agente (RAD-208)

**Qué se hizo**

- Pestaña **Skills** en la página de cada agente: una tarjeta por skill con su tipo, su versión en uso y su paquete, buscador, filtro por tipo y **Las que carga**. Toda la tarjeta es el botón; el nombre lleva a la skill. Quien no es admin las ve sin poder cambiarlas.
- Pestaña **Historial**: qué cambió en el agente, cuándo y quién. Sale del registro de auditoría (`docket/services/agent_history.py`), así que llega hasta donde ese registro guarda (730 días). Un correo o una IP no salen de ahí.
- Dar dos veces la misma skill ya no deja dos entradas en el registro.
- Las skills que vienen con Radicle traen su tipo en `agent.json` (`kind`), y las que ya estaban lo reciben al actualizar.
- REST: `GET /agents/{handle}/history`. MCP: `get_agent_history` (134 tools de Docket, 189 en total).
- En el teléfono, la fila de pestañas se recorre sola hasta la que está abierta.

**Cómo verificarlo**

- `uv run pytest tests/integration/test_agent_history.py tests/unit/test_builtin_agents_catalog.py` y `pnpm vitest run src/features/agents`.
- En la app: instala `calibrated-estimate` en **Skills › Paquetes**, abre **Agentes › Rayo › Skills** y haz clic en su tarjeta. Sale en **Historial**, en la página de la skill y en la carpeta de Rayo.

## Pixel escribe reportes directos (RAD-192)

Del 24 de diciembre de 2026, con la maqueta S y la ADR 0079.

- **Agentes › Pixel** enseña, por proyecto, los números que un reporte puede usar, los reportes que hay, los tickets cerrados sin documentar y el mismo reporte con y sin criterio.
- **Escribir un reporte** y **Documentar** dicen cuánto cuesta y copian el prompt para tu Claude. También están en los Reportes del proyecto y en un ticket cerrado.
- **Radicle comprueba cada número** antes de guardar la página, escribe la tabla de dónde sale y la manda a Por aprobar. Uno equivocado o sin fuente no pasa.
- **Tres arreglos de paso:** ordenar por la fecha de cierre, que `get_skill` dé la versión aprobada y que una página nueva se lea primero en Por aprobar.
- **Probado** con Haiku y Sonnet en la app de prueba: el reporte de dos proyectos (uno es una copia de RAD) y dos tickets cerrados, en 11 a 32 segundos cada uno. Radicle rechazó un número que el ticket decía con letras; ahora lo lee.
- **Falta** probarlo en la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest -k "report_numbers or folio_reports or report_doc or direct_reports"` y `cd frontend && pnpm vitest run src/features/agents src/features/reports src/features/tickets`.
- En la app: abrir un ticket cerrado, **Documentar**, pegar el prompt en tu Claude y abrir Por aprobar.

## Cada proyecto con su color (RAD-207)

Del 24 de diciembre de 2026.

- **Settings › General** de cada proyecto, y el lápiz de su tarjeta, tienen nueve colores. Se guardan por nombre, y cada tema tiene su tono: todos pasan 4.5 a 1 sobre sus fondos, y hay una prueba que lo revisa.
- **Se ve** en la clave del proyecto (menú, tarjetas y título de sus páginas) y en los puntos y barras de Planeación. El link público también.
- **La migración 0101** reparte la paleta entre los proyectos que ya existen, del más viejo al más nuevo. Uno nuevo toma el color que menos se usa.
- **El color nunca va solo**: siempre está junto a la clave o el nombre, porque nueve tonos no se distinguen todos sin buena visión del color.
- **Falta** verlo en la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest tests/integration/test_projects.py tests/integration/test_migrations.py` y `cd frontend && pnpm vitest run src/styles src/features/planning src/features/projects src/features/settings`.
- En la app: cambiar el color de un proyecto en Settings › General y ver su clave en el menú y su barra en Planeación.

## Pluma aprende de lo que corriges (RAD-196)

Del 24 de diciembre de 2026, con la maqueta S y la ADR 0078.

- **Agentes › Pluma** enseña las correcciones recientes, con las palabras de antes y las de después, y la versión de `clear-writing` que está en uso o la que espera.
- **Mejorar la escritura** dice cuántas correcciones hay, los minutos y los tokens, y copia el prompt para tu Claude. Radicle no lo corre.
- **Por aprobar** enseña de cuántas correcciones salió, los casos que pasaba y los que pasa, el cambio línea por línea y cada corrección con su liga.
- **Radicle ya sabe si un cambio llegó con un token.** Lo que escribió tu Claude a tu nombre también se puede corregir.
- **Probado** con Haiku y Sonnet y 4 correcciones reales en la app de prueba. Los dos sacaron una regla nueva (decir cada cosa una vez), agregaron ejemplos a dos que ya estaban y dejaron fuera la que solo cambiaba un nombre. La versión nueva pasó 14 de 14 casos; la que estaba en uso, 10 y 12.
- **Falta** probarlo en la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest -k "corrections or wording or clear_writing"` y `cd frontend && pnpm vitest run src/features/agents src/features/approvals`.
- En la app: cambiar la descripción de un ticket que escribió un agente, abrir Agentes › Pluma › Mejorar la escritura, pegar el prompt en tu Claude y abrir Por aprobar.

## Atlas ordena tus docs (RAD-195)

Del 24 de diciembre de 2026, con la maqueta S y la ADR 0077.

- **Docs › un espacio › Revisar mis docs** enseña cuántas páginas hay, cuántas llaman la atención, los minutos y los tokens, y copia el prompt para tu Claude. Radicle no lo corre.
- **Por aprobar** recibe un plan con una casilla y una razón por cambio: a la papelera, archivar, juntar, mover o renombrar. Al juntar se puede ver antes cómo queda el texto.
- **Al aplicar** se hace solo lo marcado, con los permisos de quien aprueba. **Deshacer el plan**, en la página de Atlas, lo regresa.
- **La papelera** de cada espacio se ve en Administrar, con Restaurar. Antes solo existía por dentro.
- **Probado** con Haiku y Sonnet en un espacio de prueba con 16 páginas de basura y 4 carpetas: cada uno tardó unos 30 segundos y propuso 9 cambios con sentido. Los dos dejaron en paz la guía para restaurar un respaldo, que nadie lee.
- **Falta** probarlo en la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest -k "cleanup"` y `cd frontend && pnpm vitest run src/features/approvals src/features/agents src/features/folio/components/CleanupChanges`.
- En la app: Docs › un espacio › Revisar mis docs, pegar el prompt en tu Claude y abrir Por aprobar.

## Ayuda con recorridos (RAD-184)

Del 24 de diciembre de 2026, con la maqueta S.

- **Ayuda** (`/help`), abajo en el menú y en el menú del perfil: una tarjeta por función con su dibujo, qué es y cómo se usa. Lo que solo puede hacer quien administra la instancia no le sale a los demás.
- **Pídele ayuda a Radi** corre el recorrido de esa función en la pantalla real. Al terminarlo la tarjeta queda como **Vista**; si se detiene antes, no.
- **Una sola fuente**: los textos están en `guide/features.json` y los recorridos en `guide/tours.json`, que también usa el chat de Radi. La guía ganó once temas.
- Lo visto se guarda con las preferencias de cada persona, así que sale igual en la app de Mac y en el navegador. No hay migración.
- **Probado**: los 15 recorridos de principio a fin, y cada paso encontró su lugar. De día, de noche y en 390 px.
- **Falta** probarlo en la app de Mac 0.2.0.
- Que tu Claude arme recorridos a la medida es RAD-211.

**Cómo verificarlo**

- `cd backend && uv run pytest -k "help_features or assistant"` y `cd frontend && pnpm vitest run src/features/help src/features/assistant`.
- En la app: Ayuda › Planeación › Pídele ayuda a Radi.

## Visuales que se encuentran por lo que muestran (RAD-204)

Del 24 de diciembre de 2026, con la maqueta S y la ADR 0076.

- **Docs › un espacio › Visuales** enseña los diagramas, imágenes, gráficas e interactivos de sus páginas, por tipo y con buscador.
- **Subir visual** toma un archivo o su código y pide título, descripción de 40 caracteres o más, tipo, proyecto y etiquetas. La fecha y el autor se llenan solos. Queda en una página de tipo `visual`.
- **En el editor**, un diagrama, una gráfica, un visual o una imagen tiene los mismos campos en su panel, y dice cuando nada explica qué muestra.
- **La búsqueda de Docs** tiene las pestañas Documentos y Visuales. Los dos usan el mismo modelo.
- **En el chat**, `search_visuals` enseña los más parecidos en un carrusel. Elegir uno le dice al agente cuál es. En Claude Code sale la lista en texto.
- **Arreglo de paso**: dos páginas publicadas a la vez se bloqueaban al crear el índice de búsqueda y quedaban fuera.
- **Probado** con un agente (Haiku) conectado a una copia local: encontró un diagrama por lo que muestra, lo explicó y guardó uno nuevo.
- **Falta** probarlo en Orca con diagramas reales y la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest -k "visual"` y `cd frontend && pnpm vitest run src/mcpApp src/components/blocks src/features/folio/components/VisualGallery`.
- En la app: Docs › un espacio › Visuales › Subir visual, y buscarlo con otras palabras.
- En el chat: "¿Tenemos un diagrama de cómo se cobra un pedido?".

## Componentes UI (RAD-202)

Del 24 de diciembre de 2026, con la maqueta S.

- **Componentes UI**, en el grupo Agentes, enseña los 16 bloques del kit con los datos de un proyecto tuyo, de día y de noche. Lo que el proyecto aún no tiene sale con el ejemplo del kit y lo dice.
- **Cada bloque** trae la tool del MCP que lo arma y un prompt para copiar que nombra la tool y el bloque. Sin eso, un agente leía los tickets y contestaba con texto en vez de dibujar.
- **Conecta tu chat**: los pasos y lo que se pega en Orca, Claude Desktop y Claude Code, con la dirección de esta instancia y sin tu token.
- **Por MCP**: `list_view_blocks` con `project` trae los bloques con esos datos y sus prompts.
- `/folio/kit` ahora lleva a esta página.
- **Probado** con un agente (Haiku) conectado a una copia local: diez prompts copiados usaron la tool y el bloque que dice la página.
- **Falta** verlo dibujado en Orca con la app de Mac 0.2.0.

**Cómo verificarlo**

- `cd backend && uv run pytest tests/integration/test_view_gallery.py tests/mcp/test_view_blocks_tools.py`
- En la app: Componentes UI, elegir un proyecto, copiar un prompt y pegarlo en el chat.

## Vistas a la medida (RAD-178)

Del 24 de diciembre de 2026, con la ADR 0075 y la maqueta R8.

- **En el chat**: tu Claude arma una vista con `compose_view`. Trae Semana y Mes, sus bloques para cambiarlos, cómo se armó y **Guardar como vista**, que pregunta antes. "Muéstrame mi progreso" abre la guardada.
- **En la app**: **Vistas** las lista. Cada una se abre con los datos del día, se cambian sus bloques, se duplica, se borra o se empieza desde cero con una de progreso.
- **Compartir** con personas o con todos los de un proyecto. Cada quien la ve con sus tickets; solo su dueño la cambia.
- **En Docs** con `::view{id=…}`, desde el menú / o pegando lo que da **Copiar para Docs**.
- **En un archivo `.radicle`**, con sus bloques y sin datos.
- Un bloque inventado contesta con la lista de los que hay. Migración 0097.
- **Falta** enseñarlas en el Pizarrón del plugin de Orca.

**Cómo verificarlo**

- `uv run pytest -k "custom_view or bundle or migrations"` y `pnpm vitest run src/features/customViews src/components/blocks src/mcpApp`.
- En la app: Vistas › Nueva vista › Cambiar bloques › Agregar un bloque › Guardar vista. En el chat, con el MCP conectado: "arma una vista de lo que cerramos esta semana".

## Plugin de Orca (RAD-215 y RAD-218)

Del 23 de diciembre de 2026, con la ADR 0062 y la maqueta U1. Vive en `integrations/orca`.

- **Barra derecha:** Pizarrón, Tickets, Olas, Ramas y Por aprobar, con los datos de tu Radicle y tu token personal.
- **Pizarrón:** un botón lo arma con lo que está en curso. Guarda olas, ramas, carga, el mapa de un ticket, un ticket y los tickets abiertos por proyecto. Se renombran, se fijan y se ordenan; en la pestaña del centro se arrastran o se abren en grande.
- **Barra de estado:** cuántas cosas esperan tu aprobación.
- **Ramas:** lo integrado, lo listo y lo que se está escribiendo, por ticket, leído de git en esta computadora.
- **Con Radicle 0.1.0** también hay olas y carga: el plugin las arma con los tickets y sus bloqueos.
- **Publicado** en `ego-mejia/radicle-orca`, de donde lo toma el directorio de Orca. `scripts/orca-plugin-publish.sh` sube cada versión.
- **Falta** lo que todavía no está en la API: las vistas que arma Claude (RAD-178).

**Cómo verificarlo**

- `scripts/orca-plugin.sh` revisa formato, tipos, manifiesto y pruebas. Necesita la línea de comandos de Orca.
- En Orca, sigue la guía de `integrations/orca/README.es.md`.
