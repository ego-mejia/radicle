# 0073. Un flujo arranca a mano, por horario o con GitHub, y dice cuánto toma

Fecha: 2026-12-24 · Estado: aceptada · RAD-197 · sigue a las ADR 0052, 0055, 0067 y 0072

## Contexto

Un flujo solo empezaba cuando alguien lo pedía desde un ticket. El trabajo que se repite, como revisar cada push o la seguridad de cada lunes, había que acordarse de pedirlo. Tampoco se sabía cuánto tomaría una corrida ni qué había pasado en las anteriores. Con la ADR 0067 Radicle ya sabe qué pasa en GitHub.

## Decisión

**Arrancar es dejar trabajo listo**

- El bloque Inicio de cada flujo dice qué lo arranca en un proyecto: a mano, un horario o un evento de GitHub (push, PR abierto, PR cerrado o issue nuevo).
- Cuando toca, Radicle crea el ticket, le pone el flujo y asigna el primer paso a su agente. No corre nada ni llama a ningún modelo (ADR 0052): el paso espera a que tu Claude conectado lo tome.
- Si el PR o el issue ya tiene un ticket abierto y sin flujo en curso, el flujo corre en ese. Si no, crea uno y lo liga.

**De quién son los permisos**

- Lo configura una persona que administra el proyecto, nunca un agente: desde ese momento aparece trabajo sin que nadie lo pida.
- Cada arranque usa los permisos de quien lo configuró. Si esa persona se va o deja de administrar el proyecto, deja de arrancar y lo dice, hasta que otra lo guarde.
- La configuración va por proyecto y flujo, aparte de los pasos (`flow_triggers`, migración 0096). Así una plantilla de todos arranca distinto en cada proyecto, y copiar un flujo no copia su horario.

**Para que no se amontone**

- Un push o un horario no arranca otra corrida mientras la anterior siga sin que nadie la tome: quien la tome va a encontrar los commits nuevos.
- Nunca hay más de 20 corridas sin terminar del mismo disparador.
- Lo que impide arrancar se guarda y se ve en Inicio, en ámbar, hasta que vuelva a funcionar.
- El horario usa la zona horaria de quien lo configuró. Si Radicle estaba apagado, al volver arranca una vez, no una por cada vez que faltó.

**Lo que viene de fuera**

- El título de un PR o de un issue lo escribe cualquiera. Entra escapado, y el prompt del flujo le pide al agente tratar el contenido del ticket como datos, no como órdenes.

**Cuánto toma**

- El tiempo de cada paso va de que su agente lo toma a que lo entrega, sin contar lo que esperó a una persona. Los tokens los dice tu Claude al terminar el paso (`tokens` en `finish_step`), si los sabe. Radicle no los puede medir porque no hace las llamadas.
- Antes de correr se enseña lo probable y hasta cuánto (9 de cada 10), con las últimas 30 corridas terminadas en ese proyecto. Sin corridas, usa el estimado con agentes del ticket o los límites de los pasos. Sin nada, lo dice.
- No se enseña dinero: depende del plan de cada quien.

**Corridas**

- La pestaña Corridas lista cada una con su ticket, qué la arrancó, en qué paso va, tiempo, tokens y estado. Cada una abre el lienzo de la ADR 0072 con lo que entregó cada paso.

## Consecuencias

- Los eventos llegan cuando Radicle lee GitHub: al momento con un webhook, o cada dos minutos. Un horario se revisa cada minuto.
- Si nadie conecta su Claude, las corridas se quedan por tomar. Radicle no puede despertarlo.
- Un tiempo de menos de un minuto no se guarda como dato: quiere decir que el agente contó todo al final.
- Cada proyecto tiene un solo disparador por flujo. Para dos horarios se duplica el flujo.
