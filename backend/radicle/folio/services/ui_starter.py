"""Radicle's own UI elements, to start a catalog with something real (RAD-193). The previews
use the page's tokens, so they follow day and night; the code is what Radicle's web app
uses (`frontend/src/components/ui`), and its values come from `frontend/src/styles/theme.ts`."""

from collections.abc import Callable
from dataclasses import dataclass, field

from radicle.folio.services.ui_element_doc import Token

Say = Callable[[str, str], str]  # (Spanish, English) -> the one for this catalog

ACCENT = Token("accentFill", "#C6F432", "#C6F432")
ON_ACCENT = Token("onAccent", "#000000", "#000000")
BORDER = Token("border", "#E5E9F0", "#272C34")
SURFACE = Token("surface", "#FFFFFF", "#14171C")
TEXT = Token("text", "#16171A", "#E8E8EA")
MUTED = Token("textMuted", "#62666D", "#A0A3A9")
RADIUS = Token("radius.md", "8px", "8px")

ROW = "display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:16px"
SMALL = "font:600 13px var(--rdc-font)"


@dataclass(frozen=True)
class Starter:
    title: str
    category: str
    description: str
    preview: str
    code: str = ""
    variants: list[str] = field(default_factory=list)
    use: list[str] = field(default_factory=list)
    avoid: list[str] = field(default_factory=list)
    tokens: list[Token] = field(default_factory=list)


def _button(t: Say) -> Starter:
    save, cancel = t("Guardar", "Save"), t("Cancelar", "Cancel")
    later, delete = t("Más tarde", "Later"), t("Borrar", "Delete")
    return Starter(
        t("Botón", "Button"),
        "actions",
        t(
            "Dispara una acción en la misma pantalla. Tiene cuatro variantes según su peso.",
            "Runs an action on the same screen. It has four variants, by how much it weighs.",
        ),
        f"""<style>
button{{height:34px;padding:0 14px;border:1px solid var(--rdc-border);cursor:pointer;
  border-radius:var(--rdc-radius);{SMALL};background:var(--rdc-surface);color:var(--rdc-text)}}
.main{{background:var(--rdc-accent-fill);border-color:var(--rdc-accent-fill);
  color:var(--rdc-on-accent)}}
.ghost{{background:transparent;border-color:transparent;color:var(--rdc-muted)}}
.danger{{background:transparent;border-color:var(--rdc-danger);color:var(--rdc-danger)}}
[data-state="hover"] button{{filter:brightness(.92)}}
[data-state="focus"] button{{outline:2px solid var(--rdc-text);outline-offset:2px}}
[data-state="disabled"] button{{opacity:.5;cursor:not-allowed}}
</style>
<div style="{ROW}">
  <button class="main">{save}</button><button>{cancel}</button>
  <button class="ghost">{later}</button><button class="danger">{delete}</button>
</div>""",
        f"""<Button variant="primary">{save}</Button>
<Button>{cancel}</Button>
<Button variant="ghost">{later}</Button>
<Button variant="danger">{delete}</Button>""",
        [
            t("Principal: la acción que la pantalla espera.", "Primary: what the screen is for."),
            t("Secundario: acciones que acompañan.", "Secondary: actions next to it."),
            t("Fantasma: acciones de poco peso.", "Ghost: actions of little weight."),
            t("Peligro: borra o no se puede deshacer.", "Danger: deletes, or can't be undone."),
        ],
        [
            t("Una sola acción principal por pantalla.", "One primary action per screen."),
            t("Con un verbo: Guardar, Crear ticket.", "With a verb: Save, Create ticket."),
        ],
        [
            t("Para ir a otra página: usa un link.", "To go to another page: use a link."),
            t("Dos principales juntos.", "Two primary buttons together."),
        ],
        [ACCENT, ON_ACCENT, BORDER, Token("danger", "#DC2626", "#F87171"), RADIUS],
    )


def _card(t: Say) -> Starter:
    title, help_ = t("Avisos", "Notices"), t("Qué te llega y por dónde.", "What reaches you.")
    return Starter(
        t("Tarjeta", "Card"),
        "containers",
        t(
            "Junta lo que va del mismo tema, con su título y una línea que lo explica.",
            "Holds what belongs to one subject, with its title and a line that explains it.",
        ),
        f"""<div style="padding:16px"><section style="border:1px solid var(--rdc-border);
  border-radius:12px;background:var(--rdc-surface);padding:16px;max-width:320px;margin:auto">
  <h3 style="margin:0;font:700 15px var(--rdc-font)">{title}</h3>
  <p style="margin:4px 0 0;font:13px var(--rdc-font);color:var(--rdc-muted)">{help_}</p>
</section></div>""",
        f"""<SettingsCard title="{title}" help="{help_}">
  ...
</SettingsCard>""",
        [],
        [t("Un tema por tarjeta.", "One subject per card.")],
        [t("Una tarjeta dentro de otra.", "A card inside another card.")],
        [SURFACE, BORDER, MUTED, Token("radius.lg", "12px", "12px")],
    )


