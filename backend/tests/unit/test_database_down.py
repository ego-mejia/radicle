"""RAD-179: when Postgres stops, the API says so with a 503 instead of a bare 500."""

import asyncpg.exceptions
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError, OperationalError

from radicle.platform.errors import database_down, install_error_handlers


def _wrapped(orig: BaseException) -> OperationalError:
    """What SQLAlchemy raises when the driver fails: the driver error is the cause."""
    try:
        try:
            raise orig
        except BaseException as exc:
            raise OperationalError("SELECT 1", {}, Exception("driver")) from exc
    except OperationalError as error:
        return error


def _app() -> FastAPI:
    app = FastAPI()
    install_error_handlers(app)

    @app.get("/refused")
    async def refused() -> None:
        raise ConnectionRefusedError(61, "Connection refused")

    @app.get("/shutting-down")
    async def shutting_down() -> None:
        raise _wrapped(asyncpg.exceptions.CannotConnectNowError("shutting down"))

    @app.get("/duplicate")
    async def duplicate() -> None:
        raise IntegrityError("INSERT", {}, Exception("duplicate key"))

    return app


@pytest.mark.parametrize("path", ["/refused", "/shutting-down"])
def test_a_stopped_database_answers_503_with_a_problem(path: str) -> None:
    response = TestClient(_app()).get(path)
    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    assert response.headers["retry-after"] == "5"
    body = response.json()
    assert body["type"].endswith("/database_unavailable")
    assert "try again" in body["detail"]


def test_other_database_errors_stay_server_errors() -> None:
    client = TestClient(_app(), raise_server_exceptions=False)
    assert client.get("/duplicate").status_code == 500


def test_database_down_follows_the_cause_chain() -> None:
    assert database_down(ConnectionResetError())
    assert database_down(_wrapped(asyncpg.exceptions.CannotConnectNowError("x")))
    assert not database_down(IntegrityError("INSERT", {}, Exception("dup")))
    assert not database_down(ValueError("nope"))
