# 0077. Atlas propone un plan de limpieza y una persona elige

Fecha: 2026-12-24 · Estado: aceptada · RAD-195 · sigue a las ADR 0052 y 0056

## Contexto

Un espacio de Docs se llena de páginas vacías, repetidas, viejas y borradores que nadie terminó. Ordenarlo a mano es leer todo. Un agente puede leer y proponer, pero borrar docs de alguien es lo más delicado que hace Radicle: se tiene que ver antes y poder deshacer.

## Decisión

**Qué revisa**

- Radicle da hechos, no veredictos. `scan_space` dice de cada página cuántas palabras tiene, cuándo cambió, quién la escribió, cuánta gente la leyó y qué señales trae: vacía, sin título, borrador olvidado, sin lecturas, desactualizada o parecida a otra. Lo olvidado y lo no leído se cuenta en 60 días.
- "Parecida" es que comparte texto o se llama igual, quitando "v2", "(2)" y "copia". Se calcula con palabras, sin un modelo.
- Atlas lee con `get_page` lo que le llame la atención y decide. Una página que nadie lee puede ser justo la de restaurar un respaldo.

**Qué propone**

- `propose_cleanup` manda un plan por espacio, con 1 a 100 cambios de cinco tipos: a la papelera, archivar, juntar, mover o renombrar. Cada uno lleva su razón.
- Radicle revisa el plan completo al recibirlo. Si un cambio no se puede hacer, contesta cuál y por qué, y no guarda nada.
- No acepta cambios que quiten una página verificada por una persona, ni mandar a la papelera una con páginas dentro que no estén en el plan.
- Un plan nuevo del mismo agente en el mismo espacio reemplaza al que esperaba. Lo que una persona ya desmarcó sale en `scan_space` como `person_said_no_to`.
- Quien propone necesita poder escribir en el espacio.

**Quién decide**

- El plan espera en Por aprobar con una casilla por cambio. Solo lo aplica una persona que administra el espacio, y puede crear y borrar en él.
- Radicle hace los cambios con los permisos de quien aprueba, no del agente. Cada uno va por separado: si uno falla, los demás siguen y se dice cuál no se pudo.

**Cómo se deshace**

- La papelera ya existía por dentro, sin pantalla. Ahora cada espacio enseña la suya en Administrar y cualquier página se manda o se regresa desde ahí. No se vacía sola.
- Al juntar dos páginas, la que se queda recibe el texto unido como una versión nueva y la otra se va a la papelera. Sus ligas llevan a la que se quedó.
- **Deshacer el plan**, en la página de Atlas, regresa todo. Si alguien cambió después una página, esa se deja como está y se dice.

**Cuánto cuesta**

- **Revisar mis docs** enseña antes cuántas páginas hay, los minutos y los tokens, y copia el prompt. Radicle no lo corre (ADR 0052).
- El cálculo sale de medirlo: 20 páginas y carpetas tomaron unos 30 segundos y entre 19 y 38 mil tokens nuevos, con Haiku y con Sonnet. Con espacios mucho más grandes es una suposición.

**Tools**

- `scan_space` y `propose_cleanup` están en `/mcp/folio` y también en `/mcp`, junto con `get_page`, para que baste una conexión.
- `propose_cleanup` se suma a la lista D5 de la ADR 0056.

## Consecuencias

- Migración 0099: tabla `folio_cleanups` y columna `merged_into` en `folio_nodes`.
- Un tipo nuevo en Por aprobar y un aviso para quien administra el espacio.
- El Claude que ya está conectado puede trabajar como Atlas. Entonces el plan sale a nombre de esa persona; para que salga a nombre de Atlas hay que prenderlo, darle acceso al espacio y usar su token.
