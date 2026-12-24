## Primeros pasos
Radicle es un ticket tracker para personas y agentes de IA. El menú de la izquierda tiene Projects, My tickets, Dashboards y, para admins, Admin. Presiona `?` para ver todos los atajos de teclado y `⌘K` (o Ctrl+K) para abrir la paleta de comandos.

## Crear un proyecto {#create-project}
Ve a **Projects** y da clic en **Create project**. Ponle nombre y una key corta de 2 a 10 mayúsculas o dígitos, como PAY: cada ticket la lleva de prefijo (PAY-12) y no se puede cambiar después. Elige un template: **Linked** sigue recibiendo sus cambios, **Independent** lo copia una vez. Luego agrega **Areas** y **Milestones** en **Settings** del proyecto. Solo los admins de instancia crean proyectos.

## Editar un proyecto
En **Projects**, pasa el cursor sobre una tarjeta y da clic en el lápiz para cambiar el nombre o la descripción. La key nunca cambia. Pueden editarlo los admins del proyecto y de la instancia.

## Archivar un proyecto {#archive-project}
Radicle no borra proyectos, así que sus tickets e historial nunca se pierden. Para retirar uno, un admin del proyecto abre **Settings → General** y da clic en **Archive**: el proyecto sigue visible pero queda de solo lectura. **Unarchive**, en el mismo lugar, lo reactiva.

## Áreas y milestones {#milestones}
Las **Areas** dividen un proyecto por parte del producto, como Backend o Mobile; cada tarea y bug pertenece a una. Los **Milestones** son metas con fecha objetivo opcional, como un release, y están abiertos o cerrados. Los tickets apuntan a un milestone; **Timeline**, **Reports → Milestone progress** y los dashboards muestran cuánto avanza cada uno. Adminístralos en **Settings → Areas** y **Settings → Milestones** del proyecto.

## El plan de un milestone {#milestone-plan}
Abre un milestone en **Milestones** y ve a la pestaña **Plan**: para qué es, qué trae, qué se decidió y cómo se verifica, con las olas de sus tickets. Escribe qué quieres lograr y pega el prompt en tu Claude, elige **Escribirlo yo** o usa una página de Docs que ya exista. Es un borrador hasta que das clic en **Validar**; eso solo lo hace una persona, aquí o en **Por aprobar**. Luego **Copiar como prompt** te da el texto para que tu Claude lo ejecute ola por ola. Radicle no ejecuta nada. Si el plan cambia, ves solo lo que cambia y la versión validada sigue contando hasta que valides la nueva.

## Agregar gente a un proyecto {#add-people}
Abre **Settings → Members** del proyecto. Usa el buscador para encontrar personas, agentes o grupos, elige un rol y da clic en **Add**. Roles: **Viewer** ve y vota, **Member** trabaja tickets, **Admin** además administra miembros, configuración y permisos. Cambia el rol de alguien con el menú de su fila o quítalo con la ×. Un admin de instancia crea a las personas nuevas en **Admin → Personas**.

## Grupos
En **Admin → Groups** crea un grupo (por ejemplo legal-team) y agrega gente. Luego agrega el grupo a un proyecto en **Settings → Members** con un rol: todos sus integrantes entran, también quien se sume después. Si alguien tiene varios roles, vale el más alto.

## Crear un ticket {#create-ticket}
Presiona `c` o da clic en **Create ticket**. Tipos: **Task** (trabajo por hacer), **Bug** (algo roto) y **Draft** (una idea sin decidir, que va al Buzón). Tasks y bugs necesitan área. La descripción es markdown; las líneas como `- [ ] paso` se vuelven checklist.

## Trabajar un ticket
Abre un ticket para cambiar su estado con el botón de estado, asignarlo, poner prioridad, área, milestone, fechas y estimado, tags, colaboradores y ticket padre. Abajo están los adjuntos, subtickets, links (blocks, relates to, duplicates), comentarios con @menciones y el historial. **Log time** registra horas trabajadas. El menú ⋯ lo clona, lo mueve a otro proyecto o lo borra.

