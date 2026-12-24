# 0062. Radicle dentro de Orca, como un plugin que vive en este repo

Fecha: 2026-12-23 · Estado: aceptada · RAD-215 · maqueta U1

## Contexto

Quien trabaja con agentes en Orca tiene los agentes en el centro y Radicle en otra ventana. Orca deja agregar una pestaña a su barra derecha y un editor propio para la pestaña del centro. Una página de un plugin no tiene red: solo puede hablar con el programa del plugin (su worker), que corre aparte con la cuenta de quien usa Orca.

## Decisión

- **Vive en `integrations/orca/`.** Es TypeScript sin paso de compilación y sin dependencias: Orca lo lee tal como está en el repo. Se instala desde la carpeta. `scripts/orca-plugin.sh` revisa formato, tipos, manifiesto y pruebas.
- **Usa la API REST que ya existe**, con el token personal de quien lo conecta. Ve y puede lo mismo que esa persona en Radicle. No agrega endpoints ni reglas: la lógica sigue en `services/`.
- **El token se queda en el worker.** Se escribe una vez en la página de conectar y se guarda cifrado con el llavero del sistema, junto a su dirección, para que nunca viaje a otra. Fuera de la red local pide https y no sigue redirecciones. Las páginas nunca lo reciben de vuelta.
- **Un solo Pizarrón.** Las vistas guardadas viven en los datos del plugin y las comparten la barra y la pestaña del centro. El archivo `.radicle-board` solo abre esa pestaña: Orca abre un editor propio a partir de un archivo. No guarda datos, así que da igual borrarlo o no subirlo al repo. El panel pregunta antes de crearlo.
- **Los permisos son los mínimos.** Se pide cada capacidad cuando una función la usa. No escribe en terminales ni manda mensajes a los agentes: "Trabajar en RAD-12" copia el texto para pegarlo en el chat.
- **La barra de estado cuenta lo que espera un sí.** El worker lo revisa cada minuto; con cero, o sin conexión, no se ve. Orca no deja que ese botón abra un panel, así que dice qué espera y dónde se decide.
- **Aprobar pide confirmar**, porque una versión aprobada se usa desde ese momento. Lo que hay que leer completo antes de decidir (páginas de Docs, preguntas de un flow) se abre en Radicle.
- **Dibuja con los colores de Orca** y usa el lima de Radicle solo como relleno (ADR 0053).

## Consecuencias

- Hay que aprobar el plugin como de acceso completo, porque tiene worker. La guía dice qué hace y qué no.
- Las ramas con avance (RAD-171) y las vistas que arma Claude (RAD-178) todavía no están en la API. Cuando estén, son otro tipo de vista del mismo Pizarrón.
- Instalarlo por dirección de Git pide que el manifiesto esté en la raíz de un repo. Mientras viva aquí, se instala desde la carpeta.
