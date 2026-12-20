# 0048. App de Mac con Tauri, el servidor empaquetado y Postgres incluido

Fecha: 2026-12-20 · Estado: aceptada · RAD-68 · sigue el orden de la ADR 0047 (D18)

## Contexto

RAD-68 pide instalar Gumball Factory como app de Mac que funcione local, sin perder la versión web. La app es FastAPI, un worker de Procrastinate y Postgres 16 con pgvector, `citext` y `pg_trgm`.

Opciones que se evaluaron:

- **A.** Tauri apuntando a un servidor remoto. No es local.
- **B.** Tauri con el servidor empaquetado y Postgres incluido.
- **C.** Cambiar a SQLite en modo local. Pierde pgvector, la búsqueda con trigramas y las migraciones, y obliga a mantener dos bases.
- **D.** Electron. Hace lo mismo que Tauri pero pesa unos 150 MB más.
- **E.** App nativa en Swift. Es reescribir la UI.

## Decisión

Se elige la opción B.

- **Shell.** Tauri 2 con el WebView de macOS (`desktop/src-tauri`).
  - Al abrir muestra una pantalla de carga con Radi y arranca el servidor.
  - Cuando el servidor imprime `READY <url>`, la ventana abre esa URL.
  - Al salir le manda SIGTERM al servidor y le da hasta 15 segundos para cerrar.
- **Servidor.** `gumball_factory.desktop` congelado con PyInstaller, en `Resources/server/`.
  - El mismo binario arranca Postgres, corre las migraciones y sirve la API y la SPA.
  - Lanza el worker como proceso hijo con `gumball-factory-server worker`.
  - Si el shell muere sin avisar, el servidor lo nota (cambia su proceso padre) y cierra todo.
- **Postgres.** 16.16 con pgvector 0.8.0, el mismo pgvector que la imagen de Docker. Va en `Resources/postgres/`.
  - Se compila desde el código fuente con `desktop/scripts/build-postgres.sh`.
  - Solo enlaza librerías de macOS (sin ICU, readline ni OpenSSL), para que la carpeta se pueda mover dentro del bundle.
  - Escucha solo en `127.0.0.1`, sin socket Unix, con una contraseña aleatoria (`scram-sha-256`).
- **Datos.** Viven en `~/Library/Application Support/Gumball Factory/`:
  - `postgres/`, `attachments/` y `logs/postgres.log`;
  - `state.json` (permisos 0600), con los puertos, la contraseña de la base y la secret key, generados en el primer arranque.
  - El log del servidor va a `~/Library/Logs/app.gumballfactory.mac/server.log`.
- **Puertos.** Son fijos: 47800 para la app y 47801 para la base. Así el origen, las cookies, el localStorage y la URL del MCP no cambian entre arranques. Si un puerto está ocupado, se elige otro y se recuerda.
- **Firma.** Ad hoc. Developer ID, notarización y actualizaciones automáticas necesitan la cuenta de Apple del dueño y quedan fuera de este paso.
- **Un solo código.** La versión web con Docker no cambia. La app usa la misma SPA y el mismo backend. Una versión nueva es volver a correr `desktop/scripts/build-mac.sh`.

## Consecuencias

- Exportar a PDF no funciona en la app. El driver de Playwright pesa 130 MB y se queda fuera; en Docker sigue funcionando.
- El build sale para la arquitectura de la Mac que compila: en Apple Silicon, una app arm64. Para Intel hay que compilar en Intel o hacer un build universal (pendiente).
- Sin Developer ID, macOS pide abrir con clic derecho > Abrir el `.dmg` que se baja de internet. El que se compila en la misma Mac abre directo.
- Widgets, la barra de menús con el avance de los flows y las notificaciones del sistema quedan para tickets aparte.
