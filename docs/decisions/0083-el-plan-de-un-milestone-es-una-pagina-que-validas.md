# 0083. El plan de un milestone es una página que validas

Fecha: 2026-12-24 · Estado: aceptada · RAD-212 · sigue a las ADR 0052, 0056 y 0061

## Contexto

Un milestone dice qué tickets trae y en qué olas, pero no para qué, qué se decidió ni cómo se sabe que quedó. Eso vivía en el chat o en un archivo del repositorio. Sin ello, un Claude que trabaja solo pregunta a cada paso o decide por su cuenta. La v0.2.0 se programó así, con un documento validado una vez, y funcionó.

## Decisión

- **D1. El plan es una página de Docs.** Se liga al milestone en la tabla `folio_milestone_plans`, una página por milestone. No hay un editor nuevo ni un texto aparte: la página ya tiene permisos, versiones, comentarios y búsqueda. También sirve una página que ya existe. Si va a la papelera o se archiva, el milestone queda sin plan.
- **D2. Validado quiere decir publicado por una persona.** No hay un estado guardado: cuenta la última versión que aprobó una persona, o que publicó ella misma en la app. Por eso el historial de validaciones es el de versiones. Una versión publicada con un token no cuenta.
- **D3. Solo se valida en la app.** Con un token, validar contesta 403. Tu Claude usa tu token: si pudiera validar, el plan se aprobaría solo.
- **D4. Las olas nunca se escriben.** La página lleva el bloque vivo de olas del milestone y Radicle lo pone si falta. Un plan no puede decir un orden distinto al de los tickets.
- **D5. Un cambio espera; lo validado sigue contando.** Lo que escribe un agente va a Por aprobar. La pestaña enseña solo lo que cambia, lista por lista y punto por punto, junto a la nota de quien lo escribió.
- **D6. Se ejecuta con un prompt.** **Copiar como prompt** arma el texto con lo que falta, ola por ola. Radicle no ejecuta nada. Un ticket que espera una decisión solo detiene a los que dependen de él, y las decisiones pendientes se dicen juntas al final.
- **D7. Lo escribe quien edita los tickets del proyecto** y puede crear páginas en el espacio. Quien no puede abrir la página sabe que hay un plan, sin ver su título ni su texto.

## Probado

Con un Claude (el modelo Haiku) conectado por MCP y los prompts que copia la app:

- Escribió un plan al primer intento. Antes creó tres tickets, les puso estimado y dijo cuál bloquea a cuál.
- Cambió una decisión. La versión validada siguió contando hasta validar la nueva.
- Ejecutó un milestone de tres tickets. Terminó dos y dejó esperando el que necesitaba a una persona. En la primera prueba ese ticket detuvo también la ola siguiente, y de ahí salió la regla de D6.
- Leyó el plan de la v0.2.0, el de `docs/milestones/`, y avisó que nombraba tickets que no estaban en ese milestone.

## Consecuencias

- Migración 0106: tabla `folio_milestone_plans` y el tipo de página `plan`.
- Sin Docs no hay pestaña Plan. El resto del milestone sigue igual.
- El bloque de olas guarda el nombre del milestone. Si cambia de nombre, hay que ponerlo otra vez.
- El prompt lista hasta 60 tickets y dice cuántos faltan. El resto se lee con `get_milestone_waves`.
