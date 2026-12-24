# 0058. La libreta del developer

Fecha: 2026-12-23 · Estado: aceptada · RAD-166 · maqueta R5 · sigue a la ADR 0052

## Contexto

Un developer quiere platicarle al chat lo que tiene pendiente (texto, links, fotos) y que Radicle lo guarde, lo ordene por fecha y cada día le ayude a retomarlo. No es un espacio de Docs ni un tablero: son dos páginas por persona, una de pendientes y otra de lo que ya cerró. El ticket decía "Radi propone cómo quedan las entradas", pero la ADR 0052 dejó a Radicle sin modelos de lenguaje.

## Decisión

- **Quien ordena el texto es tu Claude, no Radicle.** `add_notes` recibe las entradas ya separadas, con su fecha, links y etiquetas, y guarda en `source` lo que dijiste tal cual. Las tools piden que el chat confirme contigo antes de guardar, cambiar o borrar.
- **Una entrada no es un ticket.** Vive en `notebook_entries` con su dueño, texto, fecha, links, etiquetas, imágenes, ticket o rama ligados y cuándo se empezó y se cerró. No tiene estados ni asignados.
- **Solo la ve su dueño.** Ni un admin de la instancia: la entrada de otra persona contesta 404. Un ticket ligado que ya no puedes ver sale vacío.
- **Dos páginas.** Pendientes ordena lo empezado primero y luego por fecha, o como lo anotaste. Cerrado agrupa por el día en que lo validaste y se puede reabrir.
- **Empezar** marca la entrada en curso y, si eliges un proyecto, crea su ticket asignado a ti. La rama solo se anota: la crea quien trabaja en el repo.
- **¿Dónde me quedé?** es una cuenta de tus fechas en tu zona horaria, en `get_notebook_summary` y arriba de la página. Llega como bloques del kit de UI (RAD-177), así que el chat la dibuja igual que la app.
- **En la app** se anota en una línea. "mañana revisar PA-4" guarda la fecha: se leen hoy, mañana y los días de la semana al principio o al final de la frase, con reglas y sin modelo.

## Consecuencias

- Migración 0080 con `notebook_entries`. Borrar una entrada borra sus imágenes.
- Las imágenes pierden sus datos EXIF y se reducen a 2048 px.
- Buscar no incluye la libreta: es privada y corta.
