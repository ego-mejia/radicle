# Radicle en Orca

Tu Radicle junto a tus agentes: proyectos, tickets, olas, ramas y aprobaciones en la barra derecha de Orca, y un Pizarrón para las vistas que quieres tener a la mano.

[In English](README.md)

![La pestaña Radicle en la barra derecha y el Pizarrón en el centro de Orca](https://raw.githubusercontent.com/ego-mejia/radicle/main/docs/images/orca-plugin-es.png)

## Qué hace

- **Pizarrón.** Un botón lo arma con lo que está en curso: las olas del milestone, el ticket que más desbloquea, las ramas, la carga y tus proyectos. Guarda también cualquier otra vista, cámbiales el nombre, fíjalas y ponlas en orden. El Pizarrón también se abre como pestaña en el centro: arrastra cada vista a donde la quieras, o ábrela en grande.
- **Tickets.** Encuéntralos por texto, proyecto o estado, y lee a quién esperan y qué destraban. **Copiar para el chat** copia "Trabaja en PA-9 de Radicle", listo para pegarlo a tu agente.
- **Olas.** Qué corre al mismo tiempo en un milestone, qué espera y cuánto toma con agentes. Antes de Radicle 0.2.0, un tag como `ola-3` pone el ticket en esa ola; desde la 0.2.0 lo mueves en el milestone.
- **Ramas.** Qué está integrado, qué está listo y qué se está escribiendo en el proyecto que tienes en pantalla, por ticket. Sale de git en tu computadora, así que no pide cuenta de GitHub.
- **Por aprobar.** Di que sí o que no a prompts, skills y etapas de flujos. La barra de estado dice cuántos te esperan.

Sigue el tema y el idioma de Orca. Para leerlo en el otro idioma, español o inglés, usa el menú **⋯**.

## Instálalo

Necesitas Orca 1.4.274 o más nuevo y Radicle 0.1.0 o más nuevo.

1. En Orca, abre **Settings › Plugins** y prende los plugins.
2. Busca **Radicle** ahí mismo e instálalo, o corre esto en una terminal:

   ```bash
   orca plugin install ego-mejia/radicle-orca
   ```

   Orca dice qué puede hacer el plugin y te pide aceptar. En la terminal escribe el mismo comando con `--approve` y un código: corre ese.

3. Presiona el brote de Radicle en la barra derecha.
4. En Radicle, baja hasta el final de la barra lateral, haz clic en tu nombre y elige **Perfil**. En **Tokens personales** escribe `orca`, haz clic en **Nuevo token**, copia el cuadro **Token** y pégalo en el panel, que también trae estos pasos. La app de Mac responde en `http://127.0.0.1:47800`; si usas un servidor, escribe su dirección con `https://`.

Se actualiza y se quita en **Settings › Plugins**.

## Qué estás aprobando

Orca le llama _full access_ porque el plugin corre un programa chico propio: es la única parte que puede hablar con tu Radicle. Esto hace con ese acceso:

| Permiso                   | Para qué                                                      |
| ------------------------- | ------------------------------------------------------------- |
| Un programa con tu cuenta | Llamar a la API de tu Radicle, y nada más en la red           |
| Ese mismo programa        | Leer con git las ramas del proyecto que tienes en pantalla    |
| Sus propios secretos      | Guardar tu token cifrado por el sistema                       |
| Sus propios datos         | Guardar las vistas de tu Pizarrón                             |
| Leer y cambiar workspaces | Saber qué proyecto tienes en pantalla y abrir ahí el Pizarrón |

El token nunca llega a las páginas: solo lo tiene el programa, y lo manda solo a la dirección con la que lo guardaste. El plugin ve y hace lo mismo que tú en Radicle, no escribe en tus terminales ni en tus repositorios, y no les manda nada a tus agentes.

Orca abre una pestaña a partir de un archivo, así que la primera vez que abres el Pizarrón en un proyecto pregunta si crea `radicle.radicle-board`. El archivo va vacío. Tus vistas viven en el plugin, así que puedes borrarlo o agregarlo a tu `.gitignore`.

## Trabajar en el plugin

Vive en [ego-mejia/radicle](https://github.com/ego-mejia/radicle/tree/main/integrations/orca), y [radicle-orca](https://github.com/ego-mejia/radicle-orca) es una copia de cada versión para que Orca la instale. Los issues y los pull requests van en el primero.

No hay paso de compilación ni dependencias: Orca lee el TypeScript tal como está.

```bash
scripts/orca-plugin.sh                 # formato, tipos, manifiesto y pruebas
orca plugin install integrations/orca  # prueba tu copia en Orca
scripts/orca-plugin-publish.sh         # publica la versión que dice orca-plugin.json
```

`src/worker` habla con Radicle y lee git, `src/panel` es la barra, `src/board` es el Pizarrón y `src/views` dibuja lo que muestran los dos. Las decisiones están en la [ADR 0062](https://github.com/ego-mejia/radicle/blob/main/docs/decisions/0062-plugin-de-orca.md).
