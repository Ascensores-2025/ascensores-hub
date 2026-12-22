from types import SimpleNamespace
from datetime import datetime, timedelta, timezone

from tests.portal_http import portal_client
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.controllers.dependencies import get_connection, get_user
from src.main import app
from src.models.identidad_acceso import Vista


def _get(client, monkeypatch, *, view="resumen", client_id=None, role="cliente", locations=None,
         clients=None, has_scope=True, active_view=True, scoped_ids=None):
    from src.repositories import acceso_repository, dashboard_repository, filtros_repository
    from src.schemas.filtros import CatalogosFiltros

    def scope(db, user, code, selected=None):
        visible = [row for row in clients or [] if has_scope
                   and (scoped_ids is None or row.id in scoped_ids)
                   and (not selected or row.id in selected)]
        return acceso_repository.ViewScope(visible, locations or [], set(), role)
    monkeypatch.setattr(acceso_repository, "active_view", lambda db, code: Vista(id_vista=1, codigo=code, nombre=code) if active_view else None)
    monkeypatch.setattr(acceso_repository, "resolve_scope", scope)
    if view in ("resumen", "emergencias"):
        monkeypatch.setattr(filtros_repository, "load_catalogs",
                            lambda *args: CatalogosFiltros(maquinas=[], estados=[], anios=[]))
    monkeypatch.setattr(dashboard_repository, "dashboard_years", lambda *args: set())
    monkeypatch.setattr(dashboard_repository, "emergency_states", lambda *args: ["Pendiente", "Rechazado"])
    monkeypatch.setitem(app.dependency_overrides, get_connection, lambda: object())
    monkeypatch.setitem(app.dependency_overrides, get_user, lambda: SimpleNamespace(id_usuario="u", codigo_rol=role))
    try:
        query = {} if view is None else {"view": view}
        if client_id is not None:
            query["cliente_id"] = client_id
        return client.get("/api/v1/filters", params=query)
    finally:
        app.dependency_overrides.clear()


def test_filter_contract_has_real_scopes_and_no_legacy_catalogs(monkeypatch):
    from src.models.clientes import Cliente, Local

    cliente = Cliente(id=4, id_cliente="c-4", numero_documento="RUC-4", razon_social="Acme")
    local = Local(id_local=8, id_cliente="c-4", nombre="Sede")
    with portal_client(app) as client:
        response = _get(client, monkeypatch, view="emergencias", clients=[cliente], locations=[local])

    assert response.status_code == 200
    from zoneinfo import ZoneInfo
    today = datetime.now(ZoneInfo("America/Lima"))
    assert response.json() == {
        "vista": "emergencias",
        "clientes": [{"id": 4, "id_cliente": "c-4", "numero_documento": "RUC-4", "nombre": "Acme"}],
        "locaciones": [{"id_local": 8, "id_cliente": "c-4", "nombre": "Sede"}],
        "maquinas": [], "estados": ["Pendiente", "Rechazado"], "anios": [today.year], "meses": list(range(1, 13)),
        "seleccion_inicial": {"locaciones": [], "maquinas": [], "anios": [today.year], "meses": [today.month], "estados": []},
        "disponibilidad": {"maquinas": False, "estados": True, "periodos": True},
        "contenido_disponible": False,
    }


def test_filter_view_validation_and_denials(monkeypatch):
    with portal_client(app) as client:
        invalid = _get(client, monkeypatch, view="inventario", active_view=False)
        denied = _get(client, monkeypatch, has_scope=False)
        denied_client = _get(client, monkeypatch, client_id=99, clients=[])
        missing_view = _get(client, monkeypatch, view=None)

    assert (invalid.status_code, invalid.json()["error_code"]) == (422, "FILTER_VIEW_INVALID")
    assert (denied.status_code, denied.json()["error_code"]) == (403, "FILTER_SCOPE_DENIED")
    assert (denied_client.status_code, denied_client.json()["error_code"]) == (403, "FILTER_SCOPE_DENIED")
    assert (missing_view.status_code, missing_view.json()["error_code"]) == (422, "FILTER_VIEW_INVALID")


def test_filter_returns_only_view_scoped_clients_and_allows_empty_complete_scope(monkeypatch):
    from src.models.clientes import Cliente

    full = Cliente(id=1, id_cliente="full", numero_documento="1", razon_social="Completo")
    partial = Cliente(id=2, id_cliente="partial", numero_documento="2", razon_social="Parcial")
    with portal_client(app) as client:
        response = _get(client, monkeypatch, view="resumen", clients=[full, partial],
                        scoped_ids={full.id})

    assert response.status_code == 200
    assert response.json()["clientes"] == [{"id": 1, "id_cliente": "full", "numero_documento": "1", "nombre": "Completo"}]
    assert response.json()["locaciones"] == []


