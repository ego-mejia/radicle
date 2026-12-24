"""The public page's HTML at /pub/{token} (Folio 5.1). The page itself reads
/api/v1/folio/pub/{token}."""

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

from radicle.folio.services import public_links
from radicle.platform.api import public_html
from radicle.platform.api.deps import Db
from radicle.platform.errors import NotFound

router = APIRouter(include_in_schema=False)


@router.get("/pub/{token}", response_class=HTMLResponse)
@router.get("/pub/{token}/{rest:path}", response_class=HTMLResponse)
async def public_page(token: str, db: Db, rest: str = "") -> HTMLResponse:
    try:
        link, _, _ = await public_links.resolve(db, token)
    except NotFound:
        return public_html.page(found=False)
    return public_html.page(found=True, noindex=link.noindex)