## Estados y workflows
Cada tipo de ticket tiene su workflow. Las tasks van To Do → In Progress → In Review → Done; los bugs, Reported → In Progress → QA Verified → Done. Desde In Review (o QA Verified) puedes regresar al inicio. Algunos movimientos piden resolution, comentario o checklist completo. Los admins editan los workflows en **Settings → Workflows**.

## Board {#board}
**Board** muestra los tickets como tarjetas en columnas: To Do, In Progress, In Review y Done. Arrastra una tarjeta a otra columna para cambiar su estado, o arriba y abajo para ordenarla; queda donde la sueltas. Si el movimiento necesita más datos, un diálogo te los pide. Los quick filters (My tickets, Only bugs, #backlog, Blocked) y la barra de filtros acotan el board.

## Carriles {#swimlanes}
Divide el board en filas con el selector de carriles (swimlanes): por área, asignado, prioridad, milestone, padre o tipo. Da clic en el encabezado de una fila para ocultarla o mostrarla, o usa **Collapse all**. Radicle recuerda qué filas ocultaste.

## Configurar un board
Los admins dan clic en **Configure** en el board. El origen es una query RQL, así un board puede cubrir un área o varios proyectos. Las columnas agrupan estados por categoría o por nombre; un estado nombrado en una columna va ahí aunque otra columna cubra su categoría. Pon límites WIP (suave pone la columna en rojo, duro bloquea), campos de tarjeta y quick filters. **New board** crea otro; un board tipo Scrum agrega sprints.

## Lista y filtros {#list-filters}
**List** muestra los tickets en una tabla. Da clic en **Filter** arriba de la tabla para filtrar por tipo, estado, prioridad, asignado, área o milestone; cada filtro aparece como chip que puedes quitar. **Group by** divide las filas en grupos plegables. Los tickets con subtickets tienen una flecha para desplegar sus tasks y bugs. **Saved filters** guarda las queries que reusas.

## Buscar con RQL
RQL es el lenguaje de búsqueda de la barra, List, boards y filtros. Ejemplos: `type = bug AND priority >= high`, `assignee = currentUser() AND category != done`, `text ~ "checkout" AND updated >= -7d`, `sprint = active`. Combina con AND, OR, NOT y paréntesis, y ordena con ORDER BY. Los errores se subrayan con lo que se esperaba.

## Sprints y backlog
Crea un board Scrum y abre **Backlog**. Da clic en **New sprint**, pon objetivo, fechas y capacidad, y arrastra tickets adentro. **Start sprint** fija el compromiso; **Complete sprint** regresa lo no terminado al backlog o al siguiente sprint y guarda el reporte.

## Timeline
**Timeline** dibuja los tickets en el tiempo por milestone o área. Arrastra una barra para mover sus fechas o un borde para cambiar una. Un ticket con solo fecha límite se ve con una barra tenue desde que se creó. Arrastra tickets de **Without dates** al timeline para darles fechas. Las dependencias imposibles se ponen en rojo.

## Reportes
**Reports** tiene burndown, burnup, velocity, cumulative flow, control chart, sprint report, creados vs resueltos, distribución, progreso de milestone y tiempo. Cada uno trae su tabla de datos y **Export CSV**.

## Dashboards
**Dashboards** junta widgets que acomodas arrastrando: conteos, distribuciones, progreso de milestone, burndown, bloqueados, resultados de filtros y notas. Compártelo contigo, con un proyecto o con todos; cada quien ve solo los tickets que puede ver. Cada proyecto tiene su dashboard **Summary**.

## Buzón y formulario público
El **Inbox** (Buzón) junta Drafts: ideas del equipo, de agentes y de gente sin cuenta. Activa el formulario público en **Settings → Inbox** y comparte `/b/<slug>`. Califica cada entrada con Impacto y Esfuerzo, revisa la **Matrix** y luego **Approve and convert** a task o bug, **Mark duplicate** o **Discard** con una nota. Quien lo mandó lo sigue con un código.

## Permisos
En **Settings → Permissions** los admins prenden o apagan cada permiso para members y viewers: crear, editar, mover y borrar tickets, comentarios, adjuntos, tiempo, votos, links y más. Los botones desaparecen para quien no tiene el permiso, y la API y los agentes siguen la misma regla.

## Tickets restringidos
En **Settings → Levels** crea un nivel de seguridad (como Legal confidential) y elige los grupos o personas que lo pueden ver. Pon un ticket en ese nivel con el candado del ticket; nadie más lo encontrará en ningún lado.

## Cuentas para otras personas {#accounts}
En **Admin → Personas** da clic en **Nueva cuenta** y escribe su nombre, usuario y email. Radicle te da un mensaje con un link para mandarle: lo abre, crea su contraseña y entra. El link sirve una vez, durante 7 días. Si lo pierde u olvida su contraseña, **Nuevo link** hace otro. Después agrégala a un proyecto en **Settings → Members**. En la app de Mac, para que entre desde otra computadora enciende **Dejar entrar desde la red local** ahí mismo: viene apagado, y conviene apagarlo en redes públicas.

## SSO
En **Admin → SSO** agrega un proveedor OpenID Connect (Google, Microsoft, Okta, Keycloak...) con su issuer, client ID y secret. Los dominios permitidos crean cuentas solas y el mapeo de grupos los mantiene sincronizados. **Admin → Settings** puede apagar la entrada con password; el primer admin siempre puede entrar con password.

## Audit log
**Admin → Audit log** lista los cambios administrativos: quién, cuándo, desde qué IP y qué cambió. Filtra por persona, acción, proyecto y fechas, y exporta a CSV. Los admins de proyecto ven lo de sus proyectos en **Settings → Audit log**. Nadie lo puede editar ni borrar.

## Agentes de IA y MCP {#agents}
Los agentes son usuarios para herramientas de IA. En **Admin → Personas** da clic en **Nueva cuenta** y elige **Agent (LLM or worker)**, o usa **Admin → Agents**. Copia el token: se muestra una sola vez. Agrega el agente a un proyecto en **Settings → Members** y conecta tu cliente MCP a `/mcp` con el header `Authorization: Bearer <token>`. Con Claude Code: `claude mcp add --transport http radicle <url>/mcp --header "Authorization: Bearer <token>"`.

## Permisos de MCP de un agente
Cada agente se puede limitar a algunas tools de MCP. Usa **MCP permissions** en el agente, en Admin → Personas o Agentes: deja **All tools**, elige **Read only** o marca tools una por una. Las apagadas desaparecen para ese agente. Los permisos del proyecto siguen aplicando.

## Atajos de teclado
`?` muestra todos los atajos. `c` crea un ticket, `/` busca, `⌘K` abre la paleta, `g p` va a proyectos, `g m` a mis tickets, `j` y `k` se mueven en listas y boards. En un ticket: `e` edita el título, `a` te lo asigna, `m` lo mueve, `l` tags, `p` prioridad. Puedes apagar los atajos en tu perfil.

## Perfil, idioma y tema
Da clic en tu nombre abajo a la izquierda para abrir tu perfil: cambia tu nombre, password, idioma (inglés o español) y tus tokens personales de API. El botón de la luna arriba cambia entre modo claro y oscuro.

## Libreta {#notebook}
**Libreta**, en el menú de la izquierda, es tu propia página de pendientes: nadie más la ve. Escribe una línea y presiona Enter; reconoce fechas (como mañana), tickets (como PA-4), links y #etiquetas. Lo que palomeas pasa a **Cerrado** y lo puedes regresar. Tu Claude también guarda lo que le digas que está pendiente, y a "¿dónde me quedé?" contesta con el resumen del día.

## Planeación {#planning}
**Planeación** junta los milestones de todos tus proyectos. Elige arriba uno, varios o todos. **Roadmap** enseña las fechas, la tabla compara avance y estado, y **Canvas** enseña qué bloquea a qué en un milestone, con los pasos para resolver cada ticket. Guarda lo que ves como vista y compártela con personas, grupos o un link de solo lectura.

## Por aprobar {#approvals}
A **Por aprobar** llega todo lo que proponen tus agentes: prompts, skills, páginas de Docs, planes para ordenar un espacio, estimados y pasos de un flujo. Lee qué cambia, línea por línea, y apruébalo o pide otra cosa. Nada cambia hasta que una persona dice que sí. Con `j` y `k` te mueves y con `a` apruebas.

## Los agentes que vienen con Radicle {#builtin-agents}
Radicle trae sus propios agentes, como Lupa, que busca patrones en los bugs, Rayo, que corrige los estimados, Atlas, que ordena tus docs, Pluma, que aprende a escribir de lo que corriges, y Pixel, que escribe reportes con números que Radicle comprobó. Llegan apagados: abre uno en **Agentes** y enciéndelo. Radicle no corre ningún modelo: tu Claude lee por MCP las instrucciones y skills del agente y trabaja como él. Lo que propone espera en **Por aprobar**.

## Skills {#skills}
Una skill dice cómo se hace bien algo, en un `SKILL.md` con sus archivos. **Skills** enseña las tuyas, con sus versiones y los agentes que las usan. En **Paquetes** instalas skills de repositorios públicos, todas o las que elijas. Si el que quieres no está, pega su link de GitHub: ves lo que trae, su licencia y su revisión antes de instalar. Cada versión nueva espera aprobación. Si no sabes cómo se llama la que necesitas, escribe en el buscador lo que debe hacer: salen las más parecidas, también las que no has instalado. Para elegir lo que carga un agente, ábrelo en **Agentes**, ve a su pestaña **Skills** y haz clic en las tarjetas.

## Flujos {#flows}
Un flujo son los pasos que sigue un ticket: quién hace cada uno, qué entrega y quién lo aprueba. En **Flujos** descríbelo para tu Claude, empieza con una plantilla o dibújalo tú. Después, **Copiar como prompt** y pégalo en tu chat: los bloques se pintan de verde conforme avanza. El bloque **Inicio** dice si arranca a mano, por horario o con GitHub.

## Componentes UI {#ui-kit}
**Componentes UI** enseña lo que tu agente puede dibujar en el chat, con los datos de tu proyecto: cifras, gráficas, tablas, olas y más. Copia el prompt de un bloque y pégalo en Orca o en Claude.

## Vistas a tu medida {#views}
Las **Vistas** son reportes hechos de bloques, siempre con los datos de hoy. Dile a tu Claude qué quieres ver, o arma una con **Nueva vista**. La puedes compartir, poner en una página de Docs o llevar a otro Radicle.

## Docs {#docs}
**Docs** guarda las guías, especificaciones y decisiones de cada proyecto, en espacios. Entra a un espacio para leer, o da clic en **Escribir**. En el editor, `/` agrega diagramas, tablas, gráficas y más. La búsqueda encuentra páginas por lo que significan y visuales por lo que muestran. **Revisar mis docs**, en un espacio, te da el prompt para que tu Claude encuentre páginas vacías, repetidas y olvidadas; su plan espera en **Por aprobar**. Una página borrada se va a la papelera de su espacio, en **Administrar**, y se puede restaurar.

## GitHub {#github}
Agrega el repositorio en la pestaña **Contexto** del proyecto y conéctalo en **GitHub** con un token que solo pueda leer y escribir issues. Sus issues y PRs salen junto a los tickets, y se ligan solos cuando el título o la rama nombran un ticket.

**Ramas** enseña las que tienen trabajo: de cuál sale cada una, su ticket, su etapa y qué tan lejos va de su base. Da clic en una fila para ver sus últimos commits, actualizarla desde su base o abrir su PR; esas dos cosas piden un token que también escriba, y eso se escoge al crearlo. **Pedirle a tu agente** te da qué pegar para que tu Claude avise cómo van sus ramas, desde antes de subirlas.

## Conectar tu Claude {#connect}
Tu chat usa Radicle por MCP, con tus permisos. Crea un token personal en **Radi y MCP**, abajo en el menú de la izquierda; se enseña una sola vez. Después sigue los pasos para Orca, Claude Desktop o Claude Code en **Componentes UI**. Desde ahí pídele cosas como "¿qué está pendiente?".

## Radi, el asistente {#radi}
Radi es la bolita verde abajo a la derecha. Dale clic para preguntar cómo usar Radicle. Radi responde con esta guía y, cuando hay un recorrido, **Muéstrame** te lleva por la pantalla. **Ayuda**, abajo en el menú de la izquierda, tiene una tarjeta por función con su recorrido. Ahí mismo le pides a tu Claude un recorrido de lo que tú quieras, y lo puedes compartir. Para preguntar sobre tus propios docs y tickets, conecta Claude u otro cliente MCP: los lee con tus permisos.
