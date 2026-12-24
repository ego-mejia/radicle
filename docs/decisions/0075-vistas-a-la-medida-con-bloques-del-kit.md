# 0075. Vistas a la medida: los bloques dicen qué pedir, no los números

Fecha: 2026-12-24 · Estado: aceptada · RAD-178 · sigue a las ADR 0052, 0054 y 0061

## Contexto

Con el kit de bloques (RAD-177) un agente puede dibujar cifras, barras o una lista en el chat, pero con los números que él escribe: mañana ya no son ciertos, nadie revisa de dónde salieron, y la vista se pierde con la plática. Los dashboards sí se actualizan, pero se arman a mano y no salen en el chat.

## Decisión

**La vista guarda preguntas**

- Una vista es un título, un periodo (semana o mes), un RQL opcional para toda la vista y hasta 20 bloques del kit.
- Los bloques con datos dicen qué pedir: `tiles {metrics}`, `bars {metric, split}`, `barlist {by, metric}`, `table {rows, columns}`, `list {query}`, `waves {project, milestone}`. Un bloque que llega con números se rechaza y el error dice qué lleva en su lugar. Radicle hace las cuentas cada vez que se abre.
- Nota, línea de tiempo, fases, árbol, cambios y proceso llevan lo que alguien escribió, tal como en el kit.
- Un bloque o un campo que no existe contesta con la lista de los válidos, para que el agente lo corrija solo.
- **Semana** son los últimos 7 días y **Mes** las últimas 4 semanas, las dos hasta hoy. Un periodo de calendario deja la vista vacía cada lunes. Las cifras se comparan con el periodo anterior del mismo largo. Un bloque puede salir solo en uno de los dos.

**Cada quien con sus datos**

- Las cuentas salen de los tickets que puede ver quien la abre, así que dos personas pueden ver cifras distintas en la misma vista.
- Un bloque que pide un proyecto que el lector no puede ver se vuelve una nota que lo dice, sin nombrarlo.
- Lo que escribió el autor (títulos, notas y consultas) lo lee cualquiera con quien la comparta. Compartir lo dice.

**Guardar, compartir y llevarla a otro lado**

- Nace privada. Su dueño la comparte con personas o con todos los de un proyecto, y solo él la cambia. Los demás la abren o se quedan con una copia. Sin permiso para editar no hace falta resolver quién pisó a quién.
- `/views` las lista, y `/views/{id}` la abre, cambia sus bloques, la duplica o la borra.
- En Docs es `::view{id=…}`: la página muestra la vista con los datos de quien lee.
- Va en un archivo `.radicle` (ADR 0054) con sus bloques y consultas, nunca con datos. Quien la importa la recibe privada, y no pasa por Por aprobar: no corre nada ni la lee un agente como instrucción.

**En el chat**

- `compose_view` la arma sin guardarla y `show_view` abre una guardada. La vista del chat trae Semana y Mes, sus bloques, cómo se armó y **Guardar como vista**, que pregunta antes.
- Esos botones llaman las mismas tools que el agente, a través del chat y con los permisos de la persona. En un chat que no deja llamar tools desde la vista, se ve sin botones y el cambio se le pide al agente.
- Radicle no llama a ningún modelo (ADR 0052): la caja de la app arma el prompt para tu Claude.
- `confirm` no entra en una vista: es una pregunta de ese momento, no algo que se guarda.

## Consecuencias

- Migración 0097: `custom_views` y `custom_view_shares`.
- La app agrega y cambia los bloques con datos y las notas. Los demás bloques escritos se cambian desde el chat o pegando su descripción.
- Un ticket cerrado cuenta para quien lo tiene asignado hoy. Las horas cuentan para quien las registró.
- Los dashboards siguen: son una cuadrícula de widgets por proyecto. Si con el uso las vistas los cubren, se decide en otra ADR.
