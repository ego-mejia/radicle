"""RAD-196: which words a person changed in a text."""

import pytest

from radicle.platform.services.wording import TEXT_MAX, Rewrite, rewrites


def pairs(before: str, after: str) -> list[tuple[str, str]]:
    return [(r.before, r.after) for r in rewrites(before, after)]


def test_the_words_that_changed_with_how_the_sentence_reads_now() -> None:
    before = "Radicle guarda tus tickets. La interfaz está desacoplada del dominio."
    after = "Radicle guarda tus tickets. La pantalla y los datos van por separado."
    assert rewrites(before, after) == [
        Rewrite(
            "interfaz está desacoplada del dominio.",
            "pantalla y los datos van por separado.",
            "La pantalla y los datos van por separado.",
        )
    ]


def test_two_changes_far_apart_are_two_and_close_ones_are_one() -> None:
    before = "Se implementó el menú de la barra que abre todos los proyectos del equipo entero."
    after = "Ya está el menú de la barra que abre todos los proyectos de tu equipo."
    assert pairs(before, after) == [
        ("Se implementó", "Ya está"),
        ("del equipo entero.", "de tu equipo."),
    ]


def test_a_sentence_changed_whole_keeps_what_took_its_place() -> None:
    assert pairs("Ticket", "Separar pantalla y datos") == [("Ticket", "Separar pantalla y datos")]


def test_what_they_took_out_has_no_after() -> None:
    assert pairs("Abre el menú. Cabe destacar que es rápido.", "Abre el menú.") == [
        ("Cabe destacar que es rápido.", "")
    ]


@pytest.mark.parametrize(
    ("before", "after"),
    [
        ("Abre el menú.", "Abre el menú."),
        ("Abre el menú.", "Abre el menú.\n\nLuego elige un proyecto."),
        ("Abre el menú.", "Abre el menú de la barra."),
        ("Sale el 3 de marzo.", "Sale el 12 de marzo."),
        ("Mira https://a.test/1 primero.", "Mira https://b.test/2 primero."),
        ("- [ ] Abrir el menú", "- [x] Abrir el menú"),
        ("## Menú", "### Menú"),
        ("Corre esto:\n```sh\nmake up\n```", "Corre esto:\n```sh\nmake all now\n```"),
        ("Así se ve:\n![antes](a.png)", "Así se ve:\n![después](b.png)"),
        ("", "Abre el menú."),
    ],
)
def test_what_is_not_a_correction_of_the_writing(before: str, after: str) -> None:
    assert rewrites(before, after) == []


def test_it_stays_short() -> None:
    long = " ".join(f"palabra{i}" for i in range(80))
    [one] = rewrites(long, "")
    assert len(one.before) <= TEXT_MAX + 1 and one.before.endswith("…")
    many = "\n".join(f"Frase vieja número {'x' * n}." for n in range(1, 20))
    assert len(rewrites(many, "", most=4)) == 4
