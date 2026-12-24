# 0047. La UI de Gumball Factory sale de las maquetas

Fecha: 2026-12-20 · Estado: aceptada (D13 y D17 reemplazadas por la ADR 0050; D14 corregida por la ADR 0053) · RAD-96, RAD-97 · cambia el plan de RAD-96 a RAD-148

## Contexto

Entre el 2026-11-02 y el 2026-12-20 diseñamos la app completa en maquetas HTML locales: las rondas G, H e I y los laboratorios J (ícono de Radi), K (decisiones pendientes) y L (diseño). Viven en `assets/labs/`, fuera de git. En cada punto el dueño eligió una opción. Varias elecciones cambian el plan del programa (RAD-96 a RAD-148): el chat tipo Slack, la pantalla de costos y dónde corren las pruebas. El detalle de cada pantalla está en `docs/gumball-factory/ui.md`.

## Decisión

### Producto

- **D1. Chat solo con Radi.** No hay canales, mensajes directos ni threads entre personas y agentes. La única conversación es con Radi, en la app y en la terminal (MCP). Radi puede mostrar vistas dentro del chat (un ticket, un diagrama, una skill) y pide confirmación antes de actuar. Esto reemplaza el chat tipo Slack de RAD-134 a RAD-136.
- **D2. Costos fuera de esta versión.** No hay pantalla de costos ni presupuestos. El gateway sigue guardando los tokens de cada llamada en sus spans (RAD-129), así que el dato no se pierde si se retoma.
- **D3. Por aprobar es la home.** La home es la bandeja de aprobaciones: gates de flows, versiones de skills, prompts y acciones que un agente pide por MCP. Se aprueba desde la app o desde el chat con Radi.
- **D4. Todo por MCP.** Cada pantalla tiene sus tools. Quien trabaja con su Claude no necesita abrir la app para nada que la app permita hacer.
- **D5. Skills de la empresa.** Una skill es un paquete: `SKILL.md`, scripts de Python, referencias y casos de prueba. Pertenece a la organización y lleva el proyecto como etiqueta. Cada versión nueva pasa por Por aprobar antes de que un agente la cargue. Se asigna a agentes.
- **D6. Las pruebas las corre el Claude del usuario.** Los tests de skills, los evals de prompts y las simulaciones de flows corren en el Claude de quien prueba, por MCP. La app guarda y muestra los resultados. No hay un runner de pruebas en el servidor en esta versión.
- **D7. Laboratorio de prompts.** El prompt de cada agente tiene versiones. El laboratorio compara dos versiones contra un eval set (RAD-145) con los resultados que manda el Claude del usuario.
- **D8. Ficha de agente.** Muestra permisos, tareas, tickets y prompt. Nada de costos.
- **D9. Planeación.** Tickets suma milestones y una vista de planeación por milestone y sprint.

### Docs

- **D10. Espacios por proyecto.** La home de Docs es la Biblioteca de toda la organización, ordenada por cambios recientes. Cada proyecto tiene su espacio, que abre en la vista Panel.
- **D11. Bloques nuevos.** SVG en línea, diagrama de secuencia desde texto (con vista previa mientras se edita), gráfica de datos y HTML. Cada bloque tiene un botón para ver su código.
- **D12. HTML aislado.** El bloque HTML corre en un `iframe` con `sandbox="allow-scripts"`, sin `allow-same-origin`, y con la CSP `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'`. No tiene red, cookies ni sesión. Extiende la ADR 0043.

### Identidad

- **D13. Nombre.** Gumball Factory (ADR 0046). La organización de ejemplo es Ego Machina. Las secciones se llaman Tickets y Docs (RAD-109).
- **D14. Color.** Primario lima `#C6F432` con texto negro encima. Cuando el lima es texto sobre fondo claro, se oscurece hasta contraste 4.5:1 (corregido por la ADR 0053: ese texto va en tinta junto a una marca lima). Fondos de tono frío, sidebar tinta (oscura) y esquinas medianas. Tema claro por defecto, con oscuro.
- **D15. Tipos.** Títulos en Bricolage Grotesque 800 y texto en Figtree.
- **D16. Gráficas.** Paleta Suave, validada en claro y oscuro.
- **D17. Agentes y Radi.** Los agentes se ven en 3D con acabado cel, con el render real de Radi (RAD-102). El ícono de la app es Radi como esfera cel, sin fondo y mirando al frente. En la app de Mac va sobre un cuadro blanco.

### Orden

- **D18.** Primero el rename (ADR 0046), después la app de Mac (RAD-68) con la UI de hoy, y luego la UI nueva. La app de Mac envuelve la misma SPA, así que la UI nueva llega a la Mac con volver a compilar. Esto cambia el orden que se eligió en el laboratorio K (UI antes que Mac), por instrucción del dueño del 2026-12-20.

## Consecuencias

- RAD-130 (pantalla de costos) se cierra como won't do. RAD-128 (presupuestos) sale del programa hasta que se retomen los costos. RAD-126 se queda sin precios: solo hace que Radi pase por el gateway y guarda tokens.
- RAD-134 y RAD-136 se reescriben para el chat con Radi. RAD-135 (un thread por ticket) se cierra como won't do. RAD-138 aplica a menciones en comentarios de tickets.
- RAD-108 cambia sus tokens del morado al lima.
- Tickets nuevos: pantalla de Skills, tools MCP de skills y pruebas, laboratorio de prompts, espacios de Docs, bloques de Docs y planeación.
- Las maquetas no están en git. La spec describe cada pantalla en texto para que se pueda construir sin ellas.
