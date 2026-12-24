"""The visuals of a project in its UI components gallery (RAD-204): real cards, and a prompt
that asks for one of them."""

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.services import visual_search
from radicle.platform.config import get_settings
from radicle.platform.services import view_samples

SHOWN = 4
NOUN = {
    "diagram": ("diagram", "el diagrama"),
    "image": ("image", "la imagen"),
    "chart": ("chart", "la gráfica"),
    "interactive": ("visual", "el visual"),
}


async def fill(db: AsyncSession, asked: view_samples.Asked) -> view_samples.Filled:
    filters = visual_search.Filters(project=asked.project_key)
    found = await visual_search.find(db, asked.user, filters=filters, limit=SHOWN)
    base = get_settings().base_url.rstrip("/")
    items = [
        {
            "id": h.id,
            "title": h.chunk.metadata_["title"],
            "description": h.chunk.metadata_["description"] or None,
            "kind": h.visual["kind"],
            "tags": h.visual["tags"],
            "page": h.visual["page"],
            "url": base + h.chunk.metadata_["url"],
        }
        for h in found.items
    ]
    name = f"{asked.project_name} ({asked.project_key})"
    if items:
        title, (en, es) = items[0]["title"], NOUN[found.items[0].visual["kind"]]
        ask = {
            "en": f"Do you have the {en} “{title}” of {name}?",
            "es": f"¿Tienes {es} “{title}” de {name}?",
        }
    else:
        ask = {
            "en": f"Do you have the diagram of {name}'s services?",
            "es": f"¿Tienes el diagrama de los servicios de {name}?",
        }
    how = {
        "en": "Use search_visuals from Radicle.",
        "es": "Usa search_visuals de Radicle.",
    }
    lang = "es" if asked.lang == "es" else "en"
    return view_samples.Filled(
        tool="search_visuals",
        prompt=f"{ask[lang]} {how[lang]}",
        data={"type": "visuals", "items": items} if items else None,
    )


def register() -> None:
    view_samples.register("visuals", fill)
