from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from src.schemas.identidad_acceso.usuario import GuardarUsuario


@pytest.mark.parametrize("changes,existing,role,code", [
    ({}, None, None, "ROLE_NOT_FOUND"),
    ({}, None, SimpleNamespace(eliminado=True, codigo="cliente"), "ROLE_INACTIVE"),
    ({}, None, SimpleNamespace(eliminado=False, codigo="superadmin"), "SUPERADMIN_SERVER_ONLY"),
    ({}, None, SimpleNamespace(eliminado=False, codigo="cliente"), "PASSWORD_REQUIRED"),
    ({"contrasena": "Test-password-123"}, SimpleNamespace(emisor_identidad="external", contrasena_hash=None), SimpleNamespace(eliminado=False, codigo="cliente"), "EXTERNAL_IDENTITY_PASSWORD"),
    ({}, SimpleNamespace(emisor_identidad="local", contrasena_hash=None), SimpleNamespace(eliminado=False, codigo="cliente"), "ACTIVE_USER_PASSWORD_REQUIRED"),
])
def test_user_business_validation_is_independent_of_database(changes, existing, role, code):
    from src.services.usuario_service import validate_user
    payload = GuardarUsuario(**{**dict(id_usuario="u", id_rol=1, nombre_usuario="user", nombre_completo="User"), **changes})
    with pytest.raises(HTTPException) as error:
        validate_user(payload, existing, role)
    assert error.value.error_code == code


def test_existing_local_user_can_set_password_before_activation():
    from src.services.usuario_service import validate_user
    payload = GuardarUsuario(id_usuario="u", id_rol=1, nombre_usuario="user", nombre_completo="User", contrasena="Test-password-123")
    validate_user(payload,
                  SimpleNamespace(emisor_identidad="local", contrasena_hash=None),
                  SimpleNamespace(eliminado=False, codigo="cliente"))
