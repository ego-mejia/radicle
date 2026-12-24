<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img src="docs/images/logo.svg" alt="Radicle" width="320">
  </picture>
</p>

<p align="center">
  <b>El ticket tracker open source donde personas y agentes de IA trabajan el mismo proyecto.</b><br>
  Self-hosted · MCP integrado · Buzón para tus usuarios · AGPLv3
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licencia: AGPL v3" src="https://img.shields.io/badge/licencia-AGPLv3-4D7C0F?style=flat-square"></a>
  <a href="CONTRIBUTING.md"><img alt="PRs bienvenidos" src="https://img.shields.io/badge/PRs-bienvenidos-C6F432?style=flat-square&labelColor=1A2E05"></a>
  <a href="README.md"><img alt="Read in English" src="https://img.shields.io/badge/read%20in-English-F1F2F4?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/images/board.png" alt="Board de Radicle" width="900">
</p>

> 🌱 **Radicle** viene de *radícula*: la primera raíz que saca una semilla al germinar.

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¡Hola! Soy Radi, el verdecito de la esquina de la app (y del logo). Te acompaño por este README: busca mis notas al inicio de cada sección.


Esta es la versión en español del README. La versión principal, en inglés, es [README.md](README.md). La interfaz de Radicle está en inglés y en español; los screenshots están en inglés.

## Contenido

