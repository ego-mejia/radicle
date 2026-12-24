# 0057. Cómo se quitan las funciones con IA

Fecha: 2026-12-23 · Estado: aceptada · RAD-213 · aplica la D1 y la D4 de la ADR 0052

## Contexto

La ADR 0052 decidió que Radicle no llama a modelos de lenguaje. Faltaba decidir cómo se quitan:

- el proveedor de IA de la instancia;
- Radi en modo LLM;
- el chat de Docs y sus preguntas sin respuesta;
- resumir, reescribir y sugerir al publicar en el editor;
- el glosario sugerido por la IA.

El documento de control pide que `/api/v1` solo cambie de forma aditiva, y quitar estas funciones borra endpoints y campos.

## Decisión

- **D1. Los endpoints y campos se van de v1.** Sin proveedor solo podrían responder un error, y Radicle sigue en 0.x. Es una excepción a la regla aditiva, solo para estas funciones:
  - se van `/admin/ai`, `/admin/assistant` (con sus `/test`), `/folio/ai/*`, `/folio/chat/*` y `/folio/admin/chat/unanswered`;
  - se van los campos `mode`, `notice` y `autoplay` de la respuesta de Radi, `ai_enabled` de los spaces y `unanswered` de la analítica de Docs y de `get_search_gaps`;
  - la tool del MCP `ask_docs` y el comando `/radicle ask` de Slack y Teams. `/radicle search` se queda.
- **D2. Lo útil pasa a prompts del MCP de Docs** (`/mcp/folio`):
  - `ask_your_docs`;
  - `summarize_page`;
  - `rewrite_page`;
  - `review_before_publishing`;
  - `build_glossary`.

  Cada prompt dice qué tools llamar. El cliente lee con `search_docs`, `query_docs` y `get_page`, y guarda con `update_draft`, `submit_for_publication` y `suggest_glossary_terms`. Nada se publica sin pasar por la aprobación de siempre.
- **D3. `get_page` puede leer el borrador.** Con `draft=true` devuelve el borrador a quien puede editar la página, para que resumir o reescribir parta de lo último y no pise cambios sin publicar.
- **D4. El glosario lo arma tu Claude.** `POST /folio/glossary/suggestions` ya no llama a un modelo: recibe los términos que escribió el cliente y los guarda como sugeridos. Los manda quien puede crear docs (`folio.create`) y un admin de Docs los aprueba, como antes. La tool `suggest_glossary_terms` hace lo mismo por MCP.
- **D5. Radi se queda con la guía.** Responde con la guía de uso y ofrece sus recorridos. En Docs aparece el mismo Radi que en Tickets, en lugar del chat de los docs.
- **D6. La migración 0083 borra lo guardado:**
  - las tablas `ai_settings` y `ai_calls`, con la llave cifrada;
  - el ajuste `assistant` de Radi en `instance_settings`;
  - las sesiones y mensajes del chat de Docs;
  - la columna `folio_spaces.ai_enabled`;
  - los vectores que hizo el proveedor en `folio_chunks`. El modelo local de búsqueda (RAD-203) los vuelve a calcular.

  El downgrade recrea las tablas y la columna vacías. Los datos no vuelven.
- **D7. Una prueba lo vigila.** Falla si un módulo del backend importa un cliente de LLM o apunta a la API de un proveedor. Los embeddings locales con onnxruntime y la descarga del modelo desde Hugging Face sí se permiten (ADR 0052, D6).
- **D8. Las variables `RADICLE_ASSISTANT_*` se ignoran.** Una instalación que las tenga sigue arrancando.

## Consecuencias

- Un cliente de la API que usaba estos endpoints recibe 404. El CHANGELOG de v0.2.0 lo dice.
- Preguntarle a los docs, resumir, reescribir, revisar y armar el glosario necesitan un cliente MCP conectado.
- `retrieval.py` se va con el chat: la búsqueda de Docs (`search_docs`) ya devuelve la sección y su link. Las 50 preguntas de la evaluación del chat se quedan y ahora miden esa búsqueda.
- La portada de Docs pierde el bloque del chat; la migración también lo quita de las portadas guardadas.
