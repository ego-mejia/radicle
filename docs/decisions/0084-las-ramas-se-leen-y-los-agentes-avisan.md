# 0084. Las ramas se leen de GitHub y los agentes avisan de las suyas

Fecha: 2026-12-24 · Estado: aceptada · RAD-171 · cambia la última consecuencia de la ADR 0067

## Contexto

Un milestone se programa con muchas ramas a la vez: una por ola y, de ella, una por entregable. Para saber cómo va había que abrir GitHub y leer una por una de dónde sale, si va atrás y de qué ticket es. Lo que un agente todavía no sube no se ve en ningún lado.

## Decisión

- **D1. Dos fuentes, una vista.** Lo que está en GitHub se lee de GitHub. Lo que un agente trabaja en su computadora lo avisa él con `report_branches`, desde antes del primer push. Cuando la rama llega a GitHub, su base y sus líneas salen de ahí. Funciona también sin GitHub conectado.
- **D2. La base es la rama de la que sale.** Si tiene un PR, es la del PR. Si no, es la última rama cuyos commits lleva dentro, siguiendo el primer padre de cada commit. Una rama que ya era su base lo sigue siendo aunque avance.
- **D3. Una rama junta trabajo cuando otras entran en ella.** Esa es un nivel del árbol, como la de una ola. Debajo va una fila por ticket con sus entregables. Si sus tickets están en una ola del milestone, dice cuál y qué tickets no tienen rama todavía.
- **D4. La etapa se deduce.** Planeación, desarrollo, revisión, pruebas o lista para unir salen del PR y sus pruebas, de lo que avisó el agente y del estado del ticket, en ese orden. Una persona puede corregir la etapa o el ticket, y lo suyo manda.
- **D5. Se pregunta poco.** Cada lectura compara solo lo que se movió: hasta 40 ramas y 15 PRs. Lo demás espera la siguiente, dos minutos después.
- **D6. Radicle escribe en GitHub solo dos cosas**: traer lo nuevo de la base a una rama, con un merge, y abrir su PR. En la app las confirma una persona; el PR enseña antes su texto, con un aviso si el repo es público. Por MCP, el agente confirma en el chat. Nunca hace rebase, ni fuerza un push, ni une a la rama principal, ni borra.
- **D7. El token sigue leyendo por defecto.** Escribir pide otros permisos (*Contents* y *Pull requests*), así que se escoge al sacar el token. Con uno que solo lee, la app dice cómo cambiarlo. Leer las pruebas pide *Actions* y *Commit statuses*, solo para leer.

## Probado

Con un Claude (el modelo Haiku) conectado por MCP: contestó "¿Qué ramas hay?" con la base y la etapa de cada una, y avisó dos ramas de su ticket sin subir. En el primer intento no encontró `report_branches`; por eso las instrucciones del servidor ahora la nombran.

## Consecuencias

- Migración 0107: tabla `repo_branches`.
- Un ticket en To Do se queda en planeación aunque su rama tenga commits: manda el tablero.
- Las ramas que nadie toca en 30 días solo se cuentan. Lo que ya entró a la rama principal se ve 14 días.
- Un PR de un fork se ve, pero su rama no se puede actualizar.
- Un token creado antes no lee las pruebas: esa parte sale vacía hasta cambiarlo.
- El bloque `branches` es el 17 del kit y se puede guardar en una vista.
