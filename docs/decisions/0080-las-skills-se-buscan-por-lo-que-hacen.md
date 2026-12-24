# 0080. Las skills se buscan por lo que hacen, también las que no están instaladas

Fecha: 2026-12-24 · Estado: aceptada · RAD-209 · cambia D1 de la ADR 0066 y sigue a las ADR 0052, 0063 y 0076

## Contexto

Entre las propias y las de los paquetes hay más de 200 skills. El buscador comparaba letras con el nombre, así que encontrar una pedía saber cómo se llama. Y el catálogo de paquetes solo guardaba los nombres: no había qué comparar sin instalar todo.

## Decisión

- **D1. El catálogo dice qué hace cada skill.** `docket/core/skill_about.json` guarda la descripción que su autor puso en `SKILL.md`, cortada a unos 300 caracteres. Los demás textos se siguen bajando solo al instalar. Todos los paquetes son MIT o Apache-2.0, y la página ya enseña su repositorio y su licencia. Una prueba falla si a una skill del catálogo le falta su descripción.
- **D2. Por significado y por palabras.** Con un modelo de búsqueda activo (ADR 0052) se compara la pregunta con lo que cada skill dice de sí: su nombre con su descripción, y cuándo se usa. Las palabras cuentan aparte, con todas en una misma parte del texto, y las dos listas se juntan como en la búsqueda de Docs. Sin modelo, o si no contesta, busca por palabras y lo dice.
- **D3. El texto de adentro solo cuenta por palabras.** Compararlo por significado subía a las instaladas nada más por tener más texto, sin acertar más.
- **D4. Dice por qué.** Se marcan las palabras que coinciden, y si están dentro de la skill se cita esa parte.
- **D5. El índice se arregla solo.** Cada búsqueda revisa si algo cambió y se lo pide al worker, que hace los vectores (`skill_vectors`). Mientras tanto se usan los de antes. Al apagar el modelo se borran.
- **D6. Nada sale de la computadora.** El modelo es el local que ya usa Docs, y Radicle no llama a ningún LLM.

## Medido

Con 40 preguntas, 31 en español y casi todas sobre skills en inglés, y `multilingual-e5-small`, el modelo más chico: la skill esperada sale primera en 27, entre las tres primeras en 33 y entre las seis en 37. Contesta en 0.04 segundos. Comparar también el texto de adentro, solo por significado, daba 28, 33 y 36.

## Consecuencias

- Migración 0103: tabla `skill_vectors`.
- Siempre hay unas más parecidas que otras, aunque ninguna sirva: pedir una receta de cocina también da una lista. Los parecidos de una pregunta con sentido y de una sin él casi se tocan (0.822 y 0.819), así que un mínimo fijo escondería resultados buenos. Por eso el título dice que son las más parecidas, no que sean la respuesta.
- Sin modelo, una pregunta en español no encuentra una skill descrita en inglés. La página lo dice y lleva a activar uno.
- Subir el commit de un paquete pide también actualizar sus descripciones.
