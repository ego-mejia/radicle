# 0079. Los reportes solo dicen números que Radicle comprobó

Fecha: 2026-12-24 · Estado: aceptada · RAD-192 · sigue a las ADR 0052 y 0056

## Contexto

Un reporte escrito por un modelo suele empezar con relleno y llevar números que nadie puede comprobar. Pedirle en el prompt que no invente no basta: quien lo lee no sabe si cumplió. Pixel escribe cómo va un proyecto y qué dejó hecho un ticket cerrado, y Radicle revisa lo que dice antes de que exista la página.

## Decisión

**Radicle cuenta**

- `GET /projects/{key}/report-numbers` y `GET /tickets/{key}/report-numbers`, y `get_report_numbers` en `/mcp`, dan los números que un reporte puede usar: cerrados, creados, bloqueados, atrasados, por área, por milestone, horas, días. Cada uno trae un `id` y la búsqueda de sus tickets.
- Los tickets con nivel de seguridad no cuentan, ni para quien los ve: el reporte lo lee más gente.

**Radicle comprueba**

- `save_report` recibe el título, la respuesta, el detalle y una fuente por cada número. La fuente es una de tres: el `id` de un número que Radicle calculó, una búsqueda que Radicle vuelve a contar, o un ticket donde se lee ese número (en su texto o en sus comentarios).
- Un número equivocado o sin fuente detiene todo: 422 `report_numbers`, con cuáles son y qué da Radicle. No se guarda nada.
- No son números del reporte las fechas, las claves de tickets, las versiones, los años, el código, el lugar en una lista, el nombre de un milestone ni los días que cubre el reporte ("los últimos 7 días").
- Se aceptan redondeos a los decimales que se escriben: 5.35 puede ser 5.4 o 5, nunca 6.

**Radicle arma la página**

- La respuesta va primero, luego el detalle y al final la tabla **De dónde sale cada número**, que escribe Radicle, con la liga a los tickets. Bajo el título dice de qué días o de qué ticket es.
- La primera vez que sale un ticket se ve con su título y su estado; las siguientes, solo su clave con liga.
- Es una página de tipo `report`, ligada al proyecto y al ticket, en el espacio donde ya están las páginas de ese proyecto y en su carpeta de reportes si existe.
- Siempre espera en Por aprobar, también si la manda una persona que puede publicar. Una página nueva se abre ahí en **Vista previa**, para leerla antes de ver sus campos.
- Un ticket tiene un reporte. Otro se rechaza con 409 y el `id` del que hay, para escribir encima.

**Pixel**

- Trae la skill `direct-reports`: primero la respuesta, cada número con su fuente, una gráfica solo si ayuda más que una frase, sin relleno y sin repetir el ticket, con ejemplos buenos y malos. Si un ticket no dice qué se hizo, no escribe nada y pregunta. Comparte `clear-writing` con Pluma: en `agent.json`, `from` dice de qué agente es la skill, así hay una sola.
- Siete casos en el laboratorio de prompts y ocho en la skill califican lo directo (la primera frase contesta y no hay relleno) y lo correcto (cada número está en los datos).
- `save_report` se suma a la lista D5 de la ADR 0056.

**Cuánto cuesta**

- Medido con Haiku y Sonnet: 11 y 20 segundos para un ticket, 32 y 24 para un proyecto, con 34 a 37 mil y 51 a 52 mil tokens nuevos. La app enseña 1 minuto, hasta 2, y 35 mil o 50 mil tokens, hasta el doble.
- En esas cuatro corridas Radicle rechazó un número: el ticket decía "diez" con letras. Ahora también lee del dos al doce con letras.
- En otra corrida, Sonnet buscó una consulta cualquiera que diera 7 para justificar "los 7 días anteriores", y se corrigió solo. Por eso los días del periodo ya no piden fuente.

## Consecuencias

- Migración 0102: agrega `report` a los tipos de documento.
- El reporte dice los números del momento en que se escribió. Las ligas de la tabla abren la búsqueda de hoy, que puede dar otro número.
- Un número escrito con letras en el reporte no se revisa: "cinco tickets" pasa. La skill pide usar cifras y quien aprueba lo lee.
- Comprobar que un ticket dice "40" no prueba que diga 40 correos. La tabla enseña el ticket para que quien aprueba lo revise en un clic.
- Un número suelto entre 1900 y 2099 se toma como un año.
- Docket cuenta y Folio escribe la página, por `radicle.docket.public` (ADR 0034).
