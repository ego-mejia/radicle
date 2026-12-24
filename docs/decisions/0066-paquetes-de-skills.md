# 0066. Los paquetes de skills se bajan de GitHub al instalarlos, fijos en lo que se revisó

Fecha: 2026-12-24 · Estado: aceptada · RAD-194 · sigue la maqueta S y las ADR 0049, 0052 y 0054

## Contexto

Hay repositorios públicos con skills muy buenas (Matt Pocock, gstack, Superpowers y otros). Traerlas a mano pide crear cada una y copiar sus archivos. Y una skill son instrucciones que un agente obedece, a veces con scripts: instalar lo que sea que diga hoy un repositorio ajeno es un riesgo.

## Decisión

- **D1. Un catálogo dentro de Radicle, no una copia.** `docket/core/skill_packs.json` dice de cada paquete su repositorio, su commit, su licencia y los archivos de cada skill con su hash de git. Los textos de las skills no se incluyen: se bajan de GitHub cuando alguien instala. Una instancia sin internet funciona igual, solo no instala paquetes.
- **D2. Se instala lo que se revisó.** La descarga va al commit fijo y cada archivo tiene que coincidir con su hash. Solo se habla con `api.github.com` y `raw.githubusercontent.com`, sin seguir redirecciones, con límites de tamaño.
- **D3. La revisión se enseña como es.** SkillSpector revisó cada skill antes de entrar al catálogo, y la página dice qué encontró. Busca palabras y patrones, así que también marca cosas inofensivas; por eso no se bloquea nada, pero lo de riesgo alto o crítico llega apagado. BugHunter llega apagado completo.
- **D4. Apagar es distinto de asignar.** `skills.allowed` apaga una skill para todos los agentes sin perder quién la tenía. La carpeta del agente solo lleva las permitidas.
- **D5. Instalar es la aprobación de una persona.** Si instala una persona que administra la instancia, las skills quedan aprobadas. Si instala un agente por MCP, esperan en Por aprobar.
- **D6. Actualizar nunca pisa nada.** Buscar cambios no escribe. Mandarlos crea una versión en revisión por skill, y los agentes siguen con la aprobada hasta que alguien decida. Una skill nueva del paquete llega apagada, y una que ya no está en el repositorio se queda.
- **D7. Una skill tuya con el mismo nombre manda.** La del paquete entra con el nombre del paquete antes (`gstack-qa`).

## Consecuencias

- Agregar un paquete o subir su commit es un cambio en el catálogo, con una skill por línea para que se lea en el PR.
- Lo que sale después del commit revisado no lo revisó SkillSpector. Por eso pasa por Por aprobar, donde se ven los cambios de cada archivo.
- Desinstalar borra las skills del paquete con sus versiones. Se pide confirmación, y se puede volver a instalar.
- Algunas skills esperan programas que el paquete no trae (gstack usa su propio navegador). La página lo dice.
- La foto de cada paquete es la que su dueño tiene en GitHub, guardada en Radicle para no pedírsela a nadie al abrir la página.
