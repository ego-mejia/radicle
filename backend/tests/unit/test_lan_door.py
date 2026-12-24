"""RAD-182 (ADR 0071): the Mac app's door to its network, on a real server."""

import asyncio
import socket
from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest
import uvicorn

from radicle.desktop import lan
from radicle.desktop.lan import LanDoor, address, is_local, local_only
from radicle.platform.errors import Conflict


async def hello(scope: Any, receive: Any, send: Any) -> None:
    if scope["type"] == "http":
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": scope["client"][0].encode()})


@pytest.fixture
async def door() -> AsyncIterator[tuple[LanDoor, list[bool]]]:
    kept: list[bool] = []
    server = uvicorn.Server(
        uvicorn.Config(hello, host="127.0.0.1", port=0, lifespan="off", log_level="error")
    )
    running = asyncio.create_task(server._serve())
    while not server.started:  # noqa: ASYNC110 - uvicorn has no event for it
        await asyncio.sleep(0.01)
    port = server.servers[0].sockets[0].getsockname()[1]
    yield LanDoor(server, port, kept.append), kept
    server.should_exit = True
    await running


def test_who_counts_as_local() -> None:
    assert all(map(is_local, ("192.168.1.7", "10.0.0.3", "172.16.0.1", "100.64.0.9", "::1")))
    assert not any(map(is_local, ("8.8.8.8", "2606:4700::1111", "somewhere")))


async def test_it_opens_and_closes_without_touching_the_window(
    door: tuple[LanDoor, list[bool]],
) -> None:
    lan_door, kept = door
    here = address()
    if here is None:
        pytest.skip("this computer is on no network")
    assert lan_door.url == f"http://{here}:{lan_door.port}"
    window = f"http://127.0.0.1:{lan_door.port}"
    async with httpx.AsyncClient() as client, httpx.AsyncClient() as far:
        assert (await client.get(window)).text == "127.0.0.1"
        with pytest.raises(httpx.ConnectError):
            await far.get(lan_door.url)
        await lan_door.open()
        await lan_door.open()
        assert lan_door.is_open and (await far.get(lan_door.url)).text == here
        await lan_door.close()
        await asyncio.sleep(0.05)
        with pytest.raises(httpx.TransportError):
            await far.get(lan_door.url)
        assert (await client.get(window)).text == "127.0.0.1"
    assert not lan_door.is_open and kept == [True, False]


async def test_a_busy_port_says_so(door: tuple[LanDoor, list[bool]]) -> None:
    lan_door, kept = door
    with socket.socket() as other:
        other.bind(("0.0.0.0", 0))  # noqa: S104
        other.listen()
        lan_door.port = other.getsockname()[1]
        with pytest.raises(Conflict, match="Another program"):
            await lan_door.open()
    assert not lan_door.is_open and kept == []


def test_a_call_from_the_internet_is_hung_up_on() -> None:
    seen: list[str] = []

    class Base:
        def connection_made(self, transport: Any) -> None:
            seen.append("made")

        def connection_lost(self, exc: Exception | None) -> None:
            seen.append("lost")

    class Transport:
        def __init__(self, host: str) -> None:
            self.host = host

        def get_extra_info(self, _: str) -> tuple[str, int]:
            return self.host, 1

        def abort(self) -> None:
            seen.append("aborted")

    for host in ("8.8.8.8", "192.168.1.7"):
        protocol = local_only(Base)()
        protocol.connection_made(Transport(host))
        protocol.connection_lost(None)
    assert seen == ["aborted", "made", "lost"]


def test_no_network_no_address(monkeypatch: pytest.MonkeyPatch) -> None:
    class Offline(socket.socket):
        def connect(self, _: Any) -> None:
            raise OSError("no route")

    monkeypatch.setattr(lan.socket, "socket", Offline)
    assert address() is None
