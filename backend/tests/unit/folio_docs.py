"""A Folio document with every phase 1 block, shared by schema and converter tests."""

from typing import Any


def t(text: str, *marks: str, **attrs: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "text", "text": text}
    if marks:
        node["marks"] = [{"type": m, **({"attrs": attrs} if m == "link" else {})} for m in marks]
    return node


def p(*children: dict[str, Any]) -> dict[str, Any]:
    return {"type": "paragraph", "content": list(children)}


def block(node_type: str, /, *children: dict[str, Any], **attrs: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"type": node_type}
    if attrs:
        node["attrs"] = attrs
    if children:
        node["content"] = list(children)
    return node


EVERY_BLOCK: dict[str, Any] = {
    "type": "doc",
    "content": [
        block("heading", t("Conecta un agente"), level=1),
        p(
            t("Texto "),
            t("negrita", "bold"),
            t(" y "),
            t("código", "code"),
            t(" con "),
            t("link", "link", href="https://radicle.dev"),
            {"type": "hardBreak"},
            {"type": "mention", "attrs": {"handle": "fernando"}},
            t(" "),
            {"type": "status", "attrs": {"text": "Listo", "color": "green"}},
            t(" "),
            {"type": "ticket", "attrs": {"key": "PA-4"}},
        ),
        block("heading", t("Antes de empezar"), level=2),
        block("bulletList", block("listItem", p(t("uno"))), block("listItem", p(t("dos")))),
        block("orderedList", block("listItem", p(t("primero"))), start=1),
        block(
            "taskList",
            block("taskItem", p(t("hecho")), checked=True),
            block("taskItem", p(t("pendiente")), checked=False),
        ),
        block("blockquote", p(t("Una cita"))),
        block("codeBlock", t("print('hola')"), language="python"),
        block(
            "table",
            block(
                "tableRow", block("tableHeader", p(t("Campo"))), block("tableHeader", p(t("Regla")))
            ),
            block(
                "tableRow",
                block("tableCell", p(t("Título"))),
                block("tableCell", p(t("1 a 200")), background="#ECF8C8"),
            ),
        ),
        block("panel", p(t("Ojo con el token.")), kind="warning"),
        block("expand", p(t("Detalles")), title="Más"),
        block(
            "columns",
            block("column", p(t("izquierda"))),
            block("column", p(t("derecha"))),
            layout="two",
        ),
        block("tableOfContents"),
        block("childPages"),
        block(
            "image",
            src="/api/v1/folio/assets/1",
            alt="Diagrama",
            caption="El flujo",
            size="large",
            align="center",
            kind="diagram",
            tags=["flujo"],
        ),
        block("file", assetId="a1", name="spec.pdf", mimeType="application/pdf", size=1024),
        block("video", src="https://example.com/v.mp4", caption="Demo"),
        block(
            "visual",
            format="svg",
            code=(
                '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="var(--accent)"/></svg>'
            ),
            title="Raíz",
            description="Un círculo lima: la semilla de Radicle.",
            kind="image",
            tags=["marca", "logo"],
            project="PA",
        ),
        block(
            "diagram",
            language="mermaid",
            source="graph TD\n  A-->B",
            caption="Flujo",
            description="De la A a la B.",
            tags=["flujo"],
        ),
        block(
            "chart",
            kind="bar",
            title="Tickets por área",
            data=[["Área", "Abiertos", "Cerrados"], ["Legal", 3, 5], ["Backend", 7, 2.5]],
            description="Lo que falta por área.",
            project="PA",
        ),
        block(
            "timeline",
            items=[
                {"date": "2026-11-01", "title": "Beta", "text": "Equipo interno", "status": "done"},
                {"title": "Lanzamiento"},
            ],
        ),
        block("formula", latex="E = mc^2"),
        p(t("En línea "), {"type": "inlineFormula", "attrs": {"latex": "a^2 + b^2"}}),
        block("chart", kind="line", source="table"),
        block(
            "comparison",
            block("comparisonSide", p(t("rápido")), title="Antes"),
            block("comparisonSide", p(t("más rápido"))),
        ),
        block("pageList", label="onboarding", limit=5, space="docs", order="title"),
        block("databaseView", database="6f1c3a52-9d2e-4b8a-a1f0-3c5e7d9b2a14", view="board"),
        block("whiteboard", whiteboard="0b7e2c41-5a3d-4f6e-9c8b-1d2e3f4a5b6c"),
        block("calendar", calendar="5d2f8a17-3c4b-4e6a-9f1d-2b7c8e9a0f13", view="week"),
        block(
            "pluginBlock",
            plugin="radicle.countdown",
            block="countdown",
            data={"title": "Lanzamiento V1", "date": "2026-12-15"},
        ),
        block("ticketTable", rql="project = PA AND status != Done", title="Pendientes", limit=10),
        block("ticketProgress", title="Avance de la fase"),
        block("milestoneWaves", project="PA", milestone="V1", view="load"),
        block(
            "customView",
            customView="7c9e6679-7425-40de-944b-e07fc1f90ae7",
            range="month",
            title="Mi avance",
        ),
        block("embed", url="https://www.youtube.com/watch?v=dQw4w9WgXcQ", title="La demo"),
        block("horizontalRule"),
        p(t("Fin")),
    ],
}