def _field(t: Say) -> Starter:
    label, hint = t("Nombre", "Name"), t("Así te ve tu equipo.", "How your team sees you.")
    return Starter(
        t("Campo de texto", "Text field"),
        "forms",
        t(
            "Una etiqueta, su control y abajo una ayuda o el error, siempre en ese orden.",
            "A label, its control and below it a hint or the error, always in that order.",
        ),
        f"""<style>
input{{box-sizing:border-box;width:100%;height:34px;padding:7px 10px;font:13px var(--rdc-font);
  border:1px solid var(--rdc-border);border-radius:var(--rdc-radius);color:var(--rdc-text);
  background:var(--rdc-surface)}}
p{{margin:4px 0 0;font:12px var(--rdc-font);color:var(--rdc-muted)}}
[data-state="focus"] input{{border-color:var(--rdc-accent);box-shadow:0 0 0 2px var(--rdc-accent)}}
[data-state="error"] input{{border-color:var(--rdc-danger)}}
[data-state="error"] p{{color:var(--rdc-danger)}}
[data-state="disabled"] input{{opacity:.6}}
</style>
<div style="padding:16px;max-width:260px;margin:auto">
  <label style="display:block;margin-bottom:4px;{SMALL}">{label}</label>
  <input value="Mónica" aria-label="{label}"><p>{hint}</p>
</div>""",
        f"""<Field label="{label}" hint="{hint}" error={{error}}>
  <Input value={{name}} onChange={{(e) => setName(e.target.value)}} />
</Field>""",
        [],
        [t("El error dice cómo arreglarlo.", "The error says how to fix it.")],
        [
            t(
                "El texto gris como única etiqueta: desaparece al escribir.",
                "The grey text as the only label: it goes away as you type.",
            )
        ],
        [SURFACE, BORDER, Token("danger", "#DC2626", "#F87171"), RADIUS],
    )


def _table(t: Say) -> Starter:
    heads = (t("Ticket", "Ticket"), t("Estado", "Status"), t("Horas", "Hours"))
    rows = (("PA-1", t("Por hacer", "To Do"), "4"), ("PA-2", t("En curso", "In Progress"), "12"))
    head = "".join(f"<th>{h}</th>" for h in heads)
    body = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return Starter(
        t("Tabla", "Table"),
        "data",
        t(
            "Compara varias cosas con los mismos datos. Los números van a la derecha.",
            "Compares several things by the same data. Numbers go on the right.",
        ),
        f"""<style>
table{{width:100%;border-collapse:collapse;font:13px var(--rdc-font)}}
th,td{{padding:6px 8px;text-align:left;border-bottom:1px solid var(--rdc-border)}}
th{{color:var(--rdc-muted);font-weight:600;font-size:12px}}
:is(th,td):last-child{{text-align:right;font-variant-numeric:tabular-nums}}
</style>
<div style="padding:12px"><table>
  <thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>""",
        """<DataTable
  columns={[{ key: 'key', label: 'Ticket' }, { key: 'hours', label: 'Hours', align: 'right' }]}
  rows={tickets}
/>""",
        [],
        [t("Más de tres filas con los mismos datos.", "More than three rows of the same data.")],
        [
            t(
                "En el teléfono, si no cabe: usa una lista.",
                "On a phone, if it doesn't fit: use a list.",
            )
        ],
        [BORDER, TEXT, MUTED],
    )


def _badge(t: Say) -> Starter:
    done, late = t("Listo", "Done"), t("Atrasado", "Late")
    return Starter(
        t("Etiqueta", "Badge"),
        "data",
        t(
            "Una palabra que clasifica algo o dice su estado, junto a lo que describe.",
            "One word that sorts something or says its state, next to what it describes.",
        ),
        f"""<style>span{{display:inline-block;padding:2px 8px;border-radius:99px;
  font:600 11px var(--rdc-font);background:var(--rdc-bg);color:var(--rdc-muted);
  border:1px solid var(--rdc-border)}}
.ok{{background:var(--rdc-accent-fill);color:var(--rdc-on-accent);border-color:transparent}}
.warn{{color:var(--rdc-warning)}}</style>
<div style="{ROW}"><span>backend</span><span class="ok">{done}</span>
<span class="warn">{late}</span></div>""",
        f"""<Badge>backend</Badge>
<Badge tone="accent">{done}</Badge>
<Badge tone="warning">{late}</Badge>""",
        [],
        [t("El color y la palabra dicen lo mismo.", "The color and the word say the same.")],
        [t("Como botón: no se le puede dar clic.", "As a button: nobody can click it.")],
        [
            Token("accentSoft", "#EEF9CF", "#252E10"),
            Token("surface2", "#EEF1F6", "#1C2027"),
            Token("warning", "#B45309", "#F5A524"),
        ],
    )


