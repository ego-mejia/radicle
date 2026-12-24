# 0081. Un link de GitHub se vuelve un paquete de skills, leído y revisado antes de instalar

Fecha: 2026-12-24 · Estado: aceptada · RAD-210 · sigue a las ADR 0052, 0066 y 0080

## Contexto

Los 11 paquetes que ofrece Radicle se revisaron antes de entrar al catálogo. Las skills de cualquier otro repositorio había que copiarlas a mano, sin fijar su versión y sin que nadie viera qué traían. Una skill son instrucciones que un agente sigue: instalarla a ciegas es confiar en quien la escribió.

## Decisión

- **D1. Leer no es instalar.** Un admin pega el link de un repositorio público, de una rama o de una carpeta. El worker lo lee en su commit de ese momento y lo deja en la lista como un paquete más, con su licencia, la foto de su dueño y lo que hace cada skill. Desde ahí es igual a los demás: se elige qué instalar, se actualiza por Por aprobar y se busca por lo que hace.
- **D2. Las mismas defensas de la ADR 0066.** Solo se habla con los servidores de GitHub, sin seguir redirecciones, y cada archivo se compara con su hash. La foto se vuelve a dibujar aquí, en chico, antes de guardarla.
- **D3. La revisión la hace SkillSpector, si está en la computadora.** Es el revisor gratuito de NVIDIA. No viene con Radicle: pesa 173 MB y trae librerías para llamar a modelos de lenguaje, que la ADR 0052 deja fuera. Funciona como Ollama: si está, se usa, y si no, la página dice cómo instalarlo. Corre con `--no-llm` sobre una copia que se borra al terminar, sin las llaves de Radicle, y no ejecuta nada de la skill.
- **D4. Lo dudoso pide un sí.** Sin una licencia que GitHub reconozca, sin revisión completa o con avisos de riesgo medio o más, instalar contesta 409 con las razones hasta que llega `accept: true`. La app lo pregunta en una ventana. Por MCP, el agente tiene que enseñarle las razones a una persona. Con riesgo alto, la skill llega apagada, como en los demás paquetes.
- **D5. Una revisión a medias no cuenta como limpia.** Si SkillSpector no pudo leer todo, se guarda lo que encontró y la skill dice que se revisó en parte. Si falla o tarda más de dos minutos, dice que nadie la revisó.
- **D6. Las skills muy grandes se quedan fuera, no el repositorio.** Las que pasan de 50 archivos o 500 KB, el límite de cualquier skill, no se leen y la página dice cuáles son. Un link trae hasta 100 skills.

## Medido

`ego-mejia/skills`, con 6 skills: 2 segundos sin SkillSpector y 16 con él. `anthropics/skills`: 15 skills leídas en unos 20 segundos y 4 fuera por su tamaño.

## Consecuencias

- Migración 0104: tabla `skill_pack_links`. Variable nueva `RADICLE_SKILLSPECTOR`, por si el programa está en un lugar poco común.
- Para saber si una dependencia tiene fallas conocidas, SkillSpector puede preguntar por su nombre a OSV.dev. Es lo único que sale además de las peticiones a GitHub.
- Los paquetes de un link no tienen ejemplo ni tipos: nadie los clasificó. Buscan cambios igual, pero lo que cambia no se vuelve a revisar con SkillSpector: pasa por Por aprobar, donde se ve la diferencia.
- Solo repositorios públicos. Los privados pedirían usar la conexión de GitHub de un proyecto, y un paquete es de toda la instancia.
- El Docker de Radicle no trae SkillSpector: ahí los links salen sin revisar, salvo que alguien lo agregue a su imagen.
