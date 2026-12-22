import pytest
from pydantic import ValidationError

from src.schemas.identidad_acceso.usuario import GuardarUsuario


def test_user_rejects_invited_state():
    with pytest.raises(ValidationError):
        GuardarUsuario(id_usuario="u", id_rol="r", nombre_usuario="user",
                       nombre_completo="User", estado="invitado")


def test_user_model_defaults_to_inactive_without_credentials():
    from src.models.identidad_acceso import Usuario
    assert Usuario.__table__.c.estado.default.arg == "inactivo"
    assert Usuario.__table__.c.estado.server_default.arg.text == "'inactivo'"


def test_routes_keep_paths_with_context_owners():
    from importlib import import_module
    from src.main import app
    expected = {
        ("POST", "/api/v1/auth/login"): "auth_controller",
        ("GET", "/api/v1/auth/session"): "sesion_controller",
        ("GET", "/api/v1/auth/access"): "acceso_controller",
        ("PUT", "/api/v1/users/{user_id}"): "usuario_controller",
        ("PUT", "/api/v1/clients/{client_id}"): "cliente_controller",
        ("GET", "/api/v1/audit-logs"): "auditoria_controller",
    }
    paths = app.openapi()["paths"]
    for route, owner in expected.items():
        method, path = route
        assert method.lower() in paths[path]
        controller = import_module("src.controllers." + owner)
        assert any(method in endpoint.methods and endpoint.path == path.removeprefix("/api/v1")
                   for endpoint in controller.router.routes)
