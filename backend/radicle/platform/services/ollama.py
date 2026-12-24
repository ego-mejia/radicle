"""Search models run by the Ollama of this computer (RAD-216, ADR 0063).

Off until an instance admin turns it on. Radicle only lists the models Ollama has and asks
it for embeddings: it never downloads one, never starts Ollama and never asks it to write
(ADR 0052). The address has to be this computer's, and a model Ollama runs in the cloud is
refused, so the docs stay here."""

import ipaddress
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.errors import ValidationFailed
from radicle.platform.services.embedder import EmbedderUnavailable, ModelSpec
from radicle.platform.services.sso import get_setting, set_setting

KEY = "ollama"
DEFAULT_URL = "http://127.0.0.1:11434"
# This computer, and its names from inside a container.
LOCAL_NAMES = ("localhost", "host.docker.internal", "host.containers.internal")
BATCH = 16
LIST_TIMEOUT = httpx.Timeout(3.0, connect=1.0)
# A question waits for the model to load; past this, search answers by words.
QUERY_TIMEOUT = httpx.Timeout(20.0, connect=1.0)
PASSAGES_TIMEOUT = httpx.Timeout(300.0, connect=2.0)

# Tests swap this for an httpx.MockTransport.
transport: httpx.AsyncBaseTransport | None = None


def local_url(raw: str) -> str:
    """The address, cleaned up, or an error unless it is this computer's."""
    text = raw.strip().rstrip("/")
    try:
        parts = urlsplit(text)
        host, port = parts.hostname or "", parts.port
    except ValueError:
        host, port, parts = "", None, urlsplit("")
    plain = not (parts.path or parts.query or parts.fragment or parts.username or parts.password)
    if parts.scheme != "http" or not host or not plain:
        raise _refused(f"Write only the address of Ollama, like {DEFAULT_URL}.")
    if host not in LOCAL_NAMES:
        try:
            local = ipaddress.ip_address(host).is_loopback
        except ValueError:
            local = False
        if not local:
            raise _refused(
                f"{host} is not this computer. Search models only run here, so your docs never "
                f"leave it: use {DEFAULT_URL}, or http://host.docker.internal:11434 when "
                "Radicle runs in Docker."
            )
    shown = f"[{host}]" if ":" in host else host
    return f"http://{shown}:{port or 11434}"


def _refused(message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": "url", "message": "not a local address"}])


@dataclass(frozen=True)
class Config:
    enabled: bool
    url: str


async def load(db: AsyncSession) -> Config:
    raw = await get_setting(db, KEY, {}) or {}
    return Config(bool(raw.get("enabled")), raw.get("url") or DEFAULT_URL)


async def save(db: AsyncSession, enabled: bool, url: str | None) -> Config:
    current = await load(db)
    config = Config(enabled, local_url(url) if url else current.url)
    await set_setting(db, KEY, {"enabled": config.enabled, "url": config.url})
    return config


def _client(url: str, timeout: httpx.Timeout) -> httpx.AsyncClient:
    # Without the environment's proxies: a request to this computer never goes through one.
    return httpx.AsyncClient(base_url=url, timeout=timeout, transport=transport, trust_env=False)


def _silent(url: str) -> EmbedderUnavailable:
    return EmbedderUnavailable(
        f"Ollama isn't answering at {url}. Open the Ollama app, or run `ollama serve`, and try "
        "again. Meanwhile search works by words."
    )


def _missing(name: str) -> EmbedderUnavailable:
    return EmbedderUnavailable(
        f"Ollama doesn't have {name}. Run `ollama pull {name}` in a terminal and try again. "
        "Meanwhile search works by words."
    )


def _tag(name: str) -> str:
    return name if ":" in name else f"{name}:latest"


@dataclass(frozen=True)
class Library:
    """What Ollama said it has, or why it didn't answer."""

    names: frozenset[str] = frozenset()
    error: str | None = None

    def has(self, spec: ModelSpec) -> bool:
        return spec.ollama is not None and _tag(spec.ollama) in self.names


async def library(url: str) -> Library:
    """The models on this computer. One that Ollama sends to its cloud doesn't count."""
    try:
        async with _client(url, LIST_TIMEOUT) as client:
            response = await client.get("/api/tags")
            response.raise_for_status()
            models = response.json()["models"]
            names = {_tag(str(m["name"])) for m in models if not m.get("remote_host")}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return Library(error=_silent(url).detail)
    return Library(names=frozenset(names))


async def require(spec: ModelSpec, url: str) -> None:
    """Raise what to do unless Ollama answers and has the model."""
    found = await library(url)
    if found.error:
        raise _silent(url)
    if not found.has(spec):
        raise _missing(spec.ollama or spec.id)


class OllamaEmbedder:
    """A catalog model that Ollama runs."""

    def __init__(self, spec: ModelSpec, url: str) -> None:
        self.key, self.dims = spec.id, spec.dims
        self._spec, self._url = spec, url

    async def _embed(self, texts: Sequence[str], limits: httpx.Timeout) -> list[list[float]]:
        name = self._spec.ollama or self._spec.id
        out: list[list[float]] = []
        try:
            async with _client(self._url, limits) as client:
                for start in range(0, len(texts), BATCH):
                    batch = list(texts[start : start + BATCH])
                    body: dict[str, Any] = {"model": name, "input": batch, "dimensions": self.dims}
                    response = await client.post("/api/embed", json=body)
                    if response.status_code == 404:
                        raise _missing(name)
                    response.raise_for_status()
                    vectors = response.json()["embeddings"]
                    if [len(v) for v in vectors] != [self.dims] * len(batch):
                        raise EmbedderUnavailable(
                            f"Ollama answered {name} with vectors of another size. Update "
                            f"Ollama and run `ollama pull {name}` again."
                        )
                    out += vectors
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise _silent(self._url) from exc
        return out

    async def embed_queries(self, texts: Sequence[str]) -> list[list[float]]:
        return await self._embed([self._spec.query_prefix + t for t in texts], QUERY_TIMEOUT)

    async def embed_passages(self, texts: Sequence[str]) -> list[list[float]]:
        return await self._embed([self._spec.passage_prefix + t for t in texts], PASSAGES_TIMEOUT)