def _note(t: Say) -> Starter:
    text = t("Tres tickets van atrasados.", "Three tickets are late.")
    return Starter(
        t("Aviso", "Note"),
        "messages",
        t(
            "Una frase que alguien necesita leer antes de seguir, dentro de la pantalla.",
            "A sentence someone needs to read before going on, inside the screen.",
        ),
        f"""<div style="padding:16px"><p style="margin:0;padding:8px 12px;border-radius:6px;
  border-left:3px solid var(--rdc-warning);background:var(--rdc-bg);
  font:13px/1.5 var(--rdc-font)">{text}</p></div>""",
        f"""<Note tone="warn" text="{text}" />""",
        [
            t("Información: azul.", "Information: blue."),
            t("Bien: lima.", "Good news: lime."),
            t("Cuidado: ámbar.", "Warning: amber."),
        ],
        [t("Dice qué pasa y qué hacer.", "It says what happened and what to do.")],
        [t("Para confirmar que algo se guardó: usa un toast.", "To confirm a save: use a toast.")],
        [
            Token("info", "#1D4ED8", "#60A5FA"),
            Token("accent", "#C6F432", "#C6F432"),
            Token("warning", "#B45309", "#F5A524"),
        ],
    )


def _colors(t: Say) -> Starter:
    shown = ("accent-fill", "text", "surface", "border", "info", "warning", "danger")
    dots = "".join(
        f'<i style="width:34px;height:34px;border-radius:8px;background:var(--rdc-{name});'
        'border:1px solid var(--rdc-border)"></i>'
        for name in shown
    )
    return Starter(
        t("Colores", "Colors"),
        "tokens",
        t(
            "Los colores de la app, con su valor de día y de noche. Se usan por su nombre.",
            "The app's colors, with their value for day and for night. Use them by name.",
        ),
        f'<div style="{ROW}">{dots}</div>',
        "color: ${({ theme }) => theme.color.text};",
        [],
        [t("El lima, solo como relleno o marca.", "Lime, only as a fill or a mark.")],
        [
            t("Texto lima sobre blanco: no se lee.", "Lime text on white: nobody can read it."),
            t("Un color escrito a mano en un componente.", "A color typed inside a component."),
        ],
        [
            ACCENT,
            TEXT,
            MUTED,
            SURFACE,
            Token("bg", "#F6F8FB", "#111419"),
            BORDER,
            Token("info", "#1D4ED8", "#60A5FA"),
            Token("warning", "#B45309", "#F5A524"),
            Token("danger", "#DC2626", "#F87171"),
        ],
    )


def _type(t: Say) -> Starter:
    return Starter(
        t("Tipografía", "Typography"),
        "tokens",
        t(
            "Tres familias: una para títulos, una para leer y una para claves y código.",
            "Three families: one for titles, one for reading and one for keys and code.",
        ),
        f"""<div style="padding:16px;text-align:center">
  <div style="font:800 24px 'Bricolage Grotesque',var(--rdc-font)">{t("Título", "Title")}</div>
  <div style="font:13px var(--rdc-font);margin:4px 0">{t("Texto en Figtree", "Text in Figtree")}
  </div><code style="font:12px var(--rdc-mono);color:var(--rdc-muted)">PA-4</code></div>""",
        "font-family: ${({ theme }) => theme.fonts.title};",
        [],
        [t("Mono para claves, ramas y código.", "Mono for keys, branches and code.")],
        [t("Más de tres tamaños en una tarjeta.", "More than three sizes in one card.")],
        [
            Token("fonts.title", "Bricolage Grotesque 800"),
            Token("fonts.ui", "Figtree"),
            Token("fonts.mono", "JetBrains Mono"),
            Token("fontSize.md", "13px"),
            Token("fontSize.xxl", "24px"),
        ],
    )


def elements(language: str) -> list[Starter]:
    def say(es: str, en: str) -> str:
        return es if language == "es" else en

    makers = (_button, _card, _field, _table, _badge, _note, _colors, _type)
    return [make(say) for make in makers]
