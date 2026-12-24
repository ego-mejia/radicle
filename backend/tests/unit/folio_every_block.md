# Conecta un agente

Texto **negrita** y `código` con [link](https://radicle.dev)\
@fernando :status[Listo]{color=green} :ticket[PA-4]

## Antes de empezar

- uno
- dos

1. primero

- [x] hecho
- [ ] pendiente

> Una cita

```python
print('hola')
```

| Campo | Regla |
|---|---|
| Título | 1 a 200 |

:::panel{kind=warning}
Ojo con el token.
:::

:::expand{title="Más"}
Detalles
:::

::::columns{layout=two}
:::column
izquierda
:::
:::column
derecha
:::
::::

[[toc]]

[[children]]

![Diagrama](/api/v1/folio/assets/1 "El flujo"){size=large align=center kind=diagram tags=flujo}

::file{asset=a1 name=spec.pdf type=application/pdf size=1024}

::video{src=https://example.com/v.mp4 caption=Demo}

```visual{format=svg title="Raíz" kind=image description="Un círculo lima: la semilla de Radicle." tags="marca, logo" project=PA}
<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="var(--accent)"/></svg>
```

```mermaid{caption=Flujo description="De la A a la B." tags=flujo}
graph TD
  A-->B
```

```chart{kind=bar title="Tickets por área" description="Lo que falta por área." project=PA}
| Área | Abiertos | Cerrados |
|---|---|---|
| Legal | 3 | 5 |
| Backend | 7 | 2.5 |
```

```timeline
[x] 2026-11-01 | Beta | Equipo interno
 | Lanzamiento
```

```math
E = mc^2
```

En línea $`a^2 + b^2`$

```chart{kind=line source=table}

```

::::compare
:::side{title=Antes}
rápido
:::
:::side
más rápido
:::
::::

::pages{label=onboarding limit=5 space=docs order=title}

::database{id=6f1c3a52-9d2e-4b8a-a1f0-3c5e7d9b2a14 view=board}

::whiteboard{id=0b7e2c41-5a3d-4f6e-9c8b-1d2e3f4a5b6c}

::calendar{id=5d2f8a17-3c4b-4e6a-9f1d-2b7c8e9a0f13 view=week}

::plugin{id=radicle.countdown/countdown title="Lanzamiento V1" date=2026-12-15}

::tickets{rql="project = PA AND status != Done" title=Pendientes limit=10}

::progress{title="Avance de la fase"}

::waves{project=PA milestone=V1 view=load}

::view{id=7c9e6679-7425-40de-944b-e07fc1f90ae7 range=month title="Mi avance"}

::embed{url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" title="La demo"}

---

Fin
