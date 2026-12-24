# Radicle en Orca

Tu Radicle junto a tus agentes: proyectos, tickets, olas y aprobaciones en la barra derecha de Orca, y un Pizarrón para las vistas que quieres tener a la mano.

[In English](README.md)

![La pestaña Radicle en la barra derecha y el Pizarrón en el centro de Orca](../../docs/images/orca-plugin-es.png)

## Qué hace

- **Pizarrón.** Guarda las olas, la carga, un ticket, su mapa o tus proyectos. Cámbiales el nombre, fíjalos y ponlos en orden. El Pizarrón también se abre como pestaña en el centro: arrastra cada vista a donde la quieras, o ábrela en grande.
- **Tickets.** Encuéntralos por texto, proyecto o estado, y lee a quién esperan y qué destraban. **Copiar para el chat** copia "Trabaja en PA-9 de Radicle", listo para pegarlo a tu agente.
- **Olas.** Qué corre al mismo tiempo en un milestone, qué espera y cuánto toma con agentes.
- **Por aprobar.** Di que sí o que no a prompts, skills y etapas de flujos. La barra de estado dice cuántos te esperan.

Sigue el idioma de Orca (español o inglés) y su tema.

## Instálalo

Necesitas Orca 1.4.274 o más nuevo y una copia de este repositorio en tu computadora. Las olas y la carga piden Radicle 0.2.0 o más nuevo.

1. En Orca, abre **Settings › Plugins** y prende los plugins.
2. En una terminal, desde la raíz de este repositorio:

   ```bash
   orca plugin install integrations/orca
   ```

   Orca dice qué puede hacer el plugin y escribe el mismo comando con `--approve` y un código. Corre ese para aceptar.

3. Presiona el brote de Radicle en la barra derecha.
4. En Radicle, baja hasta el final de la barra lateral, haz clic en tu nombre y elige **Perfil**. En **Tokens personales** escribe `orca`, haz clic en **Nuevo token**, copia el cuadro **Token** y pégalo en el panel, que también trae estos pasos. La app de Mac responde en `http://127.0.0.1:47800`; si usas un servidor, escribe su dirección con `https://`.

Para actualizarlo, baja lo nuevo de este repositorio y corre el mismo comando. Para quitarlo, usa **Settings › Plugins**.

## Qué estás aprobando

Orca le llama _full access_ porque el plugin corre un programa chico propio: es la única parte que puede hablar con tu Radicle. Esto hace con ese acceso:

| Permiso                   | Para qué                                                           |
| ------------------------- | ------------------------------------------------------------------ |
| Un programa con tu cuenta | Llamar a la API de tu Radicle, y nada más en la red                |
| Sus propios secretos      | Guardar tu token cifrado por el sistema                            |
| Sus propios datos         | Guardar las vistas de tu Pizarrón                                  |
| Leer y cambiar workspaces | Abrir el Pizarrón como pestaña del proyecto que tienes en pantalla |

El token nunca llega a las páginas: solo lo tiene el programa, y lo manda solo a la dirección con la que lo guardaste. El plugin ve y hace lo mismo que tú en Radicle, no escribe en tus terminales y no les manda nada a tus agentes.

Orca abre una pestaña a partir de un archivo, así que la primera vez que abres el Pizarrón en un proyecto pregunta si crea `radicle.radicle-board`. El archivo va vacío. Tus vistas viven en el plugin, así que puedes borrarlo o agregarlo a tu `.gitignore`.

## Trabajar en el plugin

No hay paso de compilación ni dependencias: Orca lee el TypeScript tal como está.

```bash
scripts/orca-plugin.sh   # formato, tipos, manifiesto y pruebas
```

`src/worker` habla con Radicle, `src/panel` es la barra, `src/board` es el Pizarrón y `src/views` dibuja lo que muestran los dos. Las decisiones están en la [ADR 0062](../../docs/decisions/0062-plugin-de-orca.md).
