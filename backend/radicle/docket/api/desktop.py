"""Letting others on the local network into the Mac app (RAD-182, ADR 0071)."""

from fastapi import APIRouter, Request

from radicle.docket.api.schemas.users import LocalNetworkIn, LocalNetworkOut
from radicle.platform.api.deps import (
    CurrentPrincipal,
    Db,
    InstanceAdmin,
    OnThisMac,
    local_network,
)
from radicle.platform.errors import Forbidden, NotFound
from radicle.platform.local_network import LocalNetwork
from radicle.platform.services import audit

router = APIRouter(prefix="/desktop", tags=["system"])


def _door(request: Request) -> LocalNetwork:
    door = local_network(request)
    if door is None:
        raise NotFound(
            "Only the Mac app has this. A server is already reachable at its own address.",
            code="not_desktop",
        )
    return door


@router.get("/network", response_model=LocalNetworkOut)
async def get_network(request: Request, _: InstanceAdmin) -> LocalNetworkOut:
    """Whether others on this Mac's network can open Radicle, and where."""
    door = _door(request)
    return LocalNetworkOut(enabled=door.is_open, url=door.url)


@router.put("/network", response_model=LocalNetworkOut)
async def put_network(
    body: LocalNetworkIn,
    request: Request,
    principal: CurrentPrincipal,
    admin: InstanceAdmin,
    db: Db,
    on_mac: OnThisMac,
) -> LocalNetworkOut:
    """Opens or closes it. Only a person in the app, on the Mac itself: not a token, and not
    someone who came in over the network."""
    door = _door(request)
    if principal.via != "session" or not on_mac:
        raise Forbidden(
            "Turn this on or off in the Radicle app, on the Mac where it runs.",
            code="only_on_this_mac",
        )
    before = door.is_open
    await (door.open() if body.enabled else door.close())
    if before != door.is_open:
        audit.record(
            db,
            admin,
            "desktop.network",
            target_type="desktop",
            target_id="network",
            before={"enabled": before},
            after={"enabled": door.is_open},
        )
    return LocalNetworkOut(enabled=door.is_open, url=door.url)
