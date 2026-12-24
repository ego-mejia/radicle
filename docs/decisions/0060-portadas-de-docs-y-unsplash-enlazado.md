# 0060. Portadas de Docs, y las fotos de Unsplash enlazadas, no copiadas

Fecha: 2026-12-23 · Estado: aceptada · RAD-186 · maqueta S

## Contexto

La tarjeta Empieza aquí de cada espacio trae un fondo fijo: las raíces sobre verde. No gusta y no se puede cambiar. La maqueta S (aprobada el 23 de diciembre de 2026) pide elegir la portada del espacio y la de cada página: un color o un degradado de la paleta, una imagen de las que vienen con Radicle, una propia o una foto de Unsplash con el crédito del autor. Unsplash sale apagado hasta que un admin de la instancia pone su llave (decisión 6 del plan v0.2.0).

El ticket dice que la foto de Unsplash se guarda en Radicle. Las reglas de la API de Unsplash, revisadas el 23 de diciembre de 2026 (help.unsplash.com, "Unsplash API Guidelines" y "Guideline: Hotlinking Images"), piden:

1. **Enlazar, no copiar.** Toda foto se muestra con las URLs que da la API en `photo.urls`, en cualquier uso y no solo en la búsqueda: las vistas cuentan para el fotógrafo. Quien quiera alojar las fotos en su propia infraestructura tiene que pedírselo al equipo de la API.
2. **Avisar la descarga.** Cuando alguien elige una foto para algo, como una portada, la app llama a `photo.links.download_location`.
3. **Dar crédito.** El nombre del fotógrafo con link a su perfil, y Unsplash con link, los dos con `utm_source=<nombre de la app>&utm_medium=referral`.
4. **La llave no sale del servidor.** Si la búsqueda se hace desde el navegador, pasa por un proxy.

Guardar una copia de la foto choca con la regla 1.

## Decisión

- **Se siguen las reglas de Unsplash.** Lo que se guarda en Radicle es la elección: el id de la foto, su URL en `images.unsplash.com`, su color promedio, el autor y los links del crédito. Los bytes no se copian; el navegador carga la foto desde Unsplash.
- **El servidor arma la portada.** Al elegir una foto, Radicle la pide a la API por su id (no confía en lo que manda el navegador), revisa que la URL sea de `images.unsplash.com` y avisa la descarga. La búsqueda también pasa por el servidor. Todo va por `safe_fetch`, y la llave solo viaja a `api.unsplash.com`.
- **La llave vive cifrada en Admin › Integraciones**, como los otros secretos (`crypto.encrypt`), junto al nombre de la app que se registró en Unsplash, que va en los `utm_source`. Sin llave la pestaña Unsplash no aparece y la API contesta 409 con qué hacer.
- **Crédito en cada portada de Unsplash:** "Foto de <autor> en Unsplash", con los dos links.
- **Cómo se guarda una portada.** Espacios y páginas suman una columna `cover` (jsonb) para lo que no es una imagen subida: `{"preset": "gradient-lime"}` o `{"unsplash": {...}}`. Las imágenes subidas siguen en `cover_asset_id`. Elegir una portada borra la otra.
- **Catálogo.** Colores sólidos y degradados con los colores de `theme.ts`, e imágenes de la galería dibujadas en SVG dentro del repo, sin fotos de stock. El servidor valida las llaves y las lista en `GET /api/v1/folio/covers`.
- **Imágenes del espacio.** Una imagen para la portada del espacio se sube al espacio (`folio_assets.space_id`); la ve quien ve el espacio y la sube un admin del espacio.
- **Sin portada, todo queda limpio:** la tarjeta Empieza aquí, la lectura de una página y su link público, sin dibujo de fondo.
- **También por MCP:** `list_covers` y `set_cover` en el servidor de Docs.

## Consecuencias

- Una portada de Unsplash necesita internet al leer. Sin conexión, o si Unsplash quita la foto, se ve su color promedio.
- Quien abre una página con portada de Unsplash le pide la imagen a `images.unsplash.com`, así que Unsplash ve su IP. Admin lo explica junto a la llave; quien no lo quiera deja Unsplash apagado y sube sus imágenes.
- La llave de prueba de Unsplash permite 50 pedidos por hora y la de producción 1000; cada búsqueda es uno y elegir una foto son dos. Para más que la prueba, la app se pasa a producción en Unsplash.
- Si algún día se quiere copiar las fotos, primero hay que acordarlo con Unsplash y cambiar esta ADR.
