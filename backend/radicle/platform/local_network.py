"""Letting others on the local network in: only the Mac app can, and it starts closed
(RAD-182, ADR 0071). The launcher puts one of these in `app.state.local_network`."""

from typing import Protocol


class LocalNetwork(Protocol):
    @property
    def is_open(self) -> bool: ...

    @property
    def url(self) -> str | None:
        """Where others reach this Mac; None when it is on no network."""

    async def open(self) -> None: ...

    async def close(self) -> None: ...
