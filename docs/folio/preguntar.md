# Preguntar a los docs desde tu cliente MCP

Radicle no llama a ningún modelo de lenguaje (ADR 0052). Quien responde, resume o reescribe es tu cliente MCP (Claude, Codex u otro), conectado a `/mcp/folio` con tu token y con tus permisos.

## Prompts

| Prompt | Qué hace | Tools que usa |
| --- | --- | --- |
| `ask_your_docs` | Responde solo con lo que dicen los docs y cita la sección de cada afirmación. Si no está, lo dice | `search_docs`, `query_docs`, `get_page` |
| `summarize_page` | Resume una página y, si lo pides, pone el resumen arriba en el borrador | `get_page` con `draft=true`, `update_draft` |
| `rewrite_page` | Reescribe una parte más clara, más corta, más formal o en otro idioma, en el borrador | `get_page` con `draft=true`, `update_draft` |
| `review_before_publishing` | Sugiere descripción, labels y tipo de documento, y manda a aprobación | `get_metadata_schema`, `update_draft`, `submit_for_publication` |
| `build_glossary` | Propone términos con su definición; un admin de Docs los aprueba | `search_docs`, `suggest_glossary_terms` |

Nada llega a la página publicada sin pasar por la aprobación de siempre.

## La búsqueda que leen

`search_docs` devuelve la página, la sección y su link. Con un modelo local (Docs → Admin → Modelos para buscar) también busca por significado; sin modelo, por palabras.

`tests/eval/test_rag_eval.py` hace 50 preguntas sobre docs de prueba y falla si menos del 95% encuentra su página entre los 3 primeros resultados. Corre sin modelo.

## Qué escribir después

Docs → Admin → Analytics y la tool `get_search_gaps` listan lo que la gente busca sin encontrar.
