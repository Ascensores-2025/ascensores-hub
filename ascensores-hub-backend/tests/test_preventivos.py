from types import SimpleNamespace

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from scripts.migrate import migrate
from src.repositories import preventivo_repository


def _seed(engine):
    with engine.begin() as connection:
        connection.execute(text("""
            INSERT INTO cliente (id, id_cliente, numero_documento, razon_social, estado)
            VALUES (1, 'CLI-1', 'DOC-1', 'Cliente Uno', 'activo')
        """))
        connection.execute(text("""
            INSERT INTO local (id_local, id_cliente, nombre, tipo_local)
            VALUES (11, 'CLI-1', 'Sede Central', 'sede'), (22, 'CLI-1', 'Sede Norte', 'sede')
        """))
        connection.execute(text("""
            INSERT INTO maquina (id, id_maquina, unidad, alias, id_local, eliminado)
            VALUES (101, 1001, 'U1', 'Ascensor Uno', 11, false),
                   (50, 500, 'U1', 'HistÃ³rica', 11, true),
                   (202, 2002, 'U2', 'Ascensor Dos', 22, false)
        """))
        connection.execute(text("""
            INSERT INTO tipo_mantenimiento (id_tipo_mantenimiento, tipo_mantenimiento, descripcion)
            VALUES ('TM-1', 'Mensual', 'Mantenimiento mensual')
        """))
        connection.execute(text("""
            INSERT INTO estado_mantenimiento (id_estado_mantenimiento, estado, es_preventivo)
            VALUES (1, 'Pendiente', true), (2, 'Completo', true), (3, 'Anulado', true)
        """))
        connection.execute(text("""
            INSERT INTO contrato (id_contrato, unidad, id_cliente, tipo_contrato, estado, contrato_base,
                                  fecha_creacion, fecha_actualizacion)
            VALUES ('CT-1', 'U1', 'CLI-1', 'Mantenimiento', 'activo', 'CT-1', now(), now()),
                   ('CT-1', 'U2', 'CLI-1', 'Mantenimiento', 'activo', 'CT-1', now(), now())
        """))
        connection.execute(text("""
            INSERT INTO mantenimiento (id_mantenimiento, tipo_registro, id_origen, numero_registro, nro_tarea_of, unidad,
                id_contrato, id_estado_mantenimiento, mecanico, supervisor, fecha_creacion)
            VALUES (1, 'PREVENTIVO', 1, 101, 901, 'U1', 'CT-1', 2, 'Ana', 'Luis', '2026-10-20T10:00:00Z'),
                   (2, 'PREVENTIVO', 2, 102, 902, 'U1', NULL, 3, 'Bea', 'Luis', '2026-11-02T04:30:00Z'),
                   (3, 'PREVENTIVO', 3, 103, 903, 'U1', NULL, NULL, NULL, NULL, '2026-11-10T12:00:00Z'),
                   (4, 'PREVENTIVO', 4, 104, 904, 'U2', 'CT-1', 1, 'Caro', 'Luis', '2026-11-12T12:00:00Z')
        """))
        connection.execute(text("""
            INSERT INTO mantenimiento_preventivo (id_mantenimiento, tipo_mantenimiento,
                fecha_prog_inicio, fecha_prog_fin, fecha_emision, observacion)
            VALUES (1, 'Mensual', '2026-11-01T04:00:00Z', NULL, NULL, 'Programado'),
                   (2, 'Mensual', NULL, NULL, NULL, 'Sin programación'),
                   (3, 'Mensual', NULL, NULL, NULL, NULL),
                   (4, 'Mensual', NULL, NULL, NULL, 'Solo sede norte')
        """))


def test_migrator_restores_missing_preventivos_and_resumen_views(engine):
    assert "vw_preventivos" in inspect(engine).get_view_names()
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP VIEW vw_resumen; DROP VIEW vw_preventivos")

    migrate(engine=engine)
    assert "vw_preventivos" in inspect(engine).get_view_names()


