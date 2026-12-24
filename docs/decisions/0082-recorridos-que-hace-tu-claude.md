# 0082. Tu Claude hace recorridos y Radi los corre

Fecha: 2026-12-24 · Estado: aceptada · RAD-211 · sigue a las ADR 0052 y 0054

## Contexto

Ayuda trae un recorrido por función, escrito por nosotros. No puede cubrir cómo trabaja cada equipo: en qué orden cierran un sprint o qué revisan antes de aprobar. Un Claude conectado sí sabe explicarlo, pero en el chat, lejos de los botones.

## Decisión

- **D1. Un recorrido son instrucciones, no código.** De 1 a 12 pasos con una parte de la pantalla, lo que dice Radi y si señala o da clic. Las partes salen de la misma lista que usan los recorridos de Ayuda, que ya se prueba contra la app. No se aceptan selectores de CSS: dejarían de funcionar con cada cambio de la interfaz y podrían dar clic en cualquier cosa.
- **D2. Nunca guarda ni borra.** Los botones que guardan solo se pueden señalar. Un paso que quiere darles clic se rechaza.
- **D3. El error enseña qué hacer.** Si un paso no se puede correr, la respuesta dice cuál es, por qué, y qué partes se llaman parecido. Lo que está dentro de una ventana pide un paso antes que la abra. Así tu Claude lo corrige solo.
- **D4. De quien lo hace, hasta que lo comparte.** Los de una persona solo los ve ella. Los de un agente con cuenta propia los ven todos, porque nadie más entra a esa cuenta. Lo cambia su dueño, y también un admin de la instancia cuando lo ven todos.
- **D5. Viaja como `.radicle`.** Un tipo nuevo del archivo de la ADR 0054, sin decir de quién es. Quien lo importa lo recibe como suyo, sin compartir y sin pasar por Por aprobar: no cambia nada del Radicle, solo señala.
- **D6. Un enlace lo empieza.** `/help?tour=<id>` lo corre al abrirlo. Es lo que tu Claude contesta en el chat.
- **D7. Radi cierra lo que dejó abierto.** Al pasar a otra parte cierra la ventana del paso anterior, menos si la persona escribió algo en ella.

## Probado

Un Claude (el modelo Haiku), conectado por MCP y con el prompt que copia la app, hizo dos recorridos al primer intento: uno de 4 pasos para revisar lo de los agentes y otro de 11 para crear un proyecto y su primer ticket. Los dos corrieron completos.

## Consecuencias

- Migración 0105: tabla `custom_tours`.
- Si una versión nueva de Radicle quita una parte de la pantalla, sus pasos se saltan y el resto corre. Al cambiar los pasos se vuelven a revisar todos.
- Un recorrido solo llega a lo que está en la lista. Para señalar algo nuevo hay que agregarlo a la lista y a la app, como antes.
- El texto queda en el idioma en que se escribió.
