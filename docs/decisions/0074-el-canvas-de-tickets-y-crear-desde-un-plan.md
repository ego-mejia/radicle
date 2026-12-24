# 0074. El canvas de tickets: olas, flechas y los pasos de cada uno

Fecha: 2026-12-24 · Estado: aceptada · RAD-199 · sigue a las ADR 0055, 0061, 0065, 0072 y 0073

## Contexto

Las olas de un milestone (ADR 0061) dicen qué va al mismo tiempo, y un flujo (ADR 0065) dice cómo se hace un trabajo. Estaban en dos lugares: no se veía qué ticket detiene a cuál ni en qué paso va cada uno, y pasar una planeación a tickets era uno por uno.

## Decisión

**Un mapa, sin otro motor**

- Planeación tiene la pestaña **Canvas**: los tickets de un milestone en columnas, una por ola, con una flecha de cada ticket al que tiene que esperarlo.
- No guarda nada nuevo. Las columnas son las olas de la ADR 0061, las flechas son las ligas `blocks` y los pasos son la corrida de la ADR 0055. Por eso no hay migración, y lo que cambia ahí cambia en el ticket, en la página del milestone y por MCP.
- Se arrastra un ticket a otra ola, su punto al ticket que tiene que esperar, y uno sin milestone a una ola. La flecha se quita en su centro.
- `GET …/milestones/{name}/waves` ahora trae las ligas y, por ticket, su última corrida: en qué paso va, cuántos lleva y si espera a una persona. Regresar a un paso descuenta los que venían después, igual que en el lienzo de la ADR 0072.

**Entrar a un ticket**

- Un clic abre el lienzo de la ADR 0072 con sus pasos. Si no ha empezado, se ven los pasos que seguiría y **Empezar**.
- El flujo con el que se resuelven los tickets se elige en el canvas y se recuerda en ese navegador: es una preferencia para empezar, no una regla del proyecto.

**La plantilla de 8 pasos**

- Explicar lo que pasa, lluvia de ideas, evaluarlas, conseguir datos, generar el reporte, tú decides, ejecutar, y pruebas y métricas. Se detiene dos veces a esperar a una persona: al decidir y al final.
- La crea la app con un clic, en el idioma de quien la pide, y es un flujo del proyecto como cualquier otro. No llega sembrada en cada instalación: tendría un solo idioma y aparecería en proyectos que no la pidieron.

**Crear tickets desde un plan**

- `POST …/milestones/{name}/tickets` y `plan_tickets` reciben una lista en orden, donde cada ticket dice si va al mismo tiempo que el anterior. Los que van juntos quedan bloqueados por los que van antes, y las olas salen de esas ligas.
- Se crean todos o ninguno, hasta 50, y el error dice cuál ticket del plan está mal.
- En la app se pega la lista completa: un renglón es un ticket, los renglones con sangría son su checklist, y un espacio o un título empieza lo que va después. Antes de crear se ve la ola de cada uno.
- Radicle no lee el plan con un modelo (ADR 0052). Si la planeación es una plática, tu Claude arma la lista y la crea por MCP.

## Consecuencias

- Entre dos olas de tres tickets hay nueve flechas. Es lo que quiere decir "todos esperan a todos"; quien quiera menos las quita.
- Una flecha que salta olas pasa entre los renglones para que ninguna tarjeta la tape.
- El canvas es de un milestone a la vez. El Roadmap sigue siendo la vista de todos.
- Dibujar una flecha necesita el puntero. Con el teclado, la liga se agrega en la página del ticket.
