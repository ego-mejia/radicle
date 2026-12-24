# 0063. Buscar por significado con el Ollama de la computadora

Fecha: 2026-12-23 · Estado: aceptada · RAD-216 · amplía la D6 de la ADR 0052 y la ADR 0037

## Contexto

Docs busca por significado con un modelo de embeddings que Radicle descarga y corre (RAD-203). El que viene recomendado, `multilingual-e5-small`, es ligero pero encuentra poco. En una prueba con 40 preguntas, en español y en inglés, sobre estas ADR, partidas en 199 secciones, contamos cuántas veces la respuesta sale entre las tres primeras:

| Modelo | Entre las 3 primeras | Tamaño |
|---|---|---|
| Qwen3 Embedding 4B | 92.5 % | 2.5 GB |
| EmbeddingGemma | 85 % | 621 MB |
| multilingual-e5-small | 55 % | 470 MB |

Los dos primeros corren bien en Ollama, que usa la tarjeta gráfica de la computadora. Correrlos dentro de Radicle pediría otro motor y descargas grandes.

La ADR 0052 dice que Radicle no llama a modelos de lenguaje, y Ollama también sirve modelos que escriben. Hay que dejar claro qué se le puede pedir.

## Decisión

- **D1. Solo embeddings.** Radicle le hace dos preguntas a Ollama: qué modelos tiene (`/api/tags`) y los vectores de un texto (`/api/embed`). Nunca le pide que escriba, que descargue ni que borre. Todo pasa por `platform/services/ollama.py`, y `tests/unit/test_no_llm_clients.py` falla si otro archivo lo usa o si ese pide otra cosa.
- **D2. Apagado hasta que lo prendes.** Un admin de la instancia lo prende en Folio › Admin › Modelos para buscar. Apagado, Radicle ni siquiera revisa si Ollama existe. Apagarlo deja de usar su modelo y la búsqueda vuelve a las palabras.
- **D3. Solo esta computadora.** La dirección tiene que ser `localhost`, una IP de loopback, o el nombre que Docker le da a la computadora (`host.docker.internal`, `host.containers.internal`). Otra máquina de la red se rechaza, no se siguen redirecciones y no se usa el proxy del sistema. Un modelo que Ollama manda a su nube cuenta como si no estuviera.
- **D4. Dos modelos, no cualquiera.** Cada modelo pide un texto distinto antes de la pregunta y del documento, así que el catálogo trae los dos que probamos. Agregar otro pide medirlo igual.
- **D5. Qwen se guarda con 1536 números de sus 2560.** El índice HNSW de pgvector acepta 2000 como máximo para `vector`. El modelo está entrenado para recortarse: con 1536 encontró el 90 % entre las tres primeras, una pregunta menos de 40, y en la primera acertó una más.
- **D6. Si Ollama está cerrado, nada se rompe.** La búsqueda responde por palabras y la pantalla dice qué hacer. Un trabajo cada 10 minutos calcula los vectores que faltan, así que lo publicado mientras tanto se pone al día solo.

## Consecuencias

- En una computadora con macOS 13, donde el motor propio no corre, Ollama permite buscar por significado.
- La primera búsqueda después de un rato tarda más, porque Ollama vuelve a cargar el modelo. Pasados 20 segundos la búsqueda responde por palabras.
- Cambiar de modelo recalcula todos los docs en segundo plano. Con Qwen 4B, 199 secciones tomaron 59 segundos en la computadora de la prueba; con EmbeddingGemma, 6.
- La medición es de un solo tipo de textos y de 40 preguntas: una diferencia de una o dos preguntas entre modelos no dice nada.