def test_preventivos_view_page_and_summary_handle_dates_contracts_and_null_states(engine):
    _seed(engine)
    with engine.connect() as db:
        rows = db.execute(text("SELECT * FROM vw_preventivos ORDER BY numero_registro")).mappings().all()
        assert len(rows) == 4
        assert rows[0]["maquina_pk"] == 101
        assert rows[0]["maquina"] == "Ascensor Uno"
        assert rows[0]["origen_fecha_periodo"] == "programada"
        assert rows[0]["fecha_periodo"].isoformat().startswith("2026-10-31T23:00")
        assert rows[1]["origen_fecha_periodo"] == "creacion"
        assert rows[1]["id_contrato"] is None

        page = preventivo_repository.list_page(
            db, [11], limit=2, offset=0, cliente_ids=[1], maquina_ids=[101],
            sort_by="numero_registro", sort_order="desc",
        )
        assert (page["total"], len(page["items"])) == (3, 2)
        assert [item["numero_registro"] for item in page["items"]] == [103, 102]
        by_columns = preventivo_repository.list_page(
            db, [11], limit=6, offset=0, numero_registro="902",
        )
        assert [item["numero_registro"] for item in by_columns["items"]] == [102]

        october = preventivo_repository.summary(db, [11], cliente_ids=[1], periodos=["2026-10"], years=[2026])
        assert (october["total"], october["anulados"], october["no_anulados"]) == (1, 0, 1)
        assert october["cumplimiento"] == 100
        assert len(october["por_mes"]) == 12
        assert next(row for row in october["por_mes"] if row["periodo"] == "2026-11")["total"] == 2

        overall = preventivo_repository.summary(db, [11], years=[2026])
        assert (overall["total"], overall["anulados"], overall["no_anulados"]) == (3, 1, 2)
        assert overall["cumplimiento"] == 50
        assert {row["estado"]: row["total"] for row in overall["por_estado"]} == {
            "Anulado": 1, "Completo": 1, "Pendiente": 0,
        }
        assert preventivo_repository.list_page(db, [], limit=6, offset=0)["total"] == 0


def test_preventivos_service_and_metadata_use_only_authorized_locations(engine, monkeypatch):
    from src.repositories import acceso_repository
    from src.services.filtros_service import list_filters
    from src.services.preventivo_service import list_page, summary

    _seed(engine)
    monkeypatch.setattr(acceso_repository, "resolve_scope",
                        lambda *args: acceso_repository.ViewScope([], [SimpleNamespace(id_local=11)], set(), "superadmin"))
    user = SimpleNamespace()
    with Session(engine) as db:
        page = list_page(db, user, limit=10, offset=0)
        totals = summary(db, user, years=[2026])
        assert page["total"] == 3
        assert totals["total"] == 3
        assert {row["id_local"] for row in page["items"]} == {11}

    monkeypatch.setattr(acceso_repository, "active_view", lambda db, code: object())
    monkeypatch.setattr(acceso_repository, "current_role", lambda db, actor: "superadmin")
    monkeypatch.setattr(acceso_repository, "visible_clients", lambda db, actor: [])
    local = SimpleNamespace(id_local=11, id_cliente="CLI-1", nombre="Sede Central")
    monkeypatch.setattr(acceso_repository, "resolve_scope",
                        lambda *args: acceso_repository.ViewScope([], [local], set(), "superadmin"))
    with Session(engine) as db:
        filters = list_filters(db, user, "preventivos")
    assert filters.maquinas[0].id == "101"
    assert filters.maquinas[0].id_maquina == 1001
    assert filters.estados == ["Anulado", "Completo", "Pendiente"]
    assert filters.anios == [2026]


