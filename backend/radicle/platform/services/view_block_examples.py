"""One example per block of the UI kit (RAD-177), in the reader's language. Each one passes
its block's schema (tests/unit/test_view_blocks.py checks it)."""

from typing import Any, Literal


def examples(lang: Literal["en", "es"]) -> dict[str, dict[str, Any]]:
    """One example per block, in the reader's language. Each passes its own schema."""

    def t(en: str, es: str) -> str:
        return es if lang == "es" else en

    week = [
        t(d, e)
        for d, e in zip(
            ("Mon", "Tue", "Wed", "Thu", "Fri"), ("lun", "mar", "mié", "jue", "vie"), strict=True
        )
    ]
    closed = t("Closed", "Cerrados")
    return {
        "tiles": {
            "type": "tiles",
            "items": [
                {
                    "label": closed,
                    "value": 30,
                    "delta": t("+7 vs last week", "+7 vs la semana anterior"),
                    "tone": "good",
                },
                {"label": t("Late", "Atrasados"), "value": 3, "tone": "bad"},
                {
                    "label": t("On time", "A tiempo"),
                    "value": "90 %",
                    "hint": t("goal 85 %", "meta 85 %"),
                },
            ],
        },
        "bars": {
            "type": "bars",
            "title": t("Closed per day", "Cerrados por día"),
            "x": week,
            "series": [
                {"name": "Mónica", "values": [2, 1, 3, 2, 1]},
                {"name": t("Agents", "Agentes"), "values": [3, 4, 5, 2, 6]},
            ],
            "stacked": True,
        },
        "line": {
            "type": "line",
            "title": t("Closed per week", "Cerrados por semana"),
            "x": ["W1", "W2", "W3", "W4", "W5", "W6"],
            "series": [{"name": closed, "values": [14, 16, 15, 19, 21, 24]}],
            "goal": 25,
        },
        "barlist": {
            "type": "barlist",
            "title": t("Who closed", "Quién cerró"),
            "items": [
                {"label": "Rayo", "value": 9},
                {"label": "Mónica", "value": 8},
                {"label": "Lupa", "value": 6},
            ],
        },
        "table": {
            "type": "table",
            "columns": [
                {"key": "who", "label": t("Who", "Quién")},
                {"key": "closed", "label": closed, "align": "right"},
                {"key": "hours", "label": t("Hours", "Horas"), "align": "right"},
            ],
            "rows": [
                {"who": "Mónica", "closed": 9, "hours": 12},
                {"who": "Rayo", "closed": 9, "hours": 14},
            ],
            "sort": "closed",
        },
        "list": {
            "type": "list",
            "title": t("Late", "Atrasados"),
            "tickets": [
                {
                    "key": "RAD-151",
                    "title": t("Export Docs to PDF", "Exportar Docs a PDF"),
                    "status": t("In Progress", "En curso"),
                    "assignee": "pluma",
                    "note": t("3 days late", "3 días tarde"),
                },
                {
                    "key": "RAD-158",
                    "title": t("Sort To approve by date", "Ordenar Por aprobar por fecha"),
                    "status": t("To Do", "Por hacer"),
                    "assignee": "monica",
                },
            ],
        },
        "timeline": {
            "type": "timeline",
            "items": [
                {"date": "2026-12-01", "title": t("Design", "Diseño"), "status": "done"},
                {"date": "2026-12-15", "title": "Beta", "status": "in_progress"},
                {"date": "2027-01-10", "title": t("Launch", "Lanzamiento"), "status": "planned"},
            ],
        },
        "stepper": {
            "type": "stepper",
            "steps": [
                {"label": t("Plan", "Plan"), "status": "done"},
                {
                    "label": t("Build", "Construir"),
                    "status": "current",
                    "detail": t("4 of 7 tickets", "4 de 7 tickets"),
                },
                {"label": t("Review", "Revisar"), "status": "next"},
            ],
        },
        "tree": {
            "type": "tree",
            "root": {
                "label": t("Mac app", "App de Mac"),
                "key": "RAD-120",
                "children": [
                    {
                        "label": t("Start fast", "Arranque rápido"),
                        "key": "RAD-121",
                        "status": t("Done", "Hecho"),
                    },
                    {
                        "label": t("Quit fast", "Cierre rápido"),
                        "key": "RAD-122",
                        "status": t("In Progress", "En curso"),
                    },
                ],
            },
        },
        "diff": {
            "type": "diff",
            "before": {"label": "v3", "text": t("Reply in two lines.", "Responde en dos líneas.")},
            "after": {
                "label": "v4",
                "text": t(
                    "Reply in two lines and name the ticket.",
                    "Responde en dos líneas y nombra el ticket.",
                ),
            },
        },
        "pipeline": {
            "type": "pipeline",
            "input": t("A bug report", "Un reporte de bug"),
            "steps": [
                {"label": t("Find similar bugs", "Buscar bugs parecidos")},
                {"label": t("Write the ticket", "Escribir el ticket")},
            ],
            "output": t("A ticket ready to work", "Un ticket listo para trabajar"),
        },
        "waves": {
            "type": "waves",
            "waves": [
                {
                    "label": t("Wave 1", "Ola 1"),
                    "detail": t("20 min (up to 45)", "20 min (hasta 45)"),
                    "tickets": [
                        {
                            "key": "WEB-1",
                            "title": t("Export the data", "Exportar los datos"),
                            "state": "done",
                            "size": 8,
                            "size_label": "8 h",
                        },
                        {
                            "key": "WEB-2",
                            "title": t("New theme", "Tema nuevo"),
                            "state": "done",
                            "size": 3,
                            "size_label": "3 h",
                        },
                    ],
                },
                {
                    "label": t("Wave 2", "Ola 2"),
                    "detail": t("35 min (up to 80)", "35 min (hasta 80)"),
                    "current": True,
                    "tickets": [
                        {
                            "key": "WEB-3",
                            "title": t("Import the data", "Importar los datos"),
                            "state": "in_progress",
                            "size": 12,
                            "size_label": "12 h",
                        }
                    ],
                },
            ],
        },
        "branches": {
            "type": "branches",
            "trunk": "main",
            "bases": [
                {
                    "branch": "feat/v1-wave-2",
                    "detail": t("V1 · Wave 2", "V1 · Ola 2"),
                    "done": 1,
                    "total": 3,
                    "rows": [
                        {
                            "key": "WEB-3",
                            "title": t("Import the data", "Importar los datos"),
                            "state": "working",
                            "stage": "dev",
                            "added": 840,
                            "removed": 25,
                            "parts": [
                                {
                                    "branch": "feat/import-api",
                                    "base": "feat/v1-wave-2",
                                    "title": t("Read the file", "Leer el archivo"),
                                    "state": "ready",
                                    "stage": "ready",
                                    "ahead": 2,
                                    "behind": 0,
                                },
                                {
                                    "branch": "feat/import-form",
                                    "base": "feat/import-api",
                                    "title": t("The form", "El formulario"),
                                    "state": "working",
                                    "stage": "dev",
                                    "active": True,
                                    "ahead": 1,
                                    "behind": 0,
                                },
                            ],
                        },
                        {
                            "key": "WEB-2",
                            "title": t("New theme", "Tema nuevo"),
                            "state": "merged",
                            "added": 310,
                            "removed": 42,
                            "parts": [
                                {
                                    "branch": "feat/theme",
                                    "base": "feat/v1-wave-2",
                                    "title": t("New theme", "Tema nuevo"),
                                    "state": "merged",
                                    "pull": 41,
                                }
                            ],
                        },
                    ],
                    "waiting": ["WEB-4"],
                }
            ],
        },
        "visuals": {
            "type": "visuals",
            "items": [
                {
                    "id": "example-services",
                    "title": t("Services in Docker", "Servicios en Docker"),
                    "description": t(
                        "API, worker and Postgres with their ports.",
                        "API, worker y Postgres con sus puertos.",
                    ),
                    "kind": "diagram",
                    "tags": ["docker"],
                    "similarity": 0.91,
                },
                {
                    "id": "example-deploy",
                    "title": t("Local deployment", "Despliegue local"),
                    "description": t(
                        "Steps to start the app with Compose.",
                        "Pasos para levantar la app con Compose.",
                    ),
                    "kind": "diagram",
                    "similarity": 0.84,
                },
                {
                    "id": "example-progress",
                    "title": t("December's progress", "Avance de diciembre"),
                    "description": t("Tickets closed per week.", "Tickets cerrados por semana."),
                    "kind": "chart",
                    "similarity": 0.52,
                },
            ],
        },
        "note": {
            "type": "note",
            "tone": "warn",
            "text": t("Three tickets wait for your review.", "Tres tickets esperan tu revisión."),
        },
        "confirm": {
            "type": "confirm",
            "ask": t("Save this view as Your progress?", "¿Guardo esta vista como Tu progreso?"),
            "action": "save_view",
            "arguments": {"name": t("Your progress", "Tu progreso")},
            "yes": t("Yes, save", "Sí, guardar"),
        },
        "tabs": {
            "type": "tabs",
            "tabs": [
                {
                    "label": t("Week", "Semana"),
                    "blocks": [
                        {
                            "type": "note",
                            "text": t("30 closed this week.", "30 cerrados esta semana."),
                        }
                    ],
                },
                {
                    "label": t("Month", "Mes"),
                    "blocks": [
                        {
                            "type": "note",
                            "text": t("98 closed this month.", "98 cerrados este mes."),
                        }
                    ],
                },
            ],
        },
    }
