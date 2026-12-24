# 0051. App de Mac sin iniciar sesión y arranque rápido

Fecha: 2026-12-21 · Estado: aceptada · RAD-163, RAD-164 · complementa a la ADR 0048 · E3 y E4 cambian con la ADR 0071: valen solo para el dueño en su Mac

## Contexto

La app de Mac (ADR 0048) arrancaba igual que un servidor: pedía crear la primera cuenta o iniciar sesión, no dejaba crear cuenta desde la ventana y no había forma de recuperar una contraseña olvidada. En una Mac hay una sola persona dueña de los datos, y para ella la contraseña no protege nada que macOS no proteja ya.

Además abrir y cerrar era lento: 2,6 s hasta que respondía (3,6 s con migraciones). Al reabrir rápido el puerto guardado seguía en TIME_WAIT, el lanzador elegía otro y la sesión del navegador se perdía porque cambiaba el origen.

## Decisión

### Entrar sin contraseña

- **E1. El dueño entra directo.** Cada arranque el lanzador genera una llave al azar (`RADICLE_DESKTOP_KEY`) que no se guarda en disco. La ventana abre `GET /api/v1/desktop/enter?key=…`. Si la llave coincide (comparación en tiempo constante), el servidor abre una sesión del dueño, pone las cookies y redirige a `/approvals`. Sin la llave configurada la ruta responde 404; con una llave equivocada, 403.
- **E2. El dueño es el primer admin.** Es el admin de instancia humano y activo más antiguo. Si la instancia está vacía, el primer arranque lo crea solo, sin contraseña ni correo, con el usuario y el nombre de macOS (`RADICLE_DESKTOP_USER` y `RADICLE_DESKTOP_USER_NAME`). La pantalla de configuración inicial ya no aparece en la Mac.
- **E3. La contraseña es opcional.** Solo sirve para entrar desde un navegador o para que otra persona use la instancia. Quien no tiene contraseña la pone en su perfil sin escribir una anterior. En la app de Mac tampoco se pide la anterior para cambiarla: así se recupera una contraseña olvidada.
- **E3b. Entrar con el usuario.** El dueño no tiene email, así que iniciar sesión acepta el usuario (`@monica` o `monica`) además del email. El campo sigue llamándose `email` en la API.
- **E4. Sin cerrar sesión en la Mac.** El menú de perfil no muestra "Cerrar sesión" en la app de Mac. `GET /api/v1/me` dice `desktop` y `has_password` para que la interfaz sepa qué mostrar.
- **E5. Contraseña olvidada en un servidor.** El comando `radicle reset-password <handle o correo>` pide la nueva dos veces y cierra las sesiones abiertas de esa persona. En Docker: `docker compose exec app radicle reset-password monica`.
- **E6. Sin registro en el log.** El servidor de la Mac no escribe el access log de uvicorn, así la llave no queda en `server.log`.

### Abrir y cerrar rápido

- **R1. Puerto fijo.** El lanzador prueba el puerto guardado con `SO_REUSEADDR`, igual que uvicorn. Un puerto en TIME_WAIT ya no cuenta como ocupado; solo cambia si otro programa escucha ahí.
- **R2. Migraciones solo al actualizar.** Tras migrar, el lanzador guarda en `state.json` una huella de los archivos de migración del bundle. Si la huella no cambió, no corre alembic.
- **R3. El worker arranca después.** El worker se lanza cuando la API ya respondió, para no competir con el arranque. La API se importa mientras Postgres arranca.
- **R4. Cerrar la ventana la oculta.** Radicle sigue en el Dock con el servidor andando, y al hacer clic en el Dock la ventana vuelve al instante. ⌘Q oculta la ventana de inmediato y luego detiene el servidor, el worker y Postgres. Al empezar el apagado, el servidor termina los streams de notificaciones abiertos; si no, la ventana lo detenía los 5 s de gracia de uvicorn.

## Consecuencias

- Cualquier programa de la misma cuenta de macOS que lea la memoria de la app podría usar la llave. Es el mismo alcance que ya tenía: esa cuenta puede leer la carpeta de datos y Postgres.
- Una instancia de Mac creada antes de esta ADR conserva sus cuentas; el dueño es su primer admin y su contraseña sigue sirviendo en un navegador.
- Con la ventana cerrada el servidor sigue ocupando memoria hasta que se sale con ⌘Q.
- El arranque en frío tiene un piso: cargar la API (1 225 modelos de Pydantic y 418 rutas) toma 1,6 s. Bajarlo de unos 2,4 s pide cargar las rutas por partes, y queda para otra decisión.
