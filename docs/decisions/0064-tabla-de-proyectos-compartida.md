# 0064. La tabla de proyectos se guarda, se comparte y se publica

Fecha: 2026-12-23 · Estado: aceptada · RAD-188 · sigue la maqueta S

## Contexto

Quien dirige un equipo arma en Planeación una tabla de proyectos con fechas y necesita enseñarla: a su equipo, para verla o para cambiarla, y a gente sin cuenta. En Radicle nadie ve un proyecto en el que no está, y una tabla compartida no puede ser la puerta de atrás.

## Decisión

- **D1. Una fila por proyecto.** Inicio, fin, avance, estado y siguiente milestone salen de sus milestones abiertos. En una vista guardada se pueden escribir el inicio, el fin y el responsable; lo escrito gana y se marca. Si alguien escribe un fin y el pronóstico cae después, el proyecto queda en riesgo.
- **D2. Guardar fija los proyectos.** Aunque se guarde con Todos, un proyecto creado después no entra solo. Así nada nuevo se comparte sin que alguien lo decida.
- **D3. Compartir no da acceso a proyectos.** Cada persona ve las filas de sus proyectos, calculadas para ella, y nada le dice que hay más. Quien puede editar no ve ni borra lo que no alcanza a ver: esas filas se quedan como estaban. Compartir, publicar y borrar es solo de quien hizo la vista.
- **D4. El link público es más estricto que compartir.** Solo muestra proyectos que administra quien hizo la vista, y se revisa cada vez que se abre: si deja de administrar uno, su fila sale en ese momento. Alguien con permiso de editar no puede meter un proyecto en el link. Salen solo las columnas elegidas, el responsable con su nombre y sin su usuario, y nunca un ticket.
- **D5. Revocar es para siempre.** El link deja de abrir en el acto y uno nuevo lleva otra dirección. Crear y revocar quedan en la auditoría. La página pide a los buscadores que no la guarden.
- **D6. Exportar se hace en el navegador.** CSV e imagen salen de lo que la persona ya tiene en pantalla, así que no hay otra ruta que cuidar.

## Consecuencias

- Dos personas pueden ver avances distintos del mismo proyecto si no ven los mismos tickets, igual que en el resto de Planeación.
- Un miembro que no administra ningún proyecto de la tabla puede compartirla con cuentas, pero no publicarla.
- Por MCP se consulta, guarda y comparte con personas y grupos. El link público se crea solo en la app: abrir algo a cualquiera lo decide una persona.
