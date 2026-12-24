"""The Mac app's second door: others on the local network, only while the owner opens it
(RAD-182, ADR 0071). The window keeps its own address, 127.0.0.1, open or closed."""

import asyncio
import ipaddress
import socket
from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from radicle.platform.errors import Conflict

if TYPE_CHECKING:
    import uvicorn


def is_local(host: str) -> bool:
    """A private address, such as the ones a router gives, or a VPN between known machines."""
    try:
        return not ipaddress.ip_address(host).is_global
    except ValueError:
        return False


def address() -> str | None:
    """This Mac's address on its network. Nothing is sent: it asks which way it would go."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        try:
            sock.connect(("192.0.2.1", 9))  # reserved for documentation: nobody answers there
        except OSError:
            return None
        host = str(sock.getsockname()[0])
    return None if ipaddress.ip_address(host).is_loopback else host


def local_only(protocol: type[Any]) -> type[Any]:
    """Uvicorn's protocol, hanging up on whoever calls from the internet."""

    class LocalOnly(protocol):  # type: ignore[misc]
        refused = False

        def connection_made(self, transport: asyncio.Transport) -> None:
            peer = transport.get_extra_info("peername")
            if not peer or not is_local(peer[0]):
                self.refused = True
                transport.abort()
                return
            super().connection_made(transport)

        def connection_lost(self, exc: Exception | None) -> None:
            if not self.refused:
                super().connection_lost(exc)

    return LocalOnly


class LanDoor:
    def __init__(
        self, server: "uvicorn.Server", port: int, remember: Callable[[bool], None]
    ) -> None:
        self.server = server
        self.port = port
        self.remember = remember
        self._listener: asyncio.Server | None = None

    @property
    def is_open(self) -> bool:
        return self._listener is not None

    @property
    def url(self) -> str | None:
        host = address()
        return f"http://{host}:{self.port}" if host else None

    async def open(self) -> None:
        if self._listener is not None:
            return
        config, state = self.server.config, self.server.server_state
        protocol = local_only(config.http_protocol_class)
        try:
            self._listener = await asyncio.get_running_loop().create_server(
                lambda: protocol(
                    config=config, server_state=state, app_state=self.server.lifespan.state
                ),
                host="0.0.0.0",  # noqa: S104 - the point of this door; local_only guards it
                port=self.port,
                backlog=config.backlog,
            )
        except OSError as exc:
            raise Conflict(
                f"Another program is using port {self.port} on the network. Close it and try "
                "again.",
                code="port_in_use",
            ) from exc
        # So quitting the app closes this one too.
        self.server.servers.append(self._listener)
        self.remember(True)

    async def close(self) -> None:
        if self._listener is None:
            return
        self._listener.close()
        self.server.servers.remove(self._listener)
        self._listener = None
        self.remember(False)
        # Whoever is in goes out now, not when their browser lets go.
        for connection in list(self.server.server_state.connections):
            client = getattr(connection, "client", None)
            transport = getattr(connection, "transport", None)
            if transport and client and not ipaddress.ip_address(client[0]).is_loopback:
                transport.close()
