# 0050. Volver a Radicle, ícono de brote y agentes con brote

Fecha: 2026-12-21 · Estado: aceptada · Reemplaza a la ADR 0046 y a la parte de la ADR 0047 sobre las esferas

## Contexto

El 2026-12-20 el dueño pidió que el proyecto se llame Radicle otra vez, también en lo interno. En los laboratorios O y P (`assets/labs/`, fuera de git) eligió el ícono nuevo y el arte de los agentes. Las esferas 3D de la ADR 0047 (D17) salen.

## Decisión

- **N1. Nombre.** Radicle en todo: la marca `Radicle`, el paquete Python `radicle`, el comando `radicle`, las variables `RADICLE_*`, las cookies `radicle_session` y `radicle_csrf`, los servidores MCP `radicle` y `radicle-folio` con recursos `radicle://`, y los defaults de base, imagen, volumen y bucket. Es la ADR 0046 al revés.
- **N2. Compatibilidad con Gumball Factory.** Si falta una variable `RADICLE_*`, se lee su gemela `GUMBALL_FACTORY_*` y se deja un aviso en el log, también en `docker-compose.yml`. El servidor acepta `gumball_factory_session` y en esa respuesta la cambia por `radicle_session`. Los webhooks mandan `Radicle-*` y también `Gumball-Factory-*`. Los plugins reciben `window.radicle` y también `window.gumballFactory`. Las llaves `gumball-factory.*` de localStorage se copian una vez a `radicle.*`.
- **N3. Datos sembrados.** Una migración nueva regresa al usuario system y a la plantilla default a "Radicle" y "Radicle default", con downgrade. No toca las filas que un admin ya renombró.
- **N4. App de Mac.** Se llama `Radicle.app`. La primera vez que abre, si existe `~/Library/Application Support/Gumball Factory` y no existe `Radicle`, mueve la carpeta. `RADICLE_DESKTOP_DATA` reemplaza a `GUMBALL_FACTORY_DESKTOP_DATA`, que se sigue leyendo.
- **N5. Ícono.** El concepto F del laboratorio O: Radi brotando, en tinta, sobre un cuadro lima. Va en la app de Mac, el `.dmg`, el favicon, los íconos del teléfono y el logo del sidebar y del login.
- **N6. Agentes con brote.** Cada agente se dibuja como Radi en plano, con el cuerpo de su color, sin fondo y con su propio brote, también de su color. Radi conserva sus hojas verdes. Los brotes son `leaves` (dos hojas, el de Radi), `bolt`, `pixels`, `magnifier`, `feather` y `fan`. Cada agente guarda el suyo. Al crearlo se sugiere uno según su rol, y se puede cambiar en su configuración. Reemplaza a D17 de la ADR 0047.
- **N7. Radi animado.** El motor de animación se queda igual (resortes, acciones, parpadeo y mirada que sigue al puntero). Solo cambia el dibujo, que pasa a ser el de brote. Las expresiones son normal, feliz, guiño y pensando.

### Lo que no cambia

- El prefijo `rdc_` de los tokens y las sales de derivación de llaves, que siempre dijeron `radicle`.
- El rol de base `radicle_audit_retention` y la llave `radicle.countdown` del plugin de ejemplo.
- La historia: las migraciones ya aplicadas, las entradas viejas del CHANGELOG, las ADRs anteriores, los specs y `docs/progress.md` conservan su texto. La migración 0066 se queda como está.

## Excepción a las reglas del PR

Igual que en la ADR 0046, el PR del nombre pasa de 500 líneas y de 100 archivos porque es un cambio mecánico. Se acepta la excepción. Lo hace un script, y el PR va en commits separados por tipo de cambio.

## Consecuencias

- La instalación con Docker se actualiza sin cambiar su `.env`: las variables `RADICLE_*` vuelven a ser las principales y las `GUMBALL_FACTORY_*` se siguen leyendo.
- Los clientes MCP cambian el nombre del servidor en su config. La URL y los tokens no cambian.
- Por un tiempo conviven los dos nombres en variables, cookies, headers y localStorage. Se quitan en una versión futura.