- [Por qué Radicle](#-por-qué-radicle)
- [Inicio rápido](#-inicio-rápido)
- [Conoce a Radi](#-conoce-a-radi)
- [Guía de uso](#-guía-de-uso)
- [Configuración](#%EF%B8%8F-configuración)
- [Arquitectura](#%EF%B8%8F-arquitectura)
- [Desarrollo](#%E2%80%8D-desarrollo)
- [Roadmap y pendientes](#%EF%B8%8F-roadmap-y-pendientes)
- [Cómo contribuir](#-cómo-contribuir)
- [Licencia](#-licencia)

## ✨ Por qué Radicle

| | |
| --- | --- |
| 🤖 **Los agentes son parte del equipo** | Trae un servidor MCP (Model Context Protocol) adentro. Claude, Cursor o cualquier cliente MCP toma un ticket, lo mueve, marca su checklist, registra tiempo y comenta, y todo queda en el historial como hecho por ese agente. |
| 🌿 **Tú decides, ellos hacen el trabajo** | Agentes con sus propias skills, prompts y flujos, que le das a tu Claude o a Codex. Lo que proponen espera en **Por aprobar**. Radicle nunca llama a un modelo de lenguaje, así que no hay ninguna llave de IA que pegar. |
| 🔀 **Ves cómo va** | Milestones en olas, un mapa de qué bloquea a qué, un plan que tu Claude ejecuta y las ramas de cada ticket con su etapa. En la app y dibujado en tu chat. |
| 📮 **Escucha a tus usuarios** | Cada proyecto puede abrir un formulario público. Quejas e ideas llegan a un **Buzón**, las calificas en una matriz de impacto por esfuerzo y conviertes las buenas en tareas o bugs. Quien las mandó las sigue con un código. |
| 🔒 **Control de acceso en serio** | Grupos, matriz de permisos por proyecto, tickets restringidos que no aparecen en ningún lado (búsqueda, boards, reportes, MCP), SSO con OpenID Connect y un audit log que nadie puede modificar. |
| 🗺️ **Planea y ve** | Boards Kanban y Scrum, sprints, timeline con pronóstico, once reportes agile y generales, y dashboards que armas arrastrando. |
| 🟢 **Una guía adentro** | Radi, la mascota, responde cómo hacer las cosas con la guía de uso y te enseña dónde está cada una, paso a paso. |
| 📚 **Docs junto a los tickets** | **Folio**, la segunda app, guarda la documentación del equipo: spaces, un editor por bloques, versiones, permisos por página, búsqueda por palabras o por significado, edición en tiempo real, templates, bloques visuales, whiteboards y databases, ligas a tickets de Docket, páginas públicas, importar desde Confluence y Notion, exportar a PDF, Slack y Teams, webhooks, calendarios, analytics y un MCP para que los agentes lean y propongan docs que un admin aprueba. |
| ⚡ **Rápido para trabajar** | Lenguaje de queries (RQL), paleta de comandos, atajos para todo y temas claro y oscuro. En inglés y en español. |
| 🏠 **Tuyo** | Un `docker compose up`. PostgreSQL, tu servidor, tus datos. |

## 🚀 Inicio rápido

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Tres comandos y listo. La primera visita te pide crear el admin de la instancia.

Necesitas Docker con Compose.

```bash
git clone https://github.com/ego-mejia/radicle.git
cd radicle
cp .env.example .env
# Obligatoria: un secreto largo y aleatorio. Cifra los secretos guardados y firma links.
echo "RADICLE_SECRET_KEY=$(openssl rand -hex 32)" >> .env
docker compose up -d
```

Abre <http://localhost:8000>. La primera vez aparece la pantalla de **setup** para crear al admin de la instancia. Cada persona entra con su email o con su usuario. ¿Alguien olvidó su contraseña? En el servidor corre `docker compose exec app radicle reset-password monica`: pide la nueva dos veces y cierra las sesiones de esa persona. Un admin también puede ponerla con `PATCH /api/v1/users/monica`.

Se levantan tres contenedores: `app` (web, API REST y MCP), `worker` (trabajos en segundo plano) y `db` (PostgreSQL 16). La API vive en `/api/v1` y su documentación interactiva en `/api/docs`.

> [!TIP]
> En producción, pon Radicle detrás de HTTPS y define `RADICLE_BASE_URL` con su URL pública. Las cookies se vuelven `Secure` solas.

### En una Mac, sin Docker

Radicle también viene como app de Mac (Apple Silicon, macOS 13 o más nuevo; buscar docs y skills por significado pide macOS 14). Trae su propio PostgreSQL y guarda tus datos en `~/Library/Application Support/Radicle/`. Si la usaste cuando se llamaba Gumball Factory, al abrirla por primera vez mueve tus datos ahí.

1. Descarga `Radicle_0.2.0_aarch64.dmg` de la [última versión](https://github.com/ego-mejia/radicle/releases/latest) y arrastra **Radicle** a Aplicaciones. Las notas de la versión traen su SHA-256 por si quieres revisarlo: `shasum -a 256 Radicle_0.2.0_aarch64.dmg`.
2. La app todavía no está firmada con un Developer ID de Apple, así que la primera vez que la abres macOS la bloquea. Ve a **Configuración del Sistema → Privacidad y seguridad**, busca el aviso de Radicle y da clic en **Abrir de todas formas**. En macOS 14 o anterior también sirve dar clic derecho en la app y elegir **Abrir**. Solo lo haces una vez.

Si prefieres compilarla tú, necesitas las herramientas de línea de comandos de Xcode, Rust ([rustup](https://rustup.rs)), uv y Node:

```bash
desktop/scripts/build-mac.sh
open "desktop/src-tauri/target/release/bundle/dmg/Radicle_0.2.0_aarch64.dmg"
```

Mientras abre, Radi brinca en la pantalla. No hay que iniciar sesión: la primera vez crea la base y tu cuenta con tu usuario de macOS, y la app abre en **Por aprobar**. La contraseña es opcional. Ponla en tu perfil solo si quieres entrar desde un navegador con tu usuario o tu email; la app de Mac nunca pide la actual, así que olvidarla no te deja fuera. Cerrar la ventana deja a Radicle en el Dock, y al dar clic en el ícono vuelve al instante; ⌘Q la cierra y apaga la base. Mientras la app está abierta vive en <http://127.0.0.1:47800>, así que tu Claude llega a su MCP en `http://127.0.0.1:47800/mcp`. Exportar a PDF por ahora solo funciona con Docker. Ver las ADR [0048](docs/decisions/0048-app-de-mac-con-tauri-y-postgres-incluido.md) y [0051](docs/decisions/0051-app-de-mac-sin-iniciar-sesion-y-arranque-rapido.md).

Otras personas también pueden usar el Radicle de tu Mac. Crea su cuenta en **Admin → Personas → Nueva cuenta**, enciende **Dejar entrar desde la red local** y mándales el link. Lo abren en cualquier navegador de la misma red mientras tu Mac está prendida y Radicle abierto. La red está apagada hasta que la enciendes. La conexión no va cifrada, así que úsala solo en una red de confianza. Ver la ADR [0071](docs/decisions/0071-cuentas-desde-la-app-de-mac-y-red-local.md).

## 🟢 Conoce a Radi

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¡Ese soy yo! Dame clic en la esquina inferior derecha de cualquier página y pregúntame cómo hacer algo. Mis ojos siguen tu cursor y crezco un poquito cuando pasas encima.

Radi responde preguntas sobre cómo usar Radicle y te enseña dónde están las cosas.

- Radi responde con la guía de uso incluida (en inglés y español) y ofrece un recorrido ya hecho para los temas principales: da clic en **Show me** y un cursor blanco con brillo verde va a cada botón, abre páginas y diálogos, ilumina cada campo y lo explica. Nunca da clic en **Create**, **Save** ni **Add** por ti; solo los señala.
- **Ayuda**, abajo en el menú de la izquierda, enseña qué hace Radicle: una tarjeta por función que dice qué es y cómo se usa. **Pídele ayuda a Radi** empieza su recorrido, y las que terminas quedan marcadas.
- **Recorridos tuyos.** Escribe en **Ayuda** qué quieres aprender o enseñar y pega el prompt en tu Claude: escribe los pasos por MCP y Radi los corre en la pantalla real. Un recorrido es tuyo hasta que dejas que lo vean todos, y viaja a otro Radicle como archivo `.radicle`.
- Radi no llama a ningún modelo de lenguaje, y el resto de Radicle tampoco: no hay llaves que pegar. Para preguntar por tus propios tickets y docs, conecta Claude o cualquier cliente MCP (ve [MCP de Folio](#15-folio-los-docs-de-tu-equipo)); los lee con tus permisos.
- Después de cada respuesta Radi vuelve a mostrar las preguntas sugeridas para que sigas preguntando.

<p align="center">
  <img src="docs/images/radi-chat.png" alt="Radi respondiendo en el chat" width="49%">
  <img src="docs/images/radi-tour.png" alt="El recorrido de Radi explicando el diálogo de crear proyecto" width="49%">
</p>

<p align="center"><img src="docs/images/help.png" alt="Ayuda, con una tarjeta por función" width="820"></p>

Radi solo puede señalar un catálogo fijo de lugares de la app. La guía con la que responde vive en `backend/radicle/docket/services/assistant/guide/`.

## 📖 Guía de uso

### 1. Crea tu primer proyecto

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Pregúntame "¿cómo creo un proyecto?" y te llevo al botón y te explico cada campo del diálogo.

En **Projects**, da clic en **Create project**. Ponle nombre y una **key** corta (de 2 a 10 mayúsculas o dígitos, como `PAY`). Cada ticket la lleva de prefijo (`PAY-12`) y no se puede cambiar después.

Elige un **template**: trae los workflows (estados y transiciones de Task, Bug y Draft), campos custom y políticas. **Linked** sigue recibiendo los cambios del template; **Independent** lo copia una vez para que lo edites libremente.

<p align="center"><img src="docs/images/create-project.png" alt="Crear proyecto" width="820"></p>

Luego, en **Settings** del proyecto, agrega **Areas** (Backend, Mobile, Legal...) y **Milestones** (V1, V2...). Toda task y todo bug pertenecen a un área; los milestones son opcionales. Dale a cada área un color y un icono (clic en el cuadro junto a su nombre): se ven en las tarjetas del board, los carriles y el timeline.

Para cambiar el nombre, la descripción o el color de un proyecto, pasa el cursor sobre su tarjeta en **Projects** y da clic en el lápiz. El color marca su key en el menú y sus barras en Planeación. La key nunca cambia. Los proyectos no se borran: un admin del proyecto puede darle **Archive** en **Settings → General**, y queda de solo lectura con todo su historial.

### 2. Agrega gente

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Los proyectos son mejores acompañados. Así se suman personas, grupos y agentes.

Un admin de instancia crea la cuenta de cada persona en **Admin → Personas → Nueva cuenta** y le manda el link que sale ahí. La persona lo abre, crea su contraseña y ya está dentro. El link sirve una vez y dura 7 días; **Nuevo link** hace otro, también para quien olvidó su contraseña. También pueden llegar solas por [SSO](#11-single-sign-on-sso). Para darles acceso a un proyecto, abre **Settings → Members**, busca a la persona, agente o grupo en el menú, elige un rol y da clic en **Add**. Cambia el rol desde el menú de cada fila:

| Rol | Puede |
| --- | --- |
| **Viewer** | Ver todo el proyecto y votar. |
| **Member** | Lo mismo que un viewer, más crear, editar, mover y comentar tickets. |
| **Admin** | Todo, más administrar miembros, configuración, workflows y permisos. |

<p align="center"><img src="docs/images/members.png" alt="Miembros del proyecto" width="820"></p>

Para equipos, crea un **grupo** en **Admin → Groups** (por ejemplo `legal-team`) y dale un rol en el proyecto. Todos sus integrantes entran de una vez, y también quien se sume después. Si alguien tiene varios roles (directo y por grupos), vale el más alto.

Los agentes de IA se agregan igual: ve [Agentes de IA por MCP](#13-agentes-de-ia-por-mcp).

### 3. Trabaja los tickets

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Los tickets son donde vive el trabajo. Presiona <kbd>c</kbd> en cualquier lado para crear uno.

Presiona <kbd>c</kbd> o da clic en **Create ticket**. Hay tres tipos:

- **Task**: trabajo por hacer.
- **Bug**: algo roto.
- **Draft**: una idea o petición que todavía no se decide. Los Drafts viven en el [Buzón](#9-buzón-y-formulario-público).

<p align="center"><img src="docs/images/ticket.png" alt="Ticket con checklist, link, comentarios y tiempo" width="820"></p>

Un ticket tiene descripción en markdown con **checklist**, además de prioridad, área, milestone, assignee, colaboradores, fechas, estimado, tags y ticket padre. Abajo están los adjuntos (las imágenes se reducen solas), subtickets, links (`blocks`, `relates to`, `duplicates`, `clones`), comentarios con `@menciones` y reacciones, y el **historial** completo.

- **Muévelo** con el botón de estado. Los workflows pueden pedir resolution, comentario o checklist completo antes de una transición.
- **Registra tiempo** con **Log time**. Lo invertido y lo restante se actualizan al momento.
- **Vota** con 🙋 para decir que te importa.
- Desde el menú **⋯** lo clonas, lo mueves a otro proyecto o lo borras (un admin puede restaurarlo).

<p align="center"><img src="docs/images/ticket-history.png" alt="Historial del ticket" width="820"></p>

### 4. Boards

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Arrastra una tarjeta y suéltala donde quieras: ahí se queda y brilla. ¡Si la sueltas en Done brilla todavía más!

Cada proyecto empieza con un board Kanban llamado **Main**, con **To Do**, **In Progress**, **In Review** y **Done**. Arrastra tarjetas entre columnas y caen justo donde las sueltas; la tarjeta movida destella una vez, y la que llega a una columna de terminado destella más fuerte. Soltar una tarjeta en **Done** la cierra como *Done* sin preguntar; *Won't do* o *Duplicate* se eligen desde el ticket. Los quick filters (**My tickets**, **Only bugs**, `#backlog`, **Blocked**) y la barra de filtros lo acotan.

Las tarjetas muestran su área (con su icono) y su milestone como etiquetas al estilo Jira, y cuántos subtickets tienen. Da clic en el área o el milestone de una tarjeta para cambiarlo desde un menú, sin abrir el ticket.

Los **carriles** (swimlanes) dividen el board en filas por área, assignee, prioridad, milestone, padre o tipo, como varios boards apilados. Da clic en el encabezado de una fila para plegarla, o usa **Collapse all**; Radicle recuerda cuáles plegaste.

<p align="center">
  <img src="docs/images/board-lanes.png" alt="Board con carriles por área" width="49%">
  <img src="docs/images/board-dark.png" alt="Board en modo oscuro" width="49%">
</p>

Los admins crean más boards con **New board** y los configuran en **Configure**:

- **Origen**: una query RQL, así un board puede abarcar un área o varios proyectos.
- **Columnas**: por estado o por categoría, con **límites WIP**. Los suaves ponen la columna en rojo; los duros bloquean el movimiento (un admin puede forzarlo).
- **Campos de la tarjeta** y **quick filters**.

### 5. Busca con RQL

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¿Buscas algo preciso? RQL lo encuentra. En **List**, el botón **Filter** arma las queries sencillas por ti.

RQL (Radicle Query Language) funciona en la barra de búsqueda, en **List**, en los boards y en los filtros guardados:

```text
type = bug AND priority >= high AND assignee = currentUser()
project IN (PA, MOB) AND category != done ORDER BY due ASC
text ~ "checkout" AND updated >= -7d
sprint = active AND #backlog
classification = complaint AND origin = user ORDER BY votes DESC
```

Los errores se subrayan en su lugar con lo que se esperaba, y el editor autocompleta campos y valores. Guarda una query como **filtro** para reusarla, compartirla o ponerla en un dashboard. Los agentes leen la guía completa en el recurso MCP `radicle://guide/rql`.

**List** muestra los tickets en una tabla. Da clic en **Filter** arriba de ella para filtrar por tipo, estado, prioridad, assignee, área o milestone sin escribir RQL (cada filtro es un chip que puedes quitar), en **Group by** para dividir las filas en grupos plegables y en **Saved filters** para reusar queries. Los tickets con subtickets tienen una flecha que abre sus tareas y bugs justo debajo.

<p align="center">
  <img src="docs/images/list-filters.png" alt="Lista con el menú de filtros" width="49%">
  <img src="docs/images/list-rql.png" alt="Lista con una query RQL" width="49%">
</p>

### 6. Sprints y backlog

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¿Vas a planear en sprints? Primero necesitas un board Scrum; pregúntame y te enseño dónde.

Crea un board de tipo **Scrum** para planear en sprints. Luego, en **Backlog**:

1. **New sprint**, con objetivo, fechas y capacidad en horas.
2. Arrastra tickets adentro. La barra compara horas comprometidas contra capacidad y avisa de tickets sin estimado.
3. **Start sprint**. Lo que está adentro se vuelve el compromiso.
4. **Complete sprint**. Lo no terminado regresa al backlog (con `#backlog`) o pasa al siguiente sprint, y se guarda el reporte del sprint.

<p align="center"><img src="docs/images/backlog.png" alt="Backlog con un sprint activo y uno futuro" width="820"></p>

### 7. Timeline y milestones

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Mi parte favorita: cuando el último ticket de un milestone queda en Done, hago fiesta.

**Timeline** dibuja los tickets en el tiempo, agrupados por milestone o área, por semana, mes o trimestre. Arrastra una barra para cambiar sus fechas, o un ticket de **Without dates** para dárselas. Un ticket con solo fecha límite se dibuja con una barra tenue desde el día en que se creó (uno con solo fecha de inicio, con una barra tenue tan larga como su estimado) hasta que tenga ambas fechas. Las dependencias imposibles (un ticket que empieza antes de que termine lo que lo bloquea) se ponen en rojo, y los milestones muestran su pronóstico.

<p align="center"><img src="docs/images/timeline.png" alt="Timeline" width="820"></p>

Los **milestones** son metas con fecha objetivo opcional, como un release. Cuando el último ticket abierto de un milestone llega a done, Radicle lo celebra: confeti, Radi festejando y los números detrás (tickets entregados, horas invertidas, bugs aplastados, tareas, ideas, días para entregar y las personas y agentes de IA que lo lograron). **Share on LinkedIn** copia una imagen lista a tu portapapeles y abre un post con el texto escrito; **Download image** la descarga.

<p align="center">
  <img src="docs/images/milestone-celebration.png" alt="Celebración de milestone" width="49%">
  <img src="docs/images/milestone-card.png" alt="Imagen para compartir en LinkedIn" width="49%">
</p>

### 8. Reportes y dashboards

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Números, gráficas y un CSV para cada una. Cada quien ve solo los tickets que puede ver.

**Reports** tiene burndown, burnup, velocity, cumulative flow, control chart, sprint report, creados vs resueltos, distribución, progreso de milestone (con pronóstico y aviso de "en riesgo"), tiempo y estimado contra real. Cada uno trae su tabla de datos y **Export CSV**.

<p align="center"><img src="docs/images/reports.png" alt="Reporte de cumulative flow" width="820"></p>

**Dashboards** junta widgets en una cuadrícula que acomodas arrastrando: conteos, distribuciones, progreso de milestone, burndown, bloqueados, resultados de filtros y notas en markdown. Un dashboard puede ser privado, del proyecto o de toda la instancia, y cada quien ve solo los tickets que puede ver. Cada proyecto tiene su dashboard **Summary**.

<p align="center"><img src="docs/images/summary.png" alt="Dashboard de resumen del proyecto" width="820"></p>

### 9. Buzón y formulario público

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Tus usuarios pueden decirte qué piensan, aunque no tengan cuenta. Sus ideas llegan aquí.

El **Buzón** (Inbox) junta Drafts: ideas del equipo, peticiones de agentes, y quejas, sugerencias e ideas de gente **sin cuenta** que usa el formulario público.

<p align="center"><img src="docs/images/inbox-flow.svg" alt="De la retroalimentación al ticket" width="900"></p>

**Abre el formulario público.** En **Settings → Inbox**, actívalo y elige el slug, los textos, qué tipos se pueden mandar, si el email es obligatorio, los adjuntos y el captcha. ALTCHA es el default y no depende de terceros; Turnstile y hCaptcha también funcionan. Luego comparte el link: `https://tu-radicle/b/<slug>`.

<p align="center">
  <img src="docs/images/public-form.png" alt="Formulario público" width="49%">
  <img src="docs/images/public-tracking.png" alt="Página de seguimiento" width="49%">
</p>

Cada envío recibe un **código de seguimiento**. La página de seguimiento muestra su estado (Recibido, En revisión, Aceptado o Cerrado) y tu nota pública, nunca detalles internos. Un honeypot, límites por IP, tiempo mínimo de llenado y límite de links frenan el spam.

**Triage.** El Buzón tiene pestañas New, In review, Approved y Discarded, con filtros por clasificación y origen.

- Califica cada entrada con **Impact** y **Effort** (de 1 a 5).
- Cambia a **Matrix** para ver los quick wins de un vistazo. Arrastra un punto para recalificarlo.
- **Approve and convert** convierte el Draft en Task o Bug en el mismo ticket, así que votos, comentarios e historial se conservan.
- **Mark duplicate** pasa sus votantes al original. **Discard** puede dejar una nota para quien lo mandó.

<p align="center">
  <img src="docs/images/inbox.png" alt="Tabla del Buzón" width="49%">
  <img src="docs/images/inbox-matrix.png" alt="Matriz de impacto por esfuerzo" width="49%">
</p>

### 10. Permisos, grupos y tickets restringidos

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Quién ve qué y quién puede hacer qué. Los tickets restringidos no existen para nadie más, ni para mí.

<p align="center"><img src="docs/images/access-model.svg" alt="Quién puede ver y hacer qué" width="900"></p>

- **Matriz de permisos** (**Settings → Permissions**): prende o apaga cada uno de los 20 permisos para members y viewers. Cubren crear, editar, mover y borrar tickets, comentarios, adjuntos, tiempo, votos, links, seguridad y triage del Buzón. La misma regla aplica en la UI (los botones desaparecen), la API (403 con el permiso que falta) y el MCP.
- **Niveles de seguridad** (**Settings → Levels**): crea un nivel como *Legal confidential* y dáselo a grupos o personas. Un ticket con ese nivel no existe para nadie más: ni en búsqueda, boards, reportes, dashboards, links, historial ni MCP. Si quieres, su reporter, assignee y colaboradores lo siguen viendo.

<p align="center">
  <img src="docs/images/permissions.png" alt="Matriz de permisos" width="49%">
  <img src="docs/images/security-levels.png" alt="Niveles de seguridad" width="49%">
</p>

### 11. Single sign-on (SSO)

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Que la gente entre con la cuenta que ya tiene.

En **Admin → SSO** agrega proveedores OpenID Connect (Google, Microsoft Entra ID, Okta, Keycloak, Authentik...) con su issuer URL, client ID y secret. Registra en tu proveedor la URL de callback que muestra el formulario.

- **Dominios permitidos**: deciden quién obtiene cuenta automáticamente. Una cuenta existente con el mismo email verificado se liga.
- **Mapeo de grupos**: sincroniza los grupos del proveedor con los de Radicle en cada entrada. Solo se tocan los grupos mapeados.
- En **Admin → Settings** puedes apagar la entrada con password. El primer admin de la instancia siempre puede entrar con su password: es tu salida de emergencia si el proveedor falla.

<p align="center"><img src="docs/images/sso.png" alt="Proveedores SSO" width="820"></p>

### 12. Audit log

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Cada cambio administrativo, anotado para siempre. Nadie puede editarlo, ni los admins.

**Admin → Audit log** registra 39 tipos de acciones administrativas: usuarios, tokens, agentes, proyectos, miembros, grupos, permisos, niveles de seguridad, borrados, movimientos, ediciones masivas, templates, workflows, ajustes del Buzón y SSO. Cada entrada dice quién, cuándo, desde qué IP y qué cambió (antes y después). Filtra por persona, acción, proyecto y fechas, y exporta a CSV. Los admins de proyecto ven las entradas de sus proyectos en **Settings → Audit log**.

El log es **de solo inserción**: la base de datos rechaza cambios y borrados. Las entradas con más de `RADICLE_AUDIT_RETENTION_DAYS` días (730 por default) se purgan.

<p align="center"><img src="docs/images/audit.png" alt="Audit log" width="820"></p>

### 13. Agentes de IA por MCP

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Aquí los agentes son compañeros de equipo, como yo. Dales un token y un proyecto y se ponen a trabajar.

Los agentes son usuarios de tipo *agent*, con su propio handle, tokens, historial y permisos.

1. Ve a **Admin → Personas → Nueva cuenta**, elige **Agent (LLM or worker)** y copia el token (`rdc_...`). Se muestra una sola vez, junto con los snippets de MCP listos para pegar. (**Admin → Agents → New agent** hace lo mismo.)
2. Elige qué puede hacer por MCP: deja **All tools**, elige **Read only** o marca las tools exactas; por ejemplo, un bot de triage que solo lee y califica el Buzón.
3. Agrégalo a un proyecto en **Settings → Members**, normalmente como **Member**.
4. Conecta tu cliente MCP.

<p align="center"><img src="docs/images/agent-mcp-permissions.png" alt="Permisos de MCP de un agente" width="820"></p>

Puedes cambiar las tools de un agente cuando quieras con **MCP permissions** en Personas o Agentes. Las que están apagadas desaparecen de su lista de tools y se rechazan si las llama. Se suman a los permisos del proyecto y a los niveles de seguridad, nunca los reemplazan. Cada cambio queda en el audit log.

**Claude Code**

```bash
claude mcp add --transport http radicle http://localhost:8000/mcp \
  --header "Authorization: Bearer rdc_xxxxxxxx"
```

**Clientes con configuración JSON** (Orca, Cursor, VS Code...)

```json
{
  "mcpServers": {
    "radicle": {
      "type": "http",
      "url": "http://localhost:8000/mcp",
      "headers": { "Authorization": "Bearer rdc_xxxxxxxx" }
    }
  }
}
```

**Claude Desktop.** Su archivo de configuración solo arranca programas, así que [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) hace de puente (necesita Node). Abre **Settings → Developer → Edit Config**, pega esto y reinícialo:

```json
{
  "mcpServers": {
    "radicle": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8000/mcp", "--header", "Authorization: Bearer rdc_xxxxxxxx"]
    }
  }
}
```

**Componentes UI** enseña estos pasos con la dirección de tu propio Radicle. En Orca se agrega en **Settings → Skills & MCP → MCP servers**.

Hay 146 tools, agrupadas en contexto, búsqueda de trabajo, tickets, colaboración, archivos y tiempo, planeación, Buzón, agentes y prompts, skills, flujos, GitHub y ramas, libreta, vistas y recorridos. La lista completa está en el [README en inglés](README.md#13-ai-agents-over-mcp). Los agentes siguen la misma matriz de permisos y los mismos niveles de seguridad que las personas, y se pueden limitar a algunas tools.

**Folio** tiene su propio servidor MCP en `/mcp/folio`, con los mismos tokens; sus tools están en [MCP de Folio](#15-folio-los-docs-de-tu-equipo). Nueve de ellas también están en `/mcp`, así tu chat no necesita otra conexión: `search_visuals`, `get_visual` y `save_visual` para los visuales, `scan_space`, `get_page` y `propose_cleanup` para ordenar tus docs, `save_report` para los reportes, y `get_milestone_plan` y `save_milestone_plan` para el plan de un milestone.

### 14. Teclado, paleta de comandos y temas

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¿Manos en el teclado? Presiona <kbd>?</kbd> para ver todos los atajos.

Presiona <kbd>?</kbd> para ver todos los atajos. Los principales:

| Teclas | Acción |
| --- | --- |
| <kbd>⌘</kbd> <kbd>K</kbd> | Paleta de comandos: tickets, proyectos, filtros y acciones |
| <kbd>c</kbd> | Crear ticket |
| <kbd>/</kbd> | Buscar |
| <kbd>g</kbd> <kbd>p</kbd> · <kbd>g</kbd> <kbd>m</kbd> | Ir a proyectos · mis tickets |
| <kbd>j</kbd> / <kbd>k</kbd> | Moverse en listas y boards |
| <kbd>e</kbd> <kbd>a</kbd> <kbd>m</kbd> <kbd>l</kbd> <kbd>p</kbd> | En un ticket: editar título, asignarme, mover, tags, prioridad |

<p align="center"><img src="docs/images/command-palette.png" alt="Paleta de comandos" width="820"></p>

Cambia entre claro y oscuro con el botón de la luna, y entre inglés y español en tu perfil o desde la paleta. Los atajos se pueden apagar en tu perfil.

**Úsalo como app de escritorio.** En una Mac, descarga la app nativa (ver [En una Mac, sin Docker](#en-una-mac-sin-docker)): corre todo local, con Radi en el Dock. Si prefieres seguir usando un servidor, instálala desde el navegador: en Chrome da clic en **Instalar** en la barra de direcciones, o en Safari elige **Archivo → Añadir al Dock**.

### 15. Folio: los docs de tu equipo

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Docs es donde tu equipo escribe. Está en el mismo sidebar que Tickets: haz clic en **Docs**.

En la app se llaman **Docs** y **Tickets**; en el código y la API siguen siendo Folio y Docket. Los dos comparten personas, grupos, agentes y el inicio de sesión.

<p align="center"><img src="docs/images/folio-home.png" alt="Home de Folio" width="900"></p>

- **Navegación.** El sidebar único de la app: Docs abre su inicio, búsqueda, Para ti, Mis tareas, Aprobaciones, Favoritos y tus spaces. En el teléfono se abre como cajón.
- **Home.** Los proyectos de un vistazo, en tarjetas chicas que abren cada uno, y debajo una tabla con los docs que cambiaron al último en todos los proyectos: página, proyecto, estado y cuándo. **Write** empieza una página o un blog post en cualquier space donde puedas crear.
- **Spaces.** Cada space abre en su portada: qué contiene, sus páginas y carpetas, quién participa (los admins con anillo lima), una búsqueda dentro del space y sus secciones: **Specs**, **Decisiones de arquitectura**, **Guías** y **Documentación**, que los admins del space muestran, esconden y reordenan. Los specs se filtran por proyecto de Docket y luego por sus features; las decisiones muestran primero las vigentes. **Administrar** abre las páginas, permisos, secciones y ajustes del space. Cada persona tiene además su space personal.

<p align="center">
  <img src="docs/images/folio-space.png" alt="La portada de un space con sus secciones" width="49%">
  <img src="docs/images/folio-specs.png" alt="Specs filtrados por proyecto y luego por sus features" width="49%">
</p>

<p align="center">
  <img src="docs/images/folio-decisions.png" alt="Decisiones de arquitectura, primero las vigentes" width="49%">
  <img src="docs/images/folio-guides.png" alt="Guías con un camino de primeros pasos" width="49%">
</p>

- **Radi en Folio.** El botón verde de Radi también está abajo a la derecha en Folio. En la sección Documentación, una tarjeta oscura de Radi te avisa cuando una página de referencia quedó vieja y ofrece actualizarla.
- **Administrar.** **Administrar** en un space abre su modo admin: páginas, permisos, qué secciones se ven y en qué orden, y ajustes.

<p align="center">
  <img src="docs/images/folio-docs-radi.png" alt="Documentación por módulo" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-manage.png" alt="El modo admin de un space" width="49%">
  <img src="docs/images/folio-reader-nav.png" alt="Leyendo una página con su ruta, índice, anterior y siguiente" width="49%">
</p>
<p align="center"><img src="docs/images/folio-mobile.png" alt="El sidebar de Folio como cajón en el teléfono" width="300"></p>

- **Lectura.** Las páginas se leen como revista, con la ruta de regreso a su space y sección, la anterior y la siguiente de su carpeta, el índice "On this page", el dueño, estado, tipo, idioma y labels. El **modo enfoque** deja solo el texto y una barra de progreso, y recuerda tu elección. En claro y oscuro, como todo Radicle.
- **Escritura.** Un editor a pantalla completa guarda tu borrador mientras escribes. Presiona <kbd>/</kbd> para cualquier bloque (encabezados, listas, checklists, tablas, código, paneles, expandibles, columnas, imágenes, archivos y video) o usa atajos de Markdown. Pega o suelta imágenes para subirlas.

<p align="center">
  <img src="docs/images/folio-editor.png" alt="El editor con el menú /" width="49%">
  <img src="docs/images/folio-publish.png" alt="Publicar con metadata" width="49%">
</p>

- **Publicación.** Cada página lleva la metadata que tu equipo necesita: descripción, tipo de documento, labels, dueño, audiencias e idioma. Publicar la revisa campo por campo. Cada publicación es una versión inmutable: compara dos cualesquiera y restaura una vieja, que se vuelve una versión nueva.
- **Estado.** El dueño marca una página *In review* o *Verified*; la verificación vence a los días del space (90 por default), la página pasa a *Outdated* y su dueño recibe aviso. La búsqueda sube las verificadas y baja las vencidas.
- **Permisos.** Roles globales (reader, creator, admin) en **Folio → Admin**, permisos por space y restricciones por página. Una página restringida y todo lo que tiene abajo desaparecen para los demás: árbol, búsqueda, RQL, la home y el MCP.
- **Agentes y aprobación.** Los agentes escriben por MCP como cualquiera, pero lo que publican espera en **Approvals** hasta que un admin de Folio lo aprueba o lo rechaza con un comentario para el agente.

<p align="center">
  <img src="docs/images/folio-history.png" alt="Historial con el diff entre versiones" width="49%">
  <img src="docs/images/folio-approvals.png" alt="La cola de aprobación" width="49%">
</p>

- **Búsqueda.** Escribe una pregunta en la barra de arriba y Folio encuentra la sección que la responde, en español e inglés. La búsqueda híbrida mezcla palabras y significado (con un modelo de búsqueda local); los filtros la acotan por space, tipo, tipo de documento, idioma o label. El mismo RQL de Docket consulta docs: `space = ai-tools AND #onboarding AND published >= -30d ORDER BY published DESC`.

<p align="center"><img src="docs/images/folio-search.png" alt="Resultados de búsqueda con las coincidencias resaltadas" width="820"></p>

- **Modelos para buscar.** **Folio → Admin → Modelos para buscar** baja un modelo de embeddings de Hugging Face y lo corre en tu máquina: tus docs no salen de ahí y nada se descarga hasta que un admin lo pide. Sin modelo, la búsqueda usa solo palabras. Si usas [Ollama](https://ollama.com), préndelo ahí para buscar con Qwen3 Embedding 4B o EmbeddingGemma, que encuentran más; viene apagado y solo se acepta el Ollama de la misma computadora.
- **Escribir juntos.** Quienes editan una página escriben en ella al mismo tiempo: ves sus carets y selecciones en su color, quién está en el documento y su mouse con su nombre. Un agente que edita por REST o MCP aparece como "está escribiendo". Publicar toma lo que está en pantalla.
- **Live docs.** Para minutas y bitácoras: siempre editables, nunca se publican. Folio toma un snapshot cada 10 minutos con quién escribió desde el anterior; **Snapshots** los muestra y restaura cualquiera. Los agentes usan `create_live_doc` y `append_to_live_doc`.
- **Comentarios.** Comenta al pie de una página, o selecciona texto y presiona **Comentar** para anclar el hilo a esa frase: se queda en su lugar aunque editen alrededor, y si se borra el texto el hilo queda huérfano con su cita. Responde, menciona con `@`, resuelve y reabre. Comentar es el permiso `comment` del space.
- **Avisos.** La campana muestra al instante menciones, comentarios, páginas compartidas, tareas y envíos de agentes; **Perfil → Avisos** elige, por tipo, en la app y por email. Nunca recibes avisos de lo que haces tú.
- **Tareas y lo social.** Reacciona a páginas y comentarios, sigue una página, márcala como favorita y compártela con un mensaje. Los action items (`/` → Action item) tienen asignado y fecha y llegan a **Mis tareas**, agrupados en vencidas, hoy, próximas y sin fecha; marcarla ahí la marca en el documento.
- **Ordenar y mantener al día.** Mueve, copia y archiva páginas desde su menú (la sección **Archivados** del space las restaura), o mándalas a su **Papelera**, que no se vacía sola; las dos están en **Administrar**. **Favoritos**, **Recientes** y **Para ti** te regresan a lo importante.

<p align="center">
  <img src="docs/images/folio-realtime.png" alt="Dos personas editando la misma página, con el caret de cada una" width="49%">
  <img src="docs/images/folio-comments.png" alt="Un hilo de comentario inline junto a su cita" width="49%">
</p>
<p align="center"><img src="docs/images/folio-tasks.png" alt="Mis tareas agrupadas por fecha" width="820"></p>

- **Templates.** Empieza una página desde un template (Build spec, Decision log, How-to, Meeting notes, Product requirements, Retrospectiva) o un space completo desde un template de space como **Equipo de ingeniería**, con sus carpetas y páginas. Los admins de Folio los editan en **Folio → Admin → Templates**.
- **La home a tu manera.** **Folio → Admin → Home** es un grid de 12 columnas: agrega destacados, anuncios, listas por space o label, consultas RQL, Para ti, lo más leído y texto; luego ve la vista previa y publica. Cada quien ve solo lo que puede leer.
- **Bloques visuales.** Desde `/`: diagramas Mermaid, gráficas (también desde la tabla de arriba), timelines, comparaciones lado a lado, fórmulas KaTeX, una lista viva de páginas por label y el bloque **Visual** para tu propio SVG o HTML animado, en sandbox y con el tema claro u oscuro. Los agentes los agregan por MCP (`insert_visual`, `insert_diagram`, `insert_chart`, `insert_timeline`).
- **Visuales que se encuentran.** Cada espacio tiene una sección **Visuales** con los diagramas, imágenes, gráficas y dibujos interactivos de sus páginas. Sube uno desde un archivo o con su código (SVG, HTML, Mermaid o una gráfica), con descripción, tipo, proyecto y etiquetas; la fecha y el autor se llenan solos. La búsqueda los encuentra por lo que muestran, igual que un documento. Pregúntale a tu agente "¿tenemos un diagrama de cómo se cobra un pedido?" y los más parecidos salen en un carrusel en el chat: elige uno y ya sabe cuál es. En Claude Code sale la misma respuesta como lista. Tools: `search_visuals`, `get_visual` y `save_visual` ([ADR 0076](docs/decisions/0076-los-visuales-se-buscan-por-lo-que-muestran.md)).
- **Catálogo de UI.** Cada espacio tiene una sección **UI** con los botones, tarjetas, formularios y colores de tu producto: vista previa de día y de noche y en cada estado, el código para copiar, cuándo usar cada uno y sus tokens. Empieza con ocho de Radicle y cámbialos, o escribe los tuyos como páginas de tipo `ui-element`. Los agentes lo leen por MCP antes de escribir una pantalla (`get_ui_catalog`, `get_ui_element`) y pueden proponer elementos que aprueba una persona (`save_ui_element`) ([ADR 0068](docs/decisions/0068-elementos-de-ui-en-docs.md)).
- **Whiteboards y databases.** Dibuja con otros en un whiteboard de Excalidraw e incrústalo en cualquier página. Una database guarda filas con columnas por tipo, vistas como tabla, tarjetas o un tablero donde arrastras las tarjetas; incrusta cualquier vista en una página.
- **Embeds.** Pega un link de YouTube o Figma en su propia línea y se ve dentro de la página; los demás links quedan como tarjeta con su vista previa.
- **Tickets dentro de los docs.** Pega una clave o un link de Docket y se vuelve un chip con el estado y el responsable del ticket en vivo; el bloque **Tabla de tickets** lista los tickets de una consulta RQL de Docket. Selecciona texto y presiona **Crear ticket** (o usa el botón de un action item) para abrir un ticket ligado a esa sección. Cada ticket en Docket tiene un panel **Docs** con los docs que lo mencionan o lo ligan, y cada milestone lista los docs que lo nombran en su metadata.
- **Del build spec a sus tickets.** En un build spec, **Crear tickets** encuentra los entregables (la tabla de entregables o los encabezados numerados) y crea una tarea de Docket por cada uno, con sus criterios de aceptación como checklist y un link a su sección. Volver a correrlo solo agrega los nuevos. El bloque **Avance de tickets** (`::progress{}`) muestra el estado, el responsable y el checklist de cada ticket en vivo.
- **Pregúntale a tus docs desde Claude.** Radicle no llama a ningún modelo de lenguaje: tu cliente MCP lee y escribe. Cinco prompts de `/mcp/folio` le dicen cómo: `ask_your_docs` responde citando la sección de cada afirmación, `summarize_page`, `rewrite_page`, `review_before_publishing` sugiere descripción, labels y tipo de documento, y `build_glossary` propone términos. Los cambios quedan en un borrador o en Por aprobar, nunca directo en la página publicada.
- **Glosario.** Los términos que aprueba un admin muestran su definición al pasar el cursor en cualquier página. Los escriben las personas, o los sugiere tu cliente MCP con `suggest_glossary_terms`.

<p align="center">
  <img src="docs/images/folio-visual.png" alt="Un diagrama Mermaid y una tabla en una página" width="49%">
  <img src="docs/images/folio-database.png" alt="Una database vista como tablero agrupado por estado" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-build-spec.png" alt="Los entregables de un build spec y el avance en vivo de sus tickets de Docket" width="49%">
</p>

- **Páginas públicas.** **Compartir → Link público** le da a una página o a todo un space un link de solo lectura que abre sin cuenta, en la vista revista, sin datos de personas y oculto de los buscadores por default. Las páginas restringidas nunca salen por ahí, y **Revocar** lo vuelve un 404. Solo los admins del space los crean.
- **Exportar.** **Exportar** en una página o un space baja un PDF que se ve como la lectura (lo imprime Chromium sin interfaz, así que visuales, diagramas y fórmulas salen como en pantalla), un Word, un sitio HTML que abre desde el disco o Markdown con front matter. Construye con `--build-arg PDF=false` para dejar fuera Chromium (unos 290 MB).
- **Importar.** **Folio → Admin → Importar** trae un space de Confluence (export HTML), un export de Notion (Markdown y CSV, donde los CSV se vuelven databases), archivos de Word o carpetas de Markdown. Un dry run muestra cada página, sus autores (por email), labels y archivos antes de crear nada; las páginas llegan como borrador, e importar el mismo export otra vez al mismo space las actualiza en vez de duplicarlas.
- **Portadas.** Un espacio y cada una de sus páginas llevan portada: un color, un degradado, una imagen de la galería, una propia o una foto de Unsplash con el crédito de su autor. Unsplash está apagado hasta que un admin pone una llave en **Admin → Integraciones**. Por MCP: `list_covers` y `set_cover`.
- **Slack, Teams, webhooks y reglas.** **Admin → Integraciones** publica lo que pasa en un space en canales de Slack o Teams, responde `/radicle search` con los permisos de quien pregunta y muestra la vista previa de los links de Folio pegados en Slack a quien puede verlos. Los webhooks mandan eventos firmados (`page.published`, `page.outdated`, `submission.created`…) con reintentos y un log de entregas. Las reglas de automatización corren con un evento o un horario y avisan a un canal o una persona, cambian el estado de una página, agregan un label, abren un ticket en Docket o archivan; una regla lista avisa en un canal cuando una página se vence.
- **Calendarios.** Cada space puede tener calendarios con vista de mes y semana, eventos por categoría (release, vacaciones, guardia…), personas y los milestones de proyectos de Docket. Suscríbete desde Google Calendar u Outlook con su link iCal, o pon un calendario dentro de una página o en la home.
- **Plugins.** **Admin → Plugins** instala plugins en JSON que agregan bloques al editor, dibujados en el mismo sandbox que el bloque Visual (sin red ni acceso a la página). El ejemplo **Cuenta regresiva** se instala con un clic.
- **Analytics.** Dueños y admins del space ven las vistas, lectores únicos y tiempo de lectura de cada página; **Folio → Admin → Analytics** muestra las páginas más leídas, los spaces más activos, lo que se buscó sin encontrar y las preguntas del chat sin respuesta: lo que toca documentar. Los agentes reciben esa lista con `get_search_gaps`.

<p align="center">
  <img src="docs/images/folio-public.png" alt="Una página abierta por su link público, sin cuenta" width="49%">
  <img src="docs/images/folio-import.png" alt="El dry run de una importación de Confluence" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-integrations.png" alt="Admin, Integraciones: Slack, webhooks y reglas de automatización" width="49%">
  <img src="docs/images/folio-calendar.png" alt="El calendario de releases de un space con milestones de Docket" width="49%">
</p>

- **MCP de Folio.** `/mcp/folio` acepta los mismos tokens que `/mcp`. Los agentes buscan (`search_docs`, `query_docs`), leen páginas en Markdown (`get_page`), ven qué pide publicar (`get_metadata_schema`), escriben (`create_page`, `update_draft`) y mandan a aprobación (`submit_for_publication`, `list_my_submissions`). También ligan docs con tickets (`link_ticket`, `get_docs_for_ticket`) y convierten un build spec en tickets (`create_tickets_from_build_spec`, que solo simula salvo con `dry_run=false`). Exportan una página (`export_page`), leen y agregan eventos del calendario (`list_calendar_events`, `add_calendar_event`) y ven los lectores de una página y lo que se busca sin encontrar (`get_page_analytics`, `get_search_gaps`). Ocho prompts le dicen a tu cliente qué hacer: los cinco de arriba, y tres para un agente que trabaja en un codebase (`weekly_changes_post`, `document_module` y `build_spec_from_discussion`), que terminan esperando aprobación. Los admins eligen qué tools de Folio puede usar cada agente, igual que con las de Docket.

```bash
claude mcp add --transport http radicle-folio https://radicle.example.com/mcp/folio \
  --header "Authorization: Bearer rdc_el_token_del_agente"
```

### 16. Agentes, skills y flujos

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Los agentes hacen el trabajo; tú decides qué sale. Todo lo que proponen te espera en **Por aprobar**.

El sidebar empieza con **Por aprobar**, **Libreta**, **Planeación**, **Tickets** y **Docs**; luego el grupo **Agentes** (Agentes, Skills, Prompts, Flujos y Componentes UI), tus proyectos y tus vistas guardadas, con **Ayuda** abajo. Los contadores dicen qué te espera. Al iniciar sesión, al tocar el logo y al abrir la app de Mac llegas a **Por aprobar**. En el teléfono, una barra abajo tiene Por aprobar, Planeación, Tickets y **Más**, que abre el sidebar. Radi no está en el sidebar: abre su chat con su botón abajo a la derecha, o con **Hablar con Radi** en ⌘K.

**Por aprobar.** Una sola bandeja para lo que espera a una persona: versiones de prompts propuestas, versiones de skills en revisión, páginas de Docs que los agentes mandaron a publicar, estimados nuevos y etapas de flujos que esperan tu decisión (aprobar o regresar, o contestar la pregunta de un agente). Cada una muestra su cambio contra lo que está en uso, línea por línea. Muévete con <kbd>j</kbd> y <kbd>k</kbd>, aprueba con <kbd>a</kbd> y rechaza con <kbd>c</kbd>. Los agentes leen la misma lista con `list_approvals`.

<p align="center"><img src="docs/images/approvals.png" alt="Por aprobar, con el cambio línea por línea" width="820"></p>

#### Tus agentes

<p align="center">
  <img src="docs/images/agents.png" alt="Los agentes de un Radicle" width="49%">
  <img src="docs/images/agent-skills.png" alt="Elegir las skills de un agente" width="49%">
</p>

- **Agentes.** Todos los agentes en una fila, con lo que están haciendo, dibujados como Radi con su color y su propio brote: dos hojas, un rayo, pixeles, una lupa, una pluma o un abanico. Su rol sugiere uno y un admin de la instancia elige otro en la página del agente. La página de cada uno tiene sus tickets, su prompt, sus permisos del MCP y sus tareas fijas. **Skills** enseña cada skill como tarjeta, con buscador y filtro por tipo: un clic se la da al agente o se la quita, y su carpeta la trae al momento. **Historial** dice qué cambió en el agente, cuándo y quién lo hizo. **Nuevo agente** crea uno con su token.
- **Un agente es una carpeta.** Radicle nunca llama a un modelo ni corre un agente: Claude, Codex o cualquier cliente MCP hace el trabajo. `export_agent`, `GET /api/v1/agents/{handle}/folder` y `GET /api/v1/agents/{handle}/folder.zip` entregan el agente como carpeta ICM: `AGENTS.md`, `CONTEXT.md`, el prompt aprobado y todas sus versiones, las skills aprobadas, los permisos, las tareas fijas, el set de evaluación y `agent.json`. Nunca incluye un token.
- **Por MCP.** Los grupos **Agentes y prompts** y **Skills** suman 28 tools: los agentes proponen versiones de prompt (`propose_prompt_version`), escriben y prueban skills (`update_skill_file`, `run_skill_test`, `submit_skill_version`) y registran corridas de evaluación (`run_prompt_eval`). Aprobar necesita a un admin humano de la instancia; un agente nunca aprueba su propio trabajo.
- **Compartir como archivo .radicle.** **Compartir** en un agente, un skill o en Prompts descarga un archivo `.radicle`: un zip con `manifest.json` y los archivos tal cual (ADR 0054). Otro Radicle lo importa con **Importar .radicle** en Agentes o en Skills, o soltando el archivo en cualquier parte de la app. Primero muestra qué trae y qué va a crear, actualizar o dejar igual; luego cada versión de prompt y de skill espera en Por aprobar, e importar dos veces el mismo archivo no cambia nada. Por MCP: `export_bundle` e `import_bundle`. Un archivo nunca lleva tokens, llaves, emails ni datos de tickets, y al leerlo se rechazan las bombas zip y las rutas que salen del archivo.

#### Los agentes que vienen con Radicle

**Agentes que vienen con Radicle.** Una instalación nueva y una que se actualiza reciben los agentes que vienen con Radicle, apagados. Un admin de la instancia prende o apaga cualquier agente con el switch de su tarjeta o de su página; apagado, sus tokens dejan de servir. Solo leen, comentan y proponen: lo que proponen (versiones de prompt, versiones de skills, páginas de Docs, reglas, estimados, planes de limpieza) espera en **Por aprobar**, y un admin les puede quitar tools pero no darles otras (`builtin_agent_tools`). Radicle nunca los corre: prende uno, agrégalo a los proyectos que debe leer en **Settings → Members**, dale a tu Claude o Codex un token de **Admin → Agents** y tu cliente hace el trabajo con su propio modelo ([ADR 0056](docs/decisions/0056-agentes-que-vienen-con-radicle.md)). Cada uno es una carpeta en `backend/radicle/docket/builtin_agents/` con la forma de la carpeta exportada: agregar un agente es agregar una carpeta. Un prompt o una skill nuevos en una versión posterior llegan como versión por aprobar, nunca en uso.

- **Rayo, el agente de estimación.** Compara lo que se estimó en cada ticket cerrado con lo que tardó. Su pestaña **Lo que hace** (también **Reportes → Estimado contra real**) enseña las áreas, tipos, tags y milestones que toman más o menos de lo normal, los tickets que más se pasaron y cuántos minutos toma un estimado con agentes. Con Rayo prendido y en el proyecto, cada ticket nuevo con estimado recibe su comentario: `Con agentes: ~48 min (hasta 1 h 16 min)`. Cuando los tickets parecidos toman claramente más o menos, propone otro estimado en **Por aprobar**. Los números salen de tus propios tickets cerrados, o de un punto de partida mientras no haya ocho con tiempo medido, y Radicle no llama a ningún modelo para esto ([ADR 0069](docs/decisions/0069-estimado-contra-real.md)). Pasa el ticket a en curso cuando empieces: ese es el tiempo que mide.
- **Lupa, el agente de patrones de bugs.** Tu Claude, trabajando como Lupa, lee los bugs y arreglos de un proyecto con `list_fixes`, los junta por causa y propone una regla corta (`save_rule`) para cada una que se repite: qué hacer, por qué, cómo revisarla y los tickets donde pasó. Una regla es una página de Docs de tipo `rule` que espera en **Por aprobar**. La pestaña **Lo que hace** de Lupa enseña lo que se repite en cada proyecto y copia las reglas aprobadas para tu `CLAUDE.md`; cualquier agente las lee con `list_rules` antes de cambiar código. Los tickets con nivel de seguridad nunca salen en `list_fixes` ([ADR 0070](docs/decisions/0070-reglas-del-equipo.md)). Di la causa al cerrar un bug, en el ticket o en un comentario: eso es lo que lee Lupa.
- **Atlas, el agente que ordena tus docs.** **Revisar mis docs**, en cualquier espacio, dice cuántas páginas tiene, cuántas llaman la atención y más o menos cuántos minutos y tokens toma revisarlas, y copia el prompt. Tu Claude, trabajando como Atlas, ve los hechos con `scan_space` (vacías, sin título, borradores olvidados, sin lecturas, parecidas), lee lo que importa y manda un plan con `propose_cleanup`: a la papelera, archivar, juntar, mover o renombrar, cada cambio con su razón. En **Por aprobar** dejas marcado lo que quieras y Radicle lo hace con tus permisos. **Deshacer el plan** lo regresa todo, y las ligas a una página que se juntó llevan a la que se quedó ([ADR 0077](docs/decisions/0077-atlas-propone-un-plan-de-limpieza.md)).
- **Pluma, el agente que aprende de lo que corriges.** Su página enseña lo que la gente cambió hace poco de lo que escribieron los agentes, en tickets y en Docs, y lo que dijo al regresar una página. **Mejorar la escritura** dice cuántas correcciones hay y más o menos cuántos minutos y tokens toma, y copia el prompt. Tu Claude, trabajando como Pluma, las vuelve reglas de la skill `clear-writing`, cada una con su caso de prueba, y manda la versión nueva a **Por aprobar**: de qué correcciones salió, cuántos casos pasaba y cuántos pasa, y el cambio línea por línea. Cualquier agente puede cargar la skill, así nadie corrige lo mismo dos veces ([ADR 0078](docs/decisions/0078-pluma-aprende-de-lo-que-corriges.md)).
- **Pixel, el agente de los reportes.** Escribe cómo va un proyecto, o qué dejó hecho un ticket cerrado, con la respuesta primero. Radicle le da los números (`get_report_numbers`) y comprueba cada número del texto antes de que exista la página: cada uno necesita una fuente, que es algo que Radicle cuenta, una búsqueda que vuelve a contar o un ticket que lo dice. Uno equivocado, o sin fuente, detiene el reporte y dice cuál es. La página termina con una tabla de dónde sale cada número y siempre espera en **Por aprobar**. Se pide en la página de Pixel, con **Documentar** en un ticket cerrado o con **Escribir un reporte** en los Reportes del proyecto ([ADR 0079](docs/decisions/0079-los-reportes-solo-dicen-numeros-comprobados.md)).

#### Skills y prompts

<p align="center">
  <img src="docs/images/skills.png" alt="El catálogo de skills" width="49%">
  <img src="docs/images/skill-packs.png" alt="Paquetes de skills listos para instalar" width="49%">
</p>

- **Skills.** Una skill es un `SKILL.md` con sus archivos: instrucciones que un agente carga para un tipo de trabajo. El catálogo filtra por estado y proyecto. El buscador también entiende lo que debe hacer una skill, como "revisar pull requests", y trae las más parecidas, tuyas o de un paquete sin instalar, con las palabras que coinciden marcadas. Usa el modelo de búsqueda local, o solo palabras si no hay uno ([ADR 0080](docs/decisions/0080-las-skills-se-buscan-por-lo-que-hacen.md)). La página de una skill muestra sus instrucciones, archivos, agentes, versiones y su última corrida de pruebas. **Editar** guarda un borrador; **Mandar a aprobación** lo pone en Por aprobar, y un admin de la instancia lo aprueba o lo rechaza. Un switch por agente se la asigna. **Nueva skill** empieza de una plantilla.
- **Paquetes de skills.** **Skills › Paquetes** tiene 11 repositorios públicos listos para instalar, con 212 skills: Matt Pocock, gstack, Superpowers, Ponytail y más. Cada tarjeta dice para qué sirve, su licencia y un ejemplo de lo que cambia con ella. Instala el paquete completo o solo las skills que elijas; después prendes o apagas cada una y das clic en los agentes que la cargan. Radicle las baja de GitHub solo cuando instalas, en el commit que se revisó con SkillSpector, y compara cada archivo con su hash; lo que la revisión marcó con riesgo alto llega apagado. **Buscar cambios** dice qué hay nuevo, qué cambió y qué ya no está, y al mandarlo entra una versión por skill a Por aprobar: tus agentes siguen con la aprobada hasta que decidas. Por MCP: `list_skill_packs`, `install_skill_pack`, `update_skill_pack`, `uninstall_skill_pack` y `allow_skill` ([ADR 0066](docs/decisions/0066-paquetes-de-skills.md)).
- **Un paquete de cualquier link.** Pega el link de un repositorio público de GitHub, de una rama o de una de sus carpetas. Radicle lo lee en su commit de ese momento y enseña su licencia, su imagen y qué hace cada skill, y no instala nada hasta que elijas. Si [SkillSpector](https://github.com/NVIDIA/SkillSpector) está en la computadora donde corre Radicle (`uv tool install --python 3.13 skillspector`), también revisa cada skill, sin llamar a ningún modelo. Sin licencia, sin revisión completa o con avisos, Radicle lo dice y pregunta antes de instalar. Por MCP: `add_skill_pack` ([ADR 0081](docs/decisions/0081-paquetes-con-un-link-de-github.md)).
- **Prompts.** El laboratorio de prompts: elige un agente y compara su prompt propuesto con el que está en uso, y apruébalo o recházalo. **Casos de prueba** guarda un set de evaluación por agente (una entrada y qué hace una buena respuesta) y muestra el puntaje de cada versión, caso por caso.

#### Flujos

<p align="center">
  <img src="docs/images/flow-editor.png" alt="El editor de flujos" width="49%">
  <img src="docs/images/flow-live.png" alt="Un flujo corriendo que espera una decisión" width="49%">
</p>

- **Editor de flujos.** Arma un flujo en un lienzo, como en n8n: agrega pasos, revisiones, aprobaciones, condiciones y repeticiones, conéctalos, y escribe el agente, los skills y las instrucciones dentro de cada nodo. El borrador se guarda solo y dice qué le falta; lo publicas y lo pruebas con un ticket. Pídele un cambio a tu Claude con el prompt que arma la página y míralo aparecer en el lienzo ([ADR 0065](docs/decisions/0065-editor-de-flujos.md)).
- **Flujos como prompt y en vivo.** **Copiar como prompt** escribe el flujo con tu ticket para Claude, Codex o tu agente: los pasos, quién hace cada uno, con qué skills y dónde parar. Mientras trabaja, el lienzo se pinta de verde paso por paso, y lo que te espera a ti se aprueba o se responde ahí mismo. Usa un flujo con otro agente u otros skills solo para un ticket, o guárdalo como plantilla para el siguiente ([ADR 0072](docs/decisions/0072-un-flujo-como-prompt-y-en-vivo.md)).
- **Flujos que arrancan solos.** El bloque **Inicio** de un flujo dice qué lo arranca en cada proyecto: una persona, un horario, o un push, un PR o un issue nuevo en GitHub ([ADR 0073](docs/decisions/0073-que-arranca-un-flujo-y-cuanto-toma.md)). Radicle deja el ticket con el primer paso asignado y tu Claude lo toma. **Correr ahora** dice antes cuánto tiempo y cuántos tokens puede tomar, y **Corridas** guarda qué arrancó cada una, cada paso y lo que tomó.
- **Corridas de flujos.** Un ticket corre la versión publicada de un flujo y Radicle guarda cada paso; nunca corre al agente ([ADR 0055](docs/decisions/0055-corridas-de-flujos.md)). Tu Claude lo mueve por MCP: `start_flow`, `start_step`, `finish_step` (con la salida cuando la etapa tiene varias), `ask_human`, `review_step`, `get_flow_run` y `cancel_flow_run`. Al terminar una etapa se toma la arista que corresponde, se respeta `max_loops` y se aplica el gate de la etapa: automático le pasa la siguiente al agente de su rol (nunca a una persona), de agente espera la revisión de otro agente y de persona espera en **Por aprobar**. Las preguntas de un agente también esperan ahí. Cada etapa lista, cada espera y cada fin salen por el outbox: un aviso despierta al siguiente agente o a los admins del proyecto, y webhooks, chat y reglas reciben `flow.step_ready`, `flow.step_waiting` y `flow.run_finished`. El ticket muestra su corrida, solo de lectura.

### 17. Planea el trabajo con tus agentes

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Qué va primero, qué espera y cuánto toma. Tú validas el plan y tu Claude lo ejecuta.

**Planeación.** El roadmap, una tabla, los milestones y los sprints de todos tus proyectos o de los que elijas. La **Tabla de proyectos** tiene una fila por proyecto: responsable, inicio, fin, avance, estado y siguiente milestone. Guárdala con un nombre para escribir fechas y responsables, y compártela con personas y grupos para ver o editar, con un link público de solo lectura que puedes revocar, o bájala en CSV o como imagen. Cada quien ve solo las filas de sus proyectos, y el link muestra solo los que administras.

<p align="center"><img src="docs/images/roadmap.png" alt="El roadmap de los milestones" width="820"></p>

**Olas y carga.** Cada milestone muestra sus tickets en olas, según qué bloquea a qué: qué se puede hacer al mismo tiempo, qué espera y cuánto toma cada ola, a mano y con agentes. Arrastra un ticket a otra ola, pídele a tu Claude "muéstrame las olas de V1" en el chat, o pon la misma vista en una página de Docs.

**Un mapa de los tickets.** **Planeación › Canvas** dibuja un milestone como un mapa: una columna por ola, una flecha de cada ticket al que lo espera y en qué paso va cada uno ([ADR 0074](docs/decisions/0074-el-canvas-de-tickets-y-crear-desde-un-plan.md)). Arrastra un ticket a otra ola, dale clic para ver sus pasos, o pega tu planeación para crear todos sus tickets de una vez.

<p align="center">
  <img src="docs/images/milestone-waves.png" alt="Un milestone en olas" width="49%">
  <img src="docs/images/canvas.png" alt="El mapa de un milestone" width="49%">
</p>

**Un plan que tu Claude ejecuta.** La pestaña **Plan** de un milestone dice para qué es, qué trae, qué se decidió y cómo se verifica, con las olas de sus tickets. Pídeselo a tu Claude, escríbelo tú o usa una página de Docs que ya tengas. Es un borrador hasta que una persona da clic en **Validar**. Entonces **Copiar como prompt** te da el texto para que tu Claude vaya ola por ola y te deje al final lo que solo tú decides. Un cambio posterior te espera, y la versión que validaste sigue contando ([ADR 0083](docs/decisions/0083-el-plan-de-un-milestone-es-una-pagina-que-validas.md)).

<p align="center"><img src="docs/images/milestone-plan.png" alt="El plan de un milestone, por validar" width="820"></p>

### 18. Ramas y GitHub

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Qué ramas hay, de cuál sale cada una y qué le falta para unirse.

**Ramas.** La pestaña **Ramas** dibuja las que tienen trabajo: de la principal sale la de cada ola y de ella una fila por ticket con sus entregables, integrados, listos o en curso. Cada rama dice de cuál sale, cuántos commits va adelante y atrás, si pasan sus pruebas y su etapa: planeación, desarrollo, revisión, pruebas o lista para unir. Desde ahí la pones al día con su base o abres su PR, siempre con confirmación y solo si le diste a Radicle un token que escribe. Pregunta en tu chat "¿qué ramas hay?" y sale el mismo dibujo. Los agentes avisan cómo van las suyas con `report_branches`, desde antes del primer push y aunque no uses GitHub ([ADR 0084](docs/decisions/0084-las-ramas-se-leen-y-los-agentes-avisan.md)).

<p align="center"><img src="docs/images/branches.png" alt="Las ramas de un proyecto con su etapa" width="820"></p>

**GitHub.** Conecta un repo del Contexto en la pestaña **GitHub** del proyecto y ve sus issues y PRs junto a tus tickets. El que nombra un ticket en su título o su rama (`PA-7`, `feat/pa-7-tarjeta`) se liga solo; los demás, con un clic. Abre un issue desde un ticket después de leer qué se va a publicar, y deja que los issues nuevos entren al Buzón como borradores. La pestaña te lleva paso a paso para sacar un token que solo abre ese repo y no puede cambiar tu código; Radicle lo guarda cifrado, no lo vuelve a mostrar y lo borra al desconectar. Lee GitHub cada dos minutos, o al momento con un webhook si tu Radicle tiene dirección pública. Los push, los PRs y los issues nuevos también son eventos para las automatizaciones, los chats y los webhooks ([ADR 0067](docs/decisions/0067-github-en-el-proyecto.md)).

<p align="center"><img src="docs/images/github.png" alt="Los issues y PRs de un repo" width="820"></p>

### 19. Vistas, componentes UI y tu libreta

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Lo que tu agente dibuja en el chat también está aquí, para que lo vuelvas a ver.

**Vistas a tu medida.** Pídele a tu Claude lo que quieres ver, como "mi progreso de la semana: qué cerramos, quién lo hizo y qué se atrasó", y arma la vista con los bloques de Radicle: cifras, barras, una línea, una clasificación, una tabla, tickets, olas o una nota. En el chat cambias entre semana y mes, agregas o quitas bloques y la guardas. Queda en **Vistas**, siempre con los datos del día, y "muéstrame mi progreso" la vuelve a traer. Compártela con personas o con todo un proyecto (cada quien la ve con los tickets que puede ver), pégala en una página de Docs, o llévala a otro Radicle en un archivo `.radicle` sin tus datos ([ADR 0075](docs/decisions/0075-vistas-a-la-medida-con-bloques-del-kit.md)).

**Componentes UI.** Los bloques con los que tu agente dibuja en el chat, llenos con los datos del proyecto que elijas: cifras, gráficas, tablas, olas, ramas, un árbol, pasos y más. Cada uno dice qué tool lo arma y te da un prompt para copiar, con los nombres de tu milestone, tu ticket o tu flujo. Pégalo en Orca o en Claude y el bloque se dibuja ahí mismo.

<p align="center">
  <img src="docs/images/view-week.png" alt="Una vista con la semana" width="49%">
  <img src="docs/images/components.png" alt="Los bloques con los que dibuja un agente" width="49%">
</p>

**Tu libreta.** Dile a tu Claude lo que tienes pendiente ("apunta que mañana reviso PA-4, te paso el link y una captura") y, cuando confirmas, queda en **Libreta** con su fecha. "¿Dónde me quedé?" trae el resumen del día al chat. Lo que validas pasa a **Cerrado**, y al empezar algo puedes crear su ticket. Tu libreta solo la ves tú.

<p align="center"><img src="docs/images/notebook.png" alt="La libreta" width="820"></p>

### 20. Radicle en Orca

Si corres tus agentes en [Orca](https://github.com/stablyai/orca), un plugin pone Radicle junto a ellos: tus proyectos, tickets, olas, ramas y Por aprobar en la barra derecha, y un Pizarrón para las vistas que quieres tener a la mano, que también se abre como pestaña en el centro.

![La pestaña de Radicle en la barra derecha de Orca y el Pizarrón en el centro](docs/images/orca-plugin-es.png)

Usa tu token personal y hace lo mismo que tú puedes hacer en Radicle, nada más. Búscalo en **Settings › Plugins** de Orca, o corre `orca plugin install ego-mejia/radicle-orca`; la [guía](integrations/orca/README.es.md) dice para qué es cada permiso.

## ⚙️ Configuración

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Las perillas para quien administra Radicle.

Todo se configura con variables de entorno (ve [`.env.example`](.env.example)).

| Variable | Default | Qué hace |
| --- | --- | --- |
| `RADICLE_SECRET_KEY` | **obligatoria** | Cifra los secretos guardados (SSO, captcha) y firma links y la cookie del SSO. Genérala con `openssl rand -hex 32` y no la cambies después. |
| `RADICLE_BASE_URL` | `http://localhost:8000` | URL pública: cookies, snippets de MCP y links del formulario público. |
| `RADICLE_PORT` | `8000` | Puerto del contenedor `app` en el host. |
| `RADICLE_TIMEZONE` | `UTC` | Zona horaria de las fechas relativas en RQL y reportes. |
| `RADICLE_WORKDAYS` | `mon,tue,wed,thu,fri` | Días hábiles de los burndowns. |
| `RADICLE_STORAGE` | `local` | `local` guarda adjuntos en un volumen de Docker; `s3` usa cualquier S3 compatible (AWS, MinIO, R2) con `RADICLE_S3_*`. |
| `RADICLE_MAX_UPLOAD_MB` | `25` | Tamaño máximo por archivo. |
| `RADICLE_IMAGE_DEFAULT_RESIZE` | `large` | Tamaño default de imágenes: `original`, `large` (2048 px), `medium` o `small`. |
| `RADICLE_AUDIT_RETENTION_DAYS` | `730` | Días que se guarda el audit log. |
| `RADICLE_GITHUB_API_URL` | `https://api.github.com` | La API de tu GitHub Enterprise, como `https://git.example.com/api/v3`. |
| `RADICLE_SESSION_DAYS` | `14` | Duración de la sesión (se renueva con el uso). |
| `RADICLE_SKILLSPECTOR` | vacío | Dónde está [SkillSpector](https://github.com/NVIDIA/SkillSpector), para revisar las skills de un link de GitHub. Vacío lo busca en los lugares de siempre. |
| `RADICLE_SMTP_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_FROM`, `_TLS` | sin definir, `587` | Avisos por email. Sin host, los avisos son solo en la app. El puerto 465 usa TLS implícito. |
| `RADICLE_LOGIN_RATE_LIMIT_PER_MINUTE` | `10` | Intentos de inicio de sesión por IP por minuto. |
| `POSTGRES_*` | `radicle` | Credenciales de la base. Cambia el password en producción. |

El contenedor `worker` corre los trabajos en segundo plano: propagación de templates, variantes de imágenes, ediciones masivas grandes, ranking, snapshots diarios y retención del audit log. Si no está corriendo, esos trabajos esperan en la cola.

## 🏗️ Arquitectura

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Cómo encajan las piezas: una app, un worker y una base de datos.

<p align="center"><img src="docs/images/architecture.svg" alt="Arquitectura de Radicle" width="900"></p>

| Capa | Stack |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic 2, Procrastinate (jobs sobre Postgres), Authlib (OIDC) |
| Base de datos | PostgreSQL 16 con pgvector, búsqueda full-text en inglés y español |
| Frontend | React 18, TypeScript, TanStack Router y Query, styled-components, dnd-kit, Recharts, i18next |
| MCP | SDK oficial de MCP para Python, Streamable HTTP en `/mcp` |
| Calidad | pytest con testcontainers (Postgres y Keycloak reales), mypy estricto, ruff, Vitest, E2E con Playwright |

La lógica de negocio vive solo en los servicios: `backend/radicle/platform/services/` para lo que comparten las apps y `backend/radicle/docket/services/` para los tickets. Los routers REST y las tools del MCP validan y llaman a esos servicios, así la UI, la API y los agentes siguen siempre las mismas reglas.

## 🧑‍💻 Desarrollo

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** ¿Quieres meterle mano a Radicle (o a mí)? Empieza aquí.

| Parte | Requisitos | Comandos |
| --- | --- | --- |
| Backend | Python 3.12, [uv](https://docs.astral.sh/uv/), Docker (para tests) | `cd backend && uv sync`, `uv run uvicorn radicle.main:app --reload`, `uv run pytest` |
| Frontend | Node 22, pnpm 9 | `cd frontend && pnpm install`, `pnpm dev` (proxy a `:8000`), `pnpm check` |
| Base local | Docker | `docker compose up -d db` y luego `cd backend && uv run alembic upgrade head` |
| App de Mac | Herramientas de línea de comandos de Xcode, Rust, uv, Node | `desktop/scripts/build-mac.sh` (ver la [ADR 0048](docs/decisions/0048-app-de-mac-con-tauri-y-postgres-incluido.md)) |

```bash
# Córrelo antes de cada push (el CI de GitHub Actions está en pausa por ahora)
cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy radicle && uv run pytest --cov
cd frontend && pnpm check && pnpm build
scripts/smoke.sh   # construye la imagen y la levanta en limpio en el puerto 8001
```

- Los tests de backend levantan PostgreSQL 16 con testcontainers (no SQLite). Los marcados `slow` también levantan Keycloak.
- Si cambias la API: `cd backend && uv run python ../scripts/export_openapi.py` y luego `cd frontend && pnpm api:types`.
- Datos de demo: `cd backend && uv run python ../scripts/seed.py --tickets 400 --project PA`, y entra como `fernando@example.com` / `radicle-demo`.
- Los documentos de diseño, decisiones (ADRs) y el progreso están en [`docs/`](docs/), en español.

## 🗺️ Roadmap y pendientes

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Lo que sigue. ¡Las ideas son bienvenidas!

Las etapas 1 a 4 están completas: core y MCP, configuración y trabajo diario, planeación y visibilidad, y el Buzón con control de acceso. Esto es lo que sigue; las ideas y la ayuda son muy bienvenidas.

**Radicle Folio (docs)**

- [x] Fase 0: plataforma compartida (backend partido en `platform`, `docket` y `folio`, autorización genérica, switch de suite, esqueleto de Folio).
- [x] Fase 1: spaces y páginas, editor, publicación con versiones, permisos, envíos de agentes con aprobación, búsqueda RAG y MCP de Folio.
- [x] Fase 2: edición en tiempo real con carets y punteros con nombre, comentarios anclados al texto, menciones, avisos en la app y por email, reacciones, seguir, compartir, action items y Mis tareas, live docs con snapshots, mover, copiar y archivar páginas, dueños y estados que vencen, y el feed Para ti.
- [x] Fase 3: templates de páginas y spaces, editor de la home, bloques visuales (diagramas, gráficas, timelines, fórmulas y visuales en sandbox), whiteboards, databases y embeds.
- [x] Fase 4: tickets dentro de los docs, build specs que crean sus tickets, ligas a milestones y áreas, un glosario y prompts del MCP para preguntar, resumir, reescribir y revisar tus docs desde tu propio cliente.
- [x] Fase 5: páginas públicas, exportar a PDF, Word, HTML y Markdown, importar desde Confluence, Notion, Word y Markdown, Slack y Teams, webhooks, reglas de automatización, plugins, calendarios con feed iCal, analytics y el audit de Folio.

**Etapa 5: integraciones**

- [x] Avisos en la app y por email, reglas de automatización, webhooks salientes, Slack y Teams, y plugins.
- [x] GitHub: issues, PRs y ramas junto a los tickets.
- [ ] Watchers y suscripciones a filtros, y un email a quien mandó algo por el formulario público cuando cambia.
- [ ] Un PR integrado mueve su ticket a Done.
- [ ] Importar y exportar (Jira, CSV, JSON).
- [ ] App móvil nativa con notificaciones push.
- [ ] Más agentes que vienen con Radicle: detectar duplicados y sugerir triage, con tu propio Claude.

**Más adelante, quizá**

- [ ] SSO con SAML (hoy solo OpenID Connect).
- [ ] Roles además de admin, member y viewer.
- [ ] Más idiomas para la UI y el formulario público (hoy inglés y español).

**Folio: siguientes arreglos** (de la nueva navegación; cada uno tiene su ticket)

- [ ] Modo oscuro: el hero del space casi se confunde con la página, y la tarjeta de Radi se ve gris en vez de destacar (RAD-69).
- [ ] El filtro de proyecto en Specs y Decisiones de arquitectura muestra la clave (RAD) en lugar del nombre (Folio) (RAD-70).
- [ ] Avisar que una página de referencia quedó vieja cuando cambia el código que documenta, no solo cuando vence su verificación (RAD-71).
- [ ] Guardar vistas de Specs y Decisiones por persona en vez de copiar un link (RAD-72).
- [ ] El próximo evento del calendario en la portada del space (RAD-73).

**Pendientes y arreglos chicos** (buenas primeras contribuciones)

- [ ] El bundle principal del frontend pasa de 500 kB; hay que partirlo por ruta.
- [ ] El burndown dibuja cero en los días antes de iniciar un sprint cuando su fecha de inicio quedó en el pasado.
- [ ] El audit log muestra IDs internos en algunos objetivos (niveles de seguridad, proveedores SSO) en lugar de sus nombres.
- [ ] `test_periods.py` puede fallar de vez en cuando si dos cambios de estado comparten timestamp.

## 🤝 Cómo contribuir

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Toda contribución cuenta, desde un typo hasta una feature. ¡Ven a saludar!

Radicle es un proyecto de la comunidad y toda contribución cuenta: reportes de bugs, documentación, traducciones, diseño y código.

<p align="center"><img src="docs/images/contributing-flow.svg" alt="Cómo entra un cambio" width="900"></p>

En corto:

- **Una sola cosa por PR**, con sus tests.
- **PRs chicos**: menos de **500 líneas cambiadas** y menos de **100 archivos**. Si es más grande, pártelo en pasos.
- **Ramas** con el formato `tipo/descripcion-corta`:

| Tipo | Para qué | Ejemplo |
| --- | --- | --- |
| `feat/` | Algo nuevo | `feat/csv-import` |
| `minor/` | Cambios menores y ajustes | `minor/board-card-spacing` |
| `fix/` | Bugs | `fix/burndown-backdated-sprint` |
| `refactor/` | Reordenar código sin cambiar la funcionalidad | `refactor/split-ticket-service` |
| `docs/` | Solo documentación | `docs/sso-okta-guide` |

La guía completa, con el setup, las reglas de código, los mensajes de commit y cómo funcionan las revisiones, está en **[CONTRIBUTING.md](CONTRIBUTING.md)** (en inglés).

## 📜 Licencia

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Software libre, y así se queda.

Radicle es software libre bajo la **[GNU Affero General Public License v3.0](LICENSE)** (AGPL-3.0-only).

En corto: puedes usar, estudiar, modificar y compartir Radicle, también en tu empresa y para trabajo comercial. Si lo modificas y dejas que otras personas usen tu versión, **incluso por red** (por ejemplo, si lo hospedas para tu equipo o tus clientes), tienes que ofrecerles el código fuente de tus cambios bajo la misma licencia. Así las mejoras regresan a la comunidad en lugar de quedarse en forks privados.

Al contribuir, aceptas que tus contribuciones se licencian bajo los mismos términos.
