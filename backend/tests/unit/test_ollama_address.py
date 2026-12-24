"""Only this computer's Ollama (RAD-216): the docs never go to another machine."""

import pytest

from radicle.platform.errors import ValidationFailed
from radicle.platform.services.ollama import local_url


@pytest.mark.parametrize(
    ("raw", "url"),
    [
        ("http://127.0.0.1:11434", "http://127.0.0.1:11434"),
        (" http://localhost:11434/ ", "http://localhost:11434"),
        ("http://localhost", "http://localhost:11434"),
        ("http://127.0.0.2:9000", "http://127.0.0.2:9000"),
        ("http://[::1]:11434", "http://[::1]:11434"),
        ("http://host.docker.internal:11434", "http://host.docker.internal:11434"),
    ],
)
def test_this_computer_is_accepted(raw: str, url: str) -> None:
    assert local_url(raw) == url


@pytest.mark.parametrize(
    "raw",
    [
        "http://192.168.1.20:11434",
        "http://10.0.0.5:11434",
        "http://0.0.0.0:11434",
        "http://ollama.com",
        "http://localhost.example.com:11434",
        "http://127.0.0.1.example.com",
        "http://169.254.169.254",
    ],
)
def test_other_machines_are_refused(raw: str) -> None:
    with pytest.raises(ValidationFailed, match="is not this computer"):
        local_url(raw)


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "localhost:11434",
        "https://localhost:11434",
        "file:///etc/passwd",
        "http://localhost:11434/api/chat",
        "http://me:secret@localhost:11434",
        "http://localhost:99999",
        "http://example.com@localhost",
    ],
)
def test_only_an_address_is_accepted(raw: str) -> None:
    with pytest.raises(ValidationFailed, match="Write only the address"):
        local_url(raw)