def test_month_catalog_is_limited_to_activity_views(monkeypatch):
    from src.repositories import filtros_repository
    from src.schemas.filtros import CatalogosFiltros
    monkeypatch.setattr(filtros_repository, "load_catalogs", lambda db, view, ids:
                        CatalogosFiltros(maquinas=[], anios=[2026], estados=["Pendiente"]))
    with portal_client(app) as client:
        activity = _get(client, monkeypatch, view="correctivos", role="superadmin")
        inventory = _get(client, monkeypatch, view="maquina", role="superadmin")

    assert activity.status_code == 200
    assert activity.json()["meses"] == list(range(1, 13))
    assert activity.json()["anios"] == [2026]
    assert activity.json()["estados"] == ["Pendiente"]
    assert inventory.json()["meses"] == []


def test_machine_filters_return_only_authorized_location_data(monkeypatch):
    from src.models.clientes import Cliente, Local
    from src.models.maquina import Maquina
    from src.repositories import filtros_repository
    from src.schemas.filtros import CatalogosFiltros, MaquinaFiltro

    cliente = Cliente(id=4, id_cliente="c-4", numero_documento="RUC-4", razon_social="Acme")
    local = Local(id_local=8, id_cliente="c-4", nombre="Sede")
    seen = []
    def load_catalogs(db, view, ids):
        seen.append(ids)
        machines = [MaquinaFiltro(id="10", id_maquina=20, unidad="EQ-1", id_local=8,
                    codigo="EQ-1", nombre="Torre", marca="Marca", estado_maquina="Operativo",
                    ultimo_mantenimiento=datetime(2026, 11, 15))] if 8 in ids else []
        return CatalogosFiltros(maquinas=machines, estados=["Operativo"] if machines else [], anios=[])
    monkeypatch.setattr(filtros_repository, "load_catalogs", load_catalogs)
    with portal_client(app) as client:
        response = _get(client, monkeypatch, view="maquina", clients=[cliente], locations=[local])
        empty = _get(client, monkeypatch, view="maquina", role="superadmin")

    assert response.status_code == 200
    assert response.json()["maquinas"][0]["ultimo_mantenimiento"].startswith("2026-11-15")
    data = response.json()
    assert data["vista"] == "maquina"
    assert data["maquinas"][0]["codigo"] == "EQ-1"
    assert data["maquinas"][0]["marca"] == "Marca"
    assert data["estados"] == ["Operativo"]
    assert data["contenido_disponible"] is True
    assert empty.json()["maquinas"] == []
    assert seen == [[8], []]


def test_machine_filters_use_existing_machine_permissions(monkeypatch):
    from src.repositories import acceso_repository, filtros_repository
    from src.schemas.filtros import CatalogosFiltros
    from src.services.filtros_service import list_filters

    calls = []
    monkeypatch.setattr(acceso_repository, "active_view", lambda db, code: object() if code == "maquinas" else None)
    monkeypatch.setattr(acceso_repository, "current_role", lambda db, user: "superadmin")
    monkeypatch.setattr(acceso_repository, "visible_clients", lambda db, user: [])
    monkeypatch.setattr(acceso_repository, "resolve_scope", lambda db, user, code, ids: calls.append(code) or acceso_repository.ViewScope([], [], set(), "superadmin"))
    monkeypatch.setattr(filtros_repository, "load_catalogs", lambda db, view, ids: CatalogosFiltros(maquinas=[], estados=[], anios=[]))

    assert list_filters(object(), object(), "maquina").vista == "maquina"
    assert calls == ["maquinas"]


def test_location_scope_limits_partial_assignment_to_its_granted_location():
    from src.models.base import Base
    from src.models.clientes import Cliente, Local
    from src.models.identidad_acceso import AccesoVista, Rol, Usuario, UsuarioCliente
    from src.repositories.acceso_repository import view_scope_location_ids

    engine = create_engine("sqlite://")
    with engine.connect() as connection:
        connection.connection.create_function("btrim", 1, lambda value: value.strip() if value else value)
    tables = [Base.metadata.tables[name] for name in
              ("rol", "usuario", "cliente", "local", "vista", "usuario_cliente", "acceso_vista")]
    Base.metadata.create_all(engine, tables=tables)
    with Session(engine) as db:
        db.add_all([
            Rol(id_rol=1, codigo="cliente", nombre="Cliente"),
            Cliente(id=1, id_cliente="a", numero_documento="1", razon_social="A", estado="activo"),
            Cliente(id=2, id_cliente="b", numero_documento="2", razon_social="B", estado="activo"),
            Local(id_local=11, id_cliente="a", nombre="A", tipo_local="sede"),
            Local(id_local=22, id_cliente="a", nombre="B", tipo_local="sede"),
            Vista(id_vista=1, codigo="resumen", nombre="Resumen"),
            Usuario(id_usuario="u", id_rol=1, emisor_identidad="externo", sujeto_identidad="u",
                    nombre_usuario="u", nombre_completo="U", estado="activo"),
        ])
        db.flush()
        now = datetime.now(timezone.utc)
        db.add_all([
            UsuarioCliente(id_usuario_cliente="disabled-b", id_usuario="u", id_cliente=2,
                          tipo_acceso="completo", fecha_deshabilitacion=now + timedelta(days=1)),
            UsuarioCliente(id_usuario_cliente="partial-a", id_usuario="u", id_cliente=1,
                          tipo_acceso="parcial"),
        ])
        db.flush()
        db.add(AccesoVista(id_acceso_vista="grant-b", id_usuario_cliente="partial-a",
                           id_local=22, id_vista=1))
        db.flush()

        assert view_scope_location_ids(db, SimpleNamespace(id_usuario="u"), "resumen") == {22}

