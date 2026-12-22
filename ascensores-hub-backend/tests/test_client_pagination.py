from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from tests.portal_http import portal_client
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from src.models.clientes import Cliente
from src.repositories.cliente_repository import page_clients
from src.services import cliente_service
from src.schemas.clientes.cliente import CambioEstadoCliente


@pytest.fixture
def client_db():
    engine = create_engine("sqlite://")
    @event.listens_for(engine, "connect")
    def sqlite_functions(dbapi, _):
        dbapi.create_function("btrim", 1, lambda value: value.strip())
    Cliente.__table__.create(engine)
    with Session(engine) as db:
        for identifier, state, day, deleted in [
            (1, "inactivo", 9, False), (2, "ACTIVO", 1, False),
            (3, "activo", 5, False), (4, "activo", 7, True),
            (5, "inactivo", 2, False), (6, "activo", 5, False),
        ]:
            db.add(Cliente(id=identifier, id_cliente=f"EXT-{identifier}",
                           numero_documento=f"RUC-{identifier}",
                           razon_social="Empresa 100%" if identifier == 3 else f"Empresa {identifier}",
                           estado=state, eliminado=deleted, fecha_creacion=datetime(2026, 11, day, tzinfo=UTC)))
        db.commit()
        yield db
    engine.dispose()


def test_pagination_filters_deleted_and_sorts_active_then_creation_desc(client_db):
    first = page_clients(client_db, 2, 0)
    second = page_clients(client_db, 2, 2)
    assert first["total"] == 3
    assert [row.id for row in first["items"]] == [6, 3]
    assert [row.id for row in second["items"]] == [2]
    assert page_clients(client_db, 2, 99)["items"] == []


def test_search_matches_name_or_ruc_and_escapes_wildcards(client_db):
    assert [row.id for row in page_clients(client_db, 10, 0, "100%*")["items"]] == []
    assert [row.id for row in page_clients(client_db, 10, 0, "%")["items"]] == [3]
    assert [row.id for row in page_clients(client_db, 10, 0, "ruc-1")["items"]] == []
    assert page_clients(client_db, 10, 0, "' OR 1=1 --")["total"] == 0


def test_options_only_include_active_non_deleted_clients(client_db):
    page = page_clients(client_db, 10, 0, active_only=True)
    assert [row.id for row in page["items"]] == [6, 3, 2]
    assert page["total"] == 3


def test_status_change_preserves_deleted_flag_and_other_fields(monkeypatch, client_db):
    monkeypatch.setattr(cliente_service, "require_admin", lambda *_: None)
    monkeypatch.setattr(cliente_service, "save_client", lambda db, user, payload: payload)
    result = cliente_service.update_client_status(client_db, object(), 3, "inactivo")
    assert result.estado == "INACTIVO"
    assert result.eliminado is False
    assert result.razon_social == "Empresa 100%"
    with pytest.raises(Exception):
        CambioEstadoCliente(eliminado=True)


def test_page_service_requires_admin_before_query(monkeypatch):
    def denied(*_):
        raise HTTPException(403, "denied")
    monkeypatch.setattr(cliente_service, "require_admin", denied)
    with pytest.raises(HTTPException) as result:
        cliente_service.page_clients(None, object(), 10, 0)
    assert result.value.status_code == 403


def test_page_endpoints_validate_limits_and_authentication(monkeypatch):
    from src.main import app
    from src.controllers.dependencies import get_user
    from src.config.database import get_connection
    monkeypatch.setitem(app.dependency_overrides, get_connection, lambda: None)
    monkeypatch.setitem(app.dependency_overrides, get_user, lambda: SimpleNamespace(codigo_rol="superadmin"))
    calls = []
    def page(db, user, limit, offset, search="", active_only=False):
        calls.append((limit, offset, search, active_only))
        return {"items": [], "total": 0, "limit": limit, "offset": offset}
    monkeypatch.setattr(cliente_service, "page_clients", page)
    with portal_client(app) as client:
        assert client.get("/api/v1/clients/page?limit=10&offset=20").status_code == 200
        assert client.get("/api/v1/clients/search?q=abc&limit=5").status_code == 200
        assert client.get("/api/v1/clients/options").status_code == 200
        assert calls == [(10, 20, "", True), (5, 0, "abc", True), (20, 0, "", True)]
        for path in ("page?limit=101", "page?limit=0", "page?offset=-1", "search?q=" + "a" * 101):
            assert client.get("/api/v1/clients/" + path).status_code == 422
        monkeypatch.setitem(app.dependency_overrides, get_connection,
                            lambda: SimpleNamespace(add=lambda *_: None, commit=lambda: None))
        monkeypatch.delitem(app.dependency_overrides, get_user)
        for path in ("page", "search?q=abc", "options"):
            assert client.get("/api/v1/clients/" + path).status_code == 401


def test_inactive_client_is_excluded_from_session_assignments_and_login_code(client_db):
    from src.models.identidad_acceso import UsuarioCliente
    from src.repositories.acceso_repository import active_assignments, has_client_assignment
    UsuarioCliente.__table__.create(client_db.bind)
    for identifier in (1, 2):
        client_db.add(UsuarioCliente(id_usuario_cliente=f"assignment-{identifier}",
                                    id_usuario="customer", id_cliente=identifier,
                                    tipo_acceso="completo", permite_exportar=False,
                                    eliminado=False, fecha_asignacion=datetime.now(UTC)))
    client_db.commit()
    assert [row.id_cliente for row in active_assignments(client_db, "customer")] == [2]
    assert has_client_assignment(client_db, "customer", "EXT-1") is False
    assert has_client_assignment(client_db, "customer", "EXT-2") is True
    assert has_client_assignment(client_db, "customer", "RUC-2") is False


def test_toggle_persists_uppercase_state_after_reloading(client_db, monkeypatch):
    from src.models.identidad_acceso import Usuario, UsuarioCliente, Sesion
    from src.services import acceso_service, auditoria_service
    for model in (Usuario, UsuarioCliente, Sesion):
        model.__table__.create(client_db.bind)
    monkeypatch.setattr(cliente_service, "require_admin", lambda *_: None)
    monkeypatch.setattr(acceso_service, "require_admin", lambda *_: None)
    monkeypatch.setattr(auditoria_service, "record_event", lambda *args, **kwargs: None)
    actor = SimpleNamespace(id_usuario="test-admin")
    original_name = client_db.get(Cliente, 1).razon_social
    for state in ("ACTIVO", "INACTIVO", "activo"):
        saved = cliente_service.update_client_status(client_db, actor, 1, state)
        assert saved.estado == state.upper()
        client_db.expire_all()
        persisted = client_db.get(Cliente, 1)
        assert persisted.estado == state.upper()
        assert persisted.eliminado is False
        assert persisted.razon_social == original_name
        active_ids = {row.id for row in page_clients(client_db, 100, 0, active_only=True)["items"]}
        assert (1 in active_ids) == (state.upper() == "ACTIVO")


def test_status_payload_normalizes_case_and_rejects_unknown_states():
    from pydantic import ValidationError
    assert CambioEstadoCliente(estado="activo").estado == "ACTIVO"
    assert CambioEstadoCliente(estado=" INACTIVO ").estado == "INACTIVO"
    with pytest.raises(ValidationError):
        CambioEstadoCliente(estado="otro")


def test_list_clients_only_returns_active_non_deleted(client_db):
    from src.repositories.cliente_repository import list_clients
    assert [row.id for row in list_clients(client_db)] == [6, 3, 2]
