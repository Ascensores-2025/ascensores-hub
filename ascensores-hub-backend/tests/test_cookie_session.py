from hashlib import sha256
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from src.config.database import get_connection
from src.controllers import auth_controller, dependencies, sesion_controller
from src.core import error_codes as errors
from src.errors import AppError
from src.main import app
from src.services import sesion_service


ORIGIN = "https://portal.test"
COOKIE_NAME = "__Host-ascensores_session"
REQUIRED_HEADERS = {"Origin": ORIGIN, "X-Ascensores-Request": "1"}
PROFILE = {"nombre_completo": "Administración TI", "puede_administrar_portal": True, "id_cliente": None}
LOGIN = {"nombre_usuario": "administrador_ti", "contrasena": "test-password"}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("FRONTEND_ORIGIN", ORIGIN)
    monkeypatch.setitem(app.dependency_overrides, get_connection, lambda: None)
    with TestClient(app, base_url=ORIGIN) as test_client:
        yield test_client


def test_login_sets_only_the_cookie_as_the_credential(client, monkeypatch):
    monkeypatch.setattr(auth_controller.autenticacion_service, "login", lambda *args: SimpleNamespace(
        identifier="opaque-session-id", max_age=28800, profile=PROFILE,
    ))

    response = client.post("/api/v1/auth/login", json=LOGIN, headers=REQUIRED_HEADERS)

    assert response.status_code == 200
    assert response.json() == PROFILE
    assert response.cookies[COOKIE_NAME] == "opaque-session-id"
    cookie = response.headers["Set-Cookie"].lower()
    for attribute in ("httponly", "secure", "samesite=strict", "path=/", "max-age=28800"):
        assert attribute in cookie
    assert "domain=" not in cookie
    assert response.headers["Cache-Control"] == "no-store"
    assert "Access-Control-Allow-Origin" not in response.headers


@pytest.mark.parametrize("headers", [{}, {"Origin": ORIGIN}, {
    "Origin": "https://other.test", "X-Ascensores-Request": "1",
}, {"Origin": "null", "X-Ascensores-Request": "1"}])
@pytest.mark.parametrize("method,path", [("POST", "login"), ("POST", "interaction"), ("DELETE", "session")])
def test_unsafe_requests_require_exact_origin_and_portal_header(client, headers, method, path):
    response = client.request(method, f"/api/v1/auth/{path}", headers=headers)

    assert response.status_code == 403
    assert response.json()["error_code"] == "REQUEST_ORIGIN_DENIED"
    assert response.headers["Cache-Control"] == "no-store"


def test_session_requests_require_https(client):
    response = client.get("http://portal.test/api/v1/auth/session")

    assert response.status_code == 403
    assert response.json()["error_code"] == "HTTPS_REQUIRED"


def test_session_uses_only_cookie_and_returns_limited_fields(client, monkeypatch):
    def authenticate(db, identifier):
        if identifier == "current-cookie":
            return SimpleNamespace(codigo_rol="superadmin", nombre_completo=PROFILE["nombre_completo"])
        raise AppError(errors.SESSION_INVALID)

    monkeypatch.setattr(dependencies, "authenticate", authenticate)
    response = client.get("/api/v1/auth/session", headers={"Authorization": "Bearer current-cookie"})
    assert response.status_code == 401
    assert "WWW-Authenticate" not in response.headers
    client.cookies.set(COOKIE_NAME, "current-cookie")
    assert client.get("/api/v1/auth/session").json() == PROFILE


def test_logout_clears_cookie_only_after_revocation(client, monkeypatch):
    def authenticate(db, identifier):
        assert identifier == "current-cookie"
        return "user"

    monkeypatch.setattr(dependencies, "authenticate", authenticate)
    client.cookies.set(COOKIE_NAME, "current-cookie")

    def unavailable(*args):
        raise AppError(errors.DATABASE_UNAVAILABLE)

    monkeypatch.setattr(sesion_controller.sesion_service, "logout", unavailable)
    failed = client.delete("/api/v1/auth/session", headers=REQUIRED_HEADERS)
    assert failed.status_code == 503
    assert "Set-Cookie" not in failed.headers

    revoked = []
    monkeypatch.setattr(sesion_controller.sesion_service, "logout", lambda db, user: revoked.append(user))
    response = client.delete("/api/v1/auth/session", headers=REQUIRED_HEADERS)
    assert revoked == ["user"]
    assert response.status_code == 204
    assert response.content == b""
    attributes = response.headers["Set-Cookie"].lower()
    for attribute in ("max-age=0", "secure", "httponly", "samesite=strict", "path=/"):
        assert attribute in attributes


def test_logout_clears_an_expired_cookie(client, monkeypatch):
    def authenticate(*args):
        raise AppError(errors.SESSION_INVALID)

    monkeypatch.setattr(dependencies, "authenticate", authenticate)
    response = client.delete("/api/v1/auth/session", headers=REQUIRED_HEADERS)

    assert response.status_code == 204
    assert "max-age=0" in response.headers["Set-Cookie"].lower()


def test_interaction_has_no_response_data(client, monkeypatch):
    monkeypatch.setattr(dependencies, "authenticate", lambda *args: "user")
    interactions = []
    monkeypatch.setattr(sesion_service, "interaction", lambda db, user: interactions.append(user))

    response = client.post("/api/v1/auth/interaction", headers=REQUIRED_HEADERS)

    assert interactions == ["user"]
    assert response.status_code == 204
    assert response.content == b""


def test_cookie_round_trip_and_hash_only_persistence(portal, db):
    from sqlalchemy import select

    from src.models.identidad_acceso import Sesion

    client, password = portal
    login = client.post("/api/v1/auth/login", json={"nombre_usuario": "admin@test.local", "contrasena": password})
    assert login.status_code == 200, login.text
    identifier = login.cookies[COOKIE_NAME]
    assert identifier not in login.text
    assert db.scalar(select(Sesion.huella_token_sesion)) == sha256(identifier.encode()).hexdigest()
    assert client.get("/api/v1/auth/session").json() == login.json()

    logout = client.delete("/api/v1/auth/session")
    assert logout.status_code == 204
    assert COOKIE_NAME not in client.cookies
    assert client.get("/api/v1/auth/session").status_code == 401
    session = db.scalar(select(Sesion))
    assert session.fecha_revocacion is not None and session.motivo_revocacion == "cierre_sesion"
