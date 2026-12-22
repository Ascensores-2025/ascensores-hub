from fastapi import HTTPException
import pytest
from sqlalchemy.exc import SQLAlchemyError

from src.config.database import get_connection
from src.main import app
from tests.portal_http import ORIGIN, portal_client


def test_catalog_error_reaches_frontend_with_its_status_and_message(monkeypatch):
    from src.core.error_codes import ROLE_INACTIVE
    from src.errors import AppError

    def fail():
        raise AppError(ROLE_INACTIVE)

    monkeypatch.setitem(app.dependency_overrides, get_connection, fail)
    with portal_client(app) as client:
        response = client.get("/api/v1/auth/session")
    assert response.status_code == 422
    assert response.json()["error_code"] == "ROLE_INACTIVE"
    assert response.json()["error_message"] == "El rol esta inactivo"


def test_catalog_error_formats_not_found_message():
    from src.services.mutations import required

    with pytest.raises(HTTPException) as error:
        required(None, "Cliente")
    assert error.value.status_code == 404
    assert error.value.error_code == "RECORD_NOT_FOUND"
    assert error.value.detail == "Cliente no encontrado"


def test_invalid_credentials_do_not_echo_the_password(monkeypatch):
    monkeypatch.setenv("FRONTEND_ORIGIN", ORIGIN)
    monkeypatch.setitem(app.dependency_overrides, get_connection, lambda: None)
    secret = "secret-" * 25
    with portal_client(app) as client:
        response = client.post("/api/v1/auth/login", json={
            "nombre_usuario": "admin", "contrasena": secret,
        })
    assert response.status_code == 422
    assert secret not in response.text
    data = response.json()
    assert data["error_code"] == "VALIDATION_ERROR"
    assert data["status_code"] == 422
    assert data["error_message"]
    assert data["error"] == "Unprocessable Entity"
    assert data["details"][0]["field"] == "contrasena"
    assert data["details"][0]["message"]


@pytest.mark.parametrize("failure,status,code", [
    (HTTPException(401, "Sesion invalida", headers={"WWW-Authenticate": "Bearer"}), 401, "UNAUTHORIZED"),
    (HTTPException(403, "Acceso denegado"), 403, "FORBIDDEN"),
    (HTTPException(409, "Registro duplicado"), 409, "CONFLICT"),
    (SQLAlchemyError("private database credentials"), 503, "DATABASE_UNAVAILABLE"),
    (RuntimeError("private internal information"), 500, "INTERNAL_ERROR"),
])
def test_errors_share_frontend_contract(monkeypatch, failure, status, code):
    def fail():
        raise failure
    monkeypatch.setitem(app.dependency_overrides, get_connection, fail)
    with portal_client(app, raise_server_exceptions=False) as client:
        response = client.get("/api/v1/auth/session")
    assert response.status_code == status
    data = response.json()
    assert data["status_code"] == status
    assert data["error_code"] == code
    assert data["error_message"] and data["error"]
    assert "private" not in response.text
    assert response.headers["Cache-Control"] == "no-store"
    assert response.headers["X-Correlation-ID"]
    assert "Access-Control-Allow-Origin" not in response.headers
    if status == 401:
        assert response.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize("method,path,status,code", [
    ("GET", "/api/v1/missing", 404, "NOT_FOUND"),
    ("POST", "/health", 405, "METHOD_NOT_ALLOWED"),
])
def test_routing_errors_use_same_contract(method, path, status, code):
    with portal_client(app) as client:
        response = client.request(method, path)
    assert response.json()["error_code"] == code
    assert response.json()["status_code"] == status


def test_openapi_describes_error_contract():
    paths = app.openapi()["paths"]
    for path, operations in paths.items():
        for operation in operations.values():
            for status in ("422", "500", "503"):
                response = operation["responses"][status]
                assert response["content"]["application/json"]["schema"]["$ref"].endswith("/ErrorResponse")
