# 0071. Cada persona crea su contraseña con un link, y entra a tu Mac por la red local

Fecha: 2026-12-24 · Estado: aceptada · RAD-182 · cambia E3 y E4 de la ADR 0051

## Contexto

La app de Mac tiene una sola persona dueña, que entra sin contraseña (ADR 0051). Un admin ya podía crear la cuenta de alguien más, pero con una contraseña temporal que él mismo inventaba y mandaba. Esa persona tampoco tenía por dónde entrar, porque la app solo responde en `127.0.0.1`. El plan de la 0.2.0 ya decía cómo: por la red local, apagado por defecto y con un aviso al encenderlo.

## Decisión

**La cuenta**

- **Admin › Personas › Nueva cuenta** pide nombre, usuario y email. Nadie inventa contraseñas de otros.
- Al crearla sale un link (`/invite/…`) con el mensaje listo para copiar. Quien lo abre ve su usuario, crea su contraseña y ya está dentro.
- El link dura 7 días y sirve una vez. Hay uno por persona: **Nuevo link** hace otro y el anterior deja de servir. La base guarda solo su hash (migración 0094) y el audit log dice que se hizo, nunca cuál es.
- **Nuevo link** también es la salida de quien olvidó su contraseña. La de antes funciona hasta que crea la nueva, y al crearla se cierran sus otras sesiones.
- Un agente entra con su token, así que no lleva link (`not_a_person`). Tampoco una cuenta desactivada (`user_inactive`) ni una instancia donde solo se entra por SSO.
- `POST /api/v1/users` sigue aceptando `password`, para quien crea cuentas con un script.
- Por MCP, `invite_person` hace lo mismo, solo para admins de instancia.

**La red local**

- La ventana usa siempre `127.0.0.1`. Encender la red abre una segunda puerta en el mismo puerto y con el mismo servidor, y apagarla la cierra y corta a quien estaba conectado por ahí. No hay que reiniciar.
- Llega apagada. El switch está en Admin › Personas y junto al link de cada cuenta. Al encenderlo avisa que cualquiera en ese wifi verá la pantalla de entrada y que la conexión no va cifrada. Mientras está encendida, la tarjeta lo dice con la dirección.
- Radicle lo recuerda al volver a abrir.
- Rechaza direcciones de internet, aunque el router tenga el puerto abierto. Una VPN entre computadoras conocidas sí pasa.
- Solo la mueve su dueño, en la app y en esa Mac (`only_on_this_mac`). Ni un token ni alguien que entró por la red, aunque sea admin. No hay tool del MCP: un agente no abre una puerta de tu computadora. Cada cambio queda en el audit log.
- En un servidor no existe (`not_desktop`), porque ya tiene su dirección.
- Con la puerta abierta, los links que son para otros (invitaciones, vistas públicas de Planeación y formularios) salen con la dirección de la red.

**Quién es "la Mac"**

- La ADR 0051 trataba como dueño a cualquiera que usara la app de Mac. Ahora lo es solo el admin más antiguo, conectado desde la misma Mac. Solo a él no se le pide la contraseña actual ni se le quita **Cerrar sesión**.
- La entrada sin contraseña de la ventana no responde por la red, aunque alguien tenga la llave.

## Consecuencias

- Una persona entra solo mientras tu Mac está prendida, con Radicle abierto y en la misma red.
- Sin HTTPS, alguien en esa red podría leer lo que viaja, contraseñas incluidas. Por eso el aviso pide una red de confianza. Cifrarla pide un certificado que cada navegador acepte, y queda para otra decisión.
- La dirección de una Mac puede cambiar al cambiar de red. La cuenta y la contraseña siguen iguales, pero hay que mandar la dirección nueva.
- macOS puede preguntar si Radicle acepta conexiones, por su firewall.
- El link va en la dirección de la página, así que en un servidor puede quedar en el log de accesos. Sirve una vez y vence. La app de Mac no escribe ese log.
- Entrar no da acceso a ningún proyecto: eso sigue en los miembros de cada uno.