def test_preventivos_export_requires_export_grant_before_returning_rows(engine, monkeypatch):
    from tests.portal_http import portal_client
    from src.controllers.dependencies import get_connection, get_user
    from src.main import app
    from src.repositories import acceso_repository
    from src.services import preventivo_service

    _seed(engine)
    user = SimpleNamespace(id_usuario="restricted", codigo_rol="admin")
    local = SimpleNamespace(id_local=11, id_cliente="CLI-1", nombre="Sede Central")
    company = SimpleNamespace(id=1, id_cliente="CLI-1", razon_social="Cliente", numero_documento="12345678901")
    can_export = set()
    monkeypatch.setattr(acceso_repository, "active_view", lambda *_: object())
    monkeypatch.setattr(acceso_repository, "resolve_scope", lambda *args:
                        acceso_repository.ViewScope([company], [local], can_export, "admin"))
    monkeypatch.setattr(preventivo_service, "record_event", lambda *args, **kwargs: None)
    with Session(engine) as db:
        app.dependency_overrides[get_connection] = lambda: db
        app.dependency_overrides[get_user] = lambda: user
        try:
            with portal_client(app) as client:
                normal = client.get("/api/v1/preventive_maintenance/page", params={"limit": 10, "nro_tarea": "90"})
                dashboard = client.get("/api/v1/preventive_maintenance/dashboard", params={"years": 2026})
                rejected = client.get("/api/v1/preventive_maintenance/dashboard", params={"cliente_ids": 2})
                denied = client.get("/api/v1/preventive_maintenance/page", params={"limit": 10, "export": "true"})
                can_export.add(11)
                export_one = client.get("/api/v1/preventive_maintenance/page",
                                        params={"limit": 2, "offset": 0, "export": "true"})
                export_two = client.get("/api/v1/preventive_maintenance/page",
                                        params={"limit": 2, "offset": 2, "export": "true"})
        finally:
            app.dependency_overrides.clear()
    assert normal.status_code == 200
    assert normal.json()["total"] == 3
    assert dashboard.status_code == 200
    combined = dashboard.json()
    assert combined["cliente_id"] == 1
    assert [local["id_local"] for local in combined["filtros"]["locaciones"]] == [11]
    assert combined["pagina"]["total"] == combined["resumen"]["total"] == 3
    assert rejected.status_code == 403
    assert denied.status_code == 403
    assert export_one.status_code == export_two.status_code == 200
    assert export_one.json()["total"] == export_two.json()["total"] == 3
    assert len(export_one.json()["items"]) == 2
    assert len(export_two.json()["items"]) == 1
    assert {item["id_mantenimiento"] for response in (export_one, export_two)
            for item in response.json()["items"]} == {1, 2, 3}


def test_exportable_locations_match_full_and_partial_grant_rules(engine):
    from src.models.identidad_acceso import AccesoVista, Rol, Usuario, UsuarioCliente, Vista
    from src.repositories.acceso_repository import exportable_location_ids

    _seed(engine)
    actor = SimpleNamespace(id_usuario="export-user")
    with Session(engine) as db:
        role = Rol(id_rol=1, codigo="admin", nombre="Administrador")
        view = Vista(id_vista=1, codigo="preventivos", nombre="Preventivos")
        db.add_all([role, view, Usuario(
            id_usuario=actor.id_usuario, id_rol=1, emisor_identidad="externo", sujeto_identidad="export-user",
            nombre_usuario="export-user", nombre_completo="Export User", estado="activo",
        )])
        db.flush()
        assignment = UsuarioCliente(id_usuario_cliente="assignment-1", id_usuario=actor.id_usuario,
                                    id_cliente=1, tipo_acceso="completo", permite_exportar=False)
        db.add(assignment)
        db.flush()
        assert exportable_location_ids(db, actor, "preventivos", [11, 22]) == set()

        assignment.permite_exportar = True
        db.flush()
        assert exportable_location_ids(db, actor, "preventivos", [11, 22]) == {11, 22}

        assignment.tipo_acceso = "parcial"
        assignment.permite_exportar = False
        db.add(AccesoVista(id_acceso_vista="grant-1", id_usuario_cliente=assignment.id_usuario_cliente,
                           id_local=11, id_vista=1, permite_exportar=True))
        db.flush()
        assert exportable_location_ids(db, actor, "preventivos", [11, 22]) == {11}
        from src.repositories.acceso_repository import resolve_scope
        grant = db.get(AccesoVista, "grant-1")
        grant.fecha_deshabilitacion = grant.fecha_asignacion
        db.flush()
        scope = resolve_scope(db, actor, "preventivos")
        assert scope.local_ids == [] and scope.exportable == set()


def test_summary_counts_completado_in_monthly_and_overall_totals(engine):
    _seed(engine)
    with engine.begin() as db:
        db.execute(text("UPDATE estado_mantenimiento SET estado = 'Completado' WHERE id_estado_mantenimiento = 2"))
        result = preventivo_repository.summary(db, [11], years=[2026])
        assert result["cumplimiento"] == 50
        october = next(row for row in result["por_mes"] if row["periodo"] == "2026-10")
        assert october["completos"] == 1
