from datetime import UTC, datetime
from types import SimpleNamespace

from src.schemas.auditoria.audit_log import AuditLog
from src.services import sesion_service
from src.schemas.identidad_acceso.sesion import Sesion


def test_session_payload_returns_only_the_public_profile(monkeypatch):
    user = SimpleNamespace(id_usuario="u", id_sesion="s", nombre_usuario="user",
                           nombre_completo="User", codigo_rol="cliente")
    monkeypatch.setattr(sesion_service.acceso_repository, "active_assignments", lambda *args: [
        SimpleNamespace(id_usuario_cliente="uc", id_cliente=1),
        SimpleNamespace(id_usuario_cliente="other", id_cliente=8),
    ])
    response = sesion_service.session_payload(None, user)
    assert isinstance(response, Sesion)
    assert response.model_dump(mode="json") == {
        "nombre_completo": "User", "puede_administrar_portal": False, "id_cliente": 1,
    }


def test_audit_response_matches_persisted_fields_and_keeps_session_id_internal():
    event = SimpleNamespace(id_audit_log="audit", id_sesion="internal", fecha_evento=datetime.now(UTC),
                            accion="sesion.cerrar", resultado="permitido", entidad=None, id_registro=None,
                            id_correlacion="correlation", detalle=None, eliminado=False)

    assert set(AuditLog.model_validate(event).model_dump()) == {
        "id_audit_log", "fecha_evento", "accion", "resultado", "entidad", "id_registro", "id_correlacion", "detalle",
    }
