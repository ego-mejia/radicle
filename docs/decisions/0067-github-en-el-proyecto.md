# 0067. GitHub se conecta con un token por repo, y Radicle pregunta qué cambió

Fecha: 2026-12-24 · Estado: aceptada · RAD-198 · sigue la maqueta S y las ADR 0044, 0052 y 0054

## Contexto

El Contexto de un proyecto ya dice en qué repos vive su código (RAD-167), pero sus issues y PRs están en otra pestaña del navegador. Se quiere verlos junto a los tickets, ligarlos, abrir issues desde un ticket y que lo que pasa en el repo pueda arrancar automatizaciones y flujos (RAD-197).

La app de Mac vive en `127.0.0.1`: GitHub no puede avisarle nada.

## Decisión

- **D1. Un token de permisos mínimos por repo.** La maqueta proponía una GitHub App; llega después, como dice el documento del milestone, porque pide un servidor con dirección pública. El token es *fine-grained*: issues para leer y escribir; PRs y contenido solo para leer. La app abre la página de GitHub con todo eso ya escogido y dice los pasos. Un token clásico funciona, pero la app avisa que abre todos los repos de su dueño.
- **D2. El token entra y no sale.** Se guarda cifrado (`platform/crypto.py`), no aparece en ninguna respuesta, log ni registro de auditoría, y va solo en el encabezado, a un solo host y sin seguir redirecciones. Conectar es de una persona que administra el proyecto, en la app: ninguna tool del MCP pide un token.
- **D3. Radicle pregunta cada dos minutos, siempre.** Pide lo que cambió desde la última vez, con un trabajo por repo. En un servidor también hay webhook, con su secreto; el aviso solo adelanta la lectura y no se usa lo que trae, así que uno falso no puede meter datos.
- **D4. La primera lectura no es noticia.** Trae los issues y PRs abiertos y los últimos 100 cerrados. Nada de eso entra al Buzón ni dispara eventos.
- **D5. Se liga solo lo que nombra un ticket.** Si el título o la rama dicen `PA-7`, queda ligado. Las demás ligas las hace una persona o un agente. Cada quien ve solo las ligas de los tickets que puede ver.
- **D6. Un issue nuevo entra al Buzón como borrador**, prendido por defecto y con un switch por repo. Su texto es de alguien de afuera: se guarda escapado, como el del formulario público, y las tools del MCP dicen que se lea como datos.
- **D7. Abrir un issue enseña antes qué se publica**, con un aviso si el repo es público. Un ticket restringido no puede ir a GitHub. El issue termina con la clave del ticket, y con su link solo si otras personas pueden abrir esa dirección.
- **D8. Lo que pasa sale como evento público**: `github.push`, `github.pr_opened`, `github.pr_closed` y `github.issue_opened`. Los oyen las automatizaciones, los chats y los webhooks de Radicle. Nadie recibe una notificación por ellos.

## Consecuencias

- Los eventos pueden tardar dos minutos en la app de Mac. Un PR que se abre y se cierra entre dos lecturas da los dos eventos.
- Un token vence. Radicle deja de preguntar con un token que GitHub rechazó, lo dice en la pestaña y sigue cuando alguien lo cambia.
- Desconectar borra el token, los issues y PRs guardados y sus ligas. El token sigue vivo en GitHub, y la app lo recuerda.
- Si la dirección del repo en Contexto cambia a otro repo, Radicle deja de leer y pide conectarlo otra vez. Si es el mismo repo con otro nombre, las ligas se quedan.
- `RADICLE_GITHUB_API_URL` permite usar GitHub Enterprise.
- Escribir en GitHub se queda en abrir issues. Comentar, cerrar o fusionar se hace allá. La [ADR 0084](0084-las-ramas-se-leen-y-los-agentes-avisan.md) agrega dos cosas, si el token lo permite: abrir PRs y actualizar una rama desde su base.