def test_inventario_is_not_a_filter_view(monkeypatch):
    with portal_client(app) as client:
        response = _get(client, monkeypatch, view='inventario', role='superadmin')
    assert response.status_code == 422
    assert response.json()['error_code'] == 'FILTER_VIEW_INVALID'


def test_filters_service_returns_schema(monkeypatch):
    from src.services.filtros_service import list_filters
    from src.schemas.filtros import FiltrosVista
    from src.repositories import acceso_repository
    monkeypatch.setattr(acceso_repository, 'active_view', lambda *args: object())
    monkeypatch.setattr(acceso_repository, 'resolve_scope',
                        lambda *args: acceso_repository.ViewScope([], [], set(), "superadmin"))
    assert isinstance(list_filters(object(), object(), 'resumen'), FiltrosVista)

def test_machine_filters_never_fall_back_to_inventario(monkeypatch):
    from src.repositories import acceso_repository
    from src.services.filtros_service import list_filters
    from src.errors import AppError
    import pytest
    seen = []
    monkeypatch.setattr(acceso_repository, 'active_view', lambda db, code: seen.append(code) or None)
    with pytest.raises(AppError):
        list_filters(object(), object(), 'maquina')
    assert seen == ['maquinas']


def test_machine_service_uses_maquinas_permission(monkeypatch):
    from src.services import maquina_service
    from types import SimpleNamespace
    seen = []
    monkeypatch.setattr(maquina_service.acceso_service, 'current_role', lambda *a: 'cliente')
    monkeypatch.setattr(maquina_service.acceso_service, 'authorized_locations',
                        lambda db, user, view: seen.append(view) or [SimpleNamespace(id_local=7)])
    monkeypatch.setattr(maquina_service.maquina_repository, 'list_machines', lambda db, ids: ids)
    assert maquina_service.list_machines(object(), object()) == [7]
    assert seen == ['maquinas']

def test_filter_catalog_reads_only_authorized_locations_in_one_query(engine):
    from sqlalchemy import event, text
    from sqlalchemy.orm import Session
    from src.repositories import filtros_repository
    from test_preventivos import _seed

    _seed(engine)
    with engine.begin() as db:
        db.execute(text("""
            UPDATE maquina SET estado_maquina = 'Operativo' WHERE id = 101;
            INSERT INTO mantenimiento (id_mantenimiento, tipo_registro, id_origen, numero_registro, unidad, fecha_creacion)
                VALUES (10, 'EMERGENCIA', 10, 110, 'U1', '2026-11-16T12:00:00Z'),
                       (11, 'EMERGENCIA', 11, 111, 'U1', '2026-11-15T12:00:00Z'),
                       (12, 'EMERGENCIA', 12, 112, 'U2', '2026-11-20T12:00:00Z');
            INSERT INTO emergencia (id_mantenimiento, fecha_llamada, fecha_solucion)
                VALUES (10, '2026-11-16T12:00:00Z', '2026-11-16T14:00:00Z'),
                       (11, '2026-11-15T12:00:00Z', NULL),
                       (12, '2026-11-20T12:00:00Z', NULL);
        """))
    queries = []
    def count_query(conn, cursor, statement, parameters, context, executemany):
        queries.append(statement)
    event.listen(engine, 'before_cursor_execute', count_query)
    try:
        with Session(engine) as db:
            catalog = filtros_repository.load_catalogs(db, 'preventivos', [11])
            assert len(queries) == 1
            machines = filtros_repository.load_catalogs(db, 'maquina', [11, 22])
            corrective = filtros_repository.load_catalogs(db, 'correctivos', [])
    finally:
        event.remove(engine, 'before_cursor_execute', count_query)
    assert len(queries) == 3
    assert [item.id for item in catalog.maquinas] == ['101']
    assert catalog.anios == [2026]
    assert catalog.estados == ['Anulado', 'Completo', 'Pendiente']
    assert [item.id for item in machines.maquinas] == ['101', '202']
    assert machines.estados == ['Operativo', 'Parado']
    assert machines.maquinas[0].estado_maquina == 'Operativo'
    assert machines.maquinas[0].ultimo_mantenimiento.timestamp() == datetime.fromisoformat('2026-11-16T14:00:00+00:00').timestamp()
    assert machines.maquinas[1].ultimo_mantenimiento is None
    assert machines.maquinas[1].estado_maquina == 'Parado'
    assert corrective.maquinas == []
    assert len(corrective.anios) == 1
