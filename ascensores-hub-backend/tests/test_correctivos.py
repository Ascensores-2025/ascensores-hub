from sqlalchemy import inspect


def test_correctivos_view_is_installed_and_recreated(engine):
    from scripts.migrate import migrate
    assert 'vw_correctivos' in inspect(engine).get_view_names()
    with engine.begin() as connection:
        connection.exec_driver_sql('DROP VIEW vw_resumen; DROP VIEW vw_correctivos')
    migrate(engine=engine)
    assert 'vw_correctivos' in inspect(engine).get_view_names()


def test_correctivos_repository_exists():
    from src.repositories import correctivo_repository
    assert correctivo_repository.SORT_COLUMNS['numero_registro'] is not None


def test_correctivos_rows_summary_and_scope(engine, monkeypatch):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from sqlalchemy import text
    from sqlalchemy.orm import Session
    from types import SimpleNamespace
    from src.repositories import correctivo_repository, acceso_repository
    from src.services import correctivo_service
    from test_preventivos import _seed

    _seed(engine)
    with engine.begin() as db:
        db.execute(text("UPDATE estado_mantenimiento SET es_correctivo = true WHERE id_estado_mantenimiento IN (1, 2)"))
        db.execute(text("""INSERT INTO mantenimiento (id_mantenimiento,tipo_registro,id_origen,numero_registro,unidad,id_contrato,id_estado_mantenimiento,fecha_creacion)
          VALUES (10,'CORRECTIVO',10,987654,'U1','CT-1',1,'2026-11-01T04:00:00Z'),
                 (11,'CORRECTIVO',11,987655,'U1',NULL,NULL,'2026-11-02T12:00:00Z'),
                 (12,'CORRECTIVO',12,987656,'U2','CT-1',2,'2026-11-02T12:00:00Z')"""))
        db.execute(text("""INSERT INTO mantenimiento_correctivo (id_mantenimiento,trabajo,fecha_llegada_correc)
          VALUES (10,'Reparacion','2026-11-01T04:00:00Z'),(11,'Otro',NULL),(12,'Norte',NULL)"""))
        db.execute(text("INSERT INTO tipo_correctivo (id_tipo_correctivo, correctivo, codigo) VALUES (42, 'ReparaciÃ³n', 'R42')"))
        db.execute(text("UPDATE mantenimiento_correctivo SET id_tipo_correctivo = 42 WHERE id_mantenimiento = 10"))
        db.execute(text("UPDATE mantenimiento SET nro_tarea_of = 12345 WHERE id_mantenimiento = 10"))
        rows = db.execute(text("SELECT * FROM vw_correctivos ORDER BY id_mantenimiento")).mappings().all()
        assert len(rows) == 3
        assert rows[0]['id_contrato'] == 'CT-1' and rows[1]['id_contrato'] is None
        assert rows[0]['origen_fecha_periodo'] == 'llegada' and rows[1]['origen_fecha_periodo'] == 'creacion'
        assert rows[0]['tipo_correctivo'] == 'ReparaciÃ³n' and rows[1]['tipo_correctivo'] is None
        assert correctivo_repository.list_page(db, [11], limit=1, offset=0, nro_tarea='234')['items'][0]['nro_tarea'] == 12345
        assert correctivo_repository.list_page(db, [11], limit=1, offset=0, nro_tarea='987654')['total'] == 0
        assert correctivo_repository.list_page(db, [11], limit=1, offset=0, search='987654')['total'] == 1
        assert correctivo_repository.list_page(db, [11], limit=1, offset=0, periodos=['2026-10'])['total'] == 1
        summary = correctivo_repository.summary(db, [11], periodos=['2026-10'])
        assert summary['total'] == 1 and len(summary['por_mes']) == 12
        assert sum(row['total'] for row in summary['por_estado']) == 1
        all_summary = correctivo_repository.summary(db, [11])
        assert all_summary['total'] == 2 and sum(row['total'] for row in all_summary['por_estado']) == 1
        assert all_summary['por_sede'][0]['total'] == 2
        assert [(row['unidad'], row['total']) for row in all_summary['top_maquinas']] == [('U1', 2)]
        assert [(row['unidad'], row['total']) for row in summary['top_maquinas']] == [('U1', 1)]
        assert [(row['unidad'], row['total']) for row in correctivo_repository.summary(db, [11, 22])['top_maquinas']] == [
            ('U1', 2), ('U2', 1),
        ]
        assert all_summary['por_mes'][-1]['periodo'] == datetime.now(ZoneInfo('America/Lima')).strftime('%Y-%m')


def test_correctivos_http_validation(monkeypatch):
    from tests.portal_http import portal_client
    from src.main import app
    from src.controllers.dependencies import get_connection, get_user
    app.dependency_overrides[get_connection] = lambda: object()
    app.dependency_overrides[get_user] = lambda: object()
    try:
        with portal_client(app) as client:
            for params in ({'limit': 101}, {'offset': -1}, {'periodos': '2026-13'}, {'sort_by': 'invalid'}):
                assert client.get('/api/v1/corrective_maintenance/page', params=params).status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_solicitud_agrupa_correctivos_de_su_unidad_por_autorizacion(engine, monkeypatch):
    from datetime import date, datetime
    from decimal import Decimal
    from types import SimpleNamespace
    from sqlalchemy import text
    from src.repositories import correctivo_repository
    from src.schemas.maintenance import CorrectiveRecord
    from test_preventivos import _seed

    monkeypatch.setattr(correctivo_repository, "datetime", SimpleNamespace(
        now=lambda tz: datetime(2026, 11, 30, tzinfo=tz),
    ))
    _seed(engine)
    with engine.begin() as db:
        db.execute(text("""
            INSERT INTO negociacion (
                id_solicitud, numero_solicitud, unidad, estado_solicitud, moneda, precio_venta_final,
                precio_venta_final_dolar, valor_venta, valor_venta_dolar, anio_solicitud,
                primera_fecha_autorizacion, fecha_solicitud, fecha_autorizacion,
                cantidad_certificados, estado_certificados
            )
            VALUES (1, 'SOL-UNO', 'U1', 'CERRADO', 'S/', 1250.50, 0, 1000.40, 0, 2026, '2026-10-31',
                    '2026-10-01', '2026-10-31 23:30', 0, 'SIN CERTIFICADO'),
                   (2, 'SOL-PENDIENTE', 'U1', 'EN PROCESO', NULL, 0, 0, 0, 0, 2026, '1900-01-01',
                    '2026-10-01', '1900-01-01', 0, 'SIN CERTIFICADO'),
                   (4, 'SOL-SIN-TRABAJOS', 'U1', 'AUTORIZADO', 'S/', 50.10, 0, 50.10, 0, 2026, '2026-10-01',
                    '2026-09-28', '2026-10-01', 0, 'SIN CERTIFICADO')
        """))
        db.execute(text("UPDATE maquina SET alias = 'Ascensor principal' WHERE unidad = 'U1'"))
        db.execute(text("""
            INSERT INTO mantenimiento (
                id_mantenimiento, tipo_registro, id_origen, numero_registro, unidad, fecha_creacion
            ) VALUES (10,'CORRECTIVO',10,10,'U1','2026-11-02T12:00:00Z'),
                     (11,'CORRECTIVO',11,11,'U1','2026-11-02T12:00:00Z'),
                     (12,'CORRECTIVO',12,12,'U2','2026-11-02T12:00:00Z'),
                     (13,'CORRECTIVO',13,13,'U1','2026-11-02T12:00:00Z')
        """))
        db.execute(text("""
            INSERT INTO mantenimiento_correctivo (
                id_mantenimiento, id_solicitud, trabajo, fecha_llegada_correc, fecha_salida_correc
            )
            VALUES (10,1,'Trabajo uno','2026-11-03T12:00:00Z','2026-11-03T13:00:00Z'),
                   (11,1,'Trabajo dos',NULL,'2026-12-01T05:00:00Z'),
                   (12,1,'Otra unidad',NULL,'2026-11-01T05:00:00Z'),
                   (13,2,'Pendiente',NULL,NULL)
        """))
        db.execute(text("""
            INSERT INTO estado_mantenimiento (id_estado_mantenimiento, estado, es_correctivo)
            VALUES (4, 'Observado', true)
        """))
        db.execute(text("UPDATE mantenimiento SET id_estado_mantenimiento = 4 WHERE id_mantenimiento = 10"))
        params = {"limit": 24, "offset": 0}
        page = correctivo_repository.list_page(
            db, [11, 22], **params, numero_solicitud="sol-uno", periodos=["2026-10"],
            fecha_desde=date(2026, 10, 31), fecha_hasta=date(2026, 10, 31),
        )
        assert page["total"] == 2
        assert {row["id_mantenimiento"] for row in page["items"]} == {10, 11}
        for item in page["items"]:
            record = CorrectiveRecord.model_validate(item)
            assert record.id_solicitud == 1 and record.numero_solicitud == "SOL-UNO"
            assert record.fecha_periodo == record.fecha_autorizacion
            assert record.origen_fecha_periodo == "autorizacion"
        assert correctivo_repository.list_page(db, [11], **params, search="SOL-UNO")["total"] == 2
        assert correctivo_repository.list_page(db, [22], **params, search="SOL-UNO")["total"] == 0
        fallback = correctivo_repository.list_page(db, [11, 22], **params, periodos=["2026-11"])["items"]
        assert [(row["id_solicitud"], row["origen_fecha_periodo"]) for row in fallback] == [
            (2, "creacion"), (None, "creacion"),
        ]
        assert all(row["fecha_autorizacion"] is None for row in fallback)
        october = correctivo_repository.summary(db, [11, 22], periodos=["2026-10"])
        assert october["total"] == 2
        quote, without_work = october["solicitudes"]
        assert october["total_cotizado"] == [{"moneda": "S/", "monto": Decimal("1050.50")}]
        assert without_work["numero_solicitud"] == "SOL-SIN-TRABAJOS"
        assert (without_work["total_correctivos"], without_work["trabajos"]) == (0, [])
        assert quote["alias"] == "Ascensor principal"
        assert (quote["total_correctivos"], quote["finalizados_periodo"]) == (2, 0)
        november = correctivo_repository.summary(db, [11, 22], periodos=["2026-11"], maquina_ids=[101])
        assert november["solicitudes"] == []
        assert november["total_cotizado"] == []
        assert quote["numero_solicitud"] == "SOL-UNO"
        assert quote["moneda"] == "S/" and quote["valor_venta"] == Decimal("1000.40")
        assert [(work["id_mantenimiento"], work["periodo_finalizacion"]) for work in quote["trabajos"]] == [
            (10, "2026-11"), (11, "2026-12"),
        ]
        assert [work["estado"] for work in quote["trabajos"]] == ["Observado", None]
        pending = correctivo_repository.request_detail(db, [11], 2, periodos=["2026-11"])
        assert pending["fecha_autorizacion"] is None
        assert (pending["total_correctivos"], pending["finalizados_periodo"]) == (1, 0)
        assert pending["trabajos"][0]["periodo_finalizacion"] is None
        assert correctivo_repository.request_detail(db, [22], 2) is None
        assert correctivo_repository.summary(db, [22], periodos=["2026-11"])["solicitudes"] == []
        assert correctivo_repository.summary(db, [11, 22], maquina_ids=[202])["solicitudes"] == []
        both_months = correctivo_repository.summary(db, [11], periodos=["2026-10", "2026-11", "2026-12"])
        assert both_months["solicitudes"][0]["finalizados_periodo"] == 2
        monthly = {point["periodo"]: point for point in november["por_mes"]}
        assert monthly["2026-10"]["cotizaciones"] == [{"moneda": "S/", "monto": Decimal("1050.50")}]
        assert monthly["2026-11"]["cotizaciones"] == []
        assert all(not point["cotizaciones"] for point in
                   correctivo_repository.summary(db, [22])["por_mes"])

        db.execute(text("""
            INSERT INTO negociacion (
                id_solicitud, numero_solicitud, unidad, estado_solicitud, moneda, precio_venta_final,
                precio_venta_final_dolar, valor_venta, valor_venta_dolar, anio_solicitud,
                primera_fecha_autorizacion, fecha_solicitud, fecha_autorizacion,
                cantidad_certificados, estado_certificados
            )
            SELECT 3, 'SOL-DOLAR', 'U2', estado_solicitud, '$', 500.25,
                   precio_venta_final_dolar, 400.20, valor_venta_dolar, anio_solicitud,
                   primera_fecha_autorizacion, fecha_solicitud, fecha_autorizacion,
                   cantidad_certificados, estado_certificados
            FROM negociacion WHERE id_solicitud = 1
        """))
        db.execute(text("UPDATE mantenimiento_correctivo SET id_solicitud = 3 WHERE id_mantenimiento = 12"))
        all_scoped = correctivo_repository.summary(db, [11, 22], periodos=["2026-10"])
        assert {row["moneda"]: row["monto"] for row in all_scoped["total_cotizado"]} == {
            "S/": Decimal("1050.50"), "$": Decimal("400.20"),
        }
        monthly = {point["periodo"]: point for point in all_scoped["por_mes"]}
        assert {row["moneda"]: row["monto"] for row in monthly["2026-10"]["cotizaciones"]} == {
            "S/": Decimal("1050.50"), "$": Decimal("400.20"),
        }
        one_machine = correctivo_repository.summary(db, [11, 22], periodos=["2026-10"], maquina_ids=[202])
        assert [row["numero_solicitud"] for row in one_machine["solicitudes"]] == ["SOL-DOLAR"]
        db.execute(text("""
            UPDATE mantenimiento_correctivo SET fecha_salida_correc = '2026-08-15T12:00:00Z'
            WHERE id_mantenimiento = 11
        """))
        changed = correctivo_repository.summary(db, [11], periodos=["2026-10"])["solicitudes"][0]
        assert [(work["id_mantenimiento"], work["periodo_finalizacion"]) for work in changed["trabajos"]] == [
            (11, "2026-08"), (10, "2026-11"),
        ]


def test_correctivos_real_assignments_isolate_first_client_and_disabled(engine):
    from types import SimpleNamespace
    from datetime import datetime, timezone, timedelta
    import pytest
    from sqlalchemy import text
    from sqlalchemy.orm import Session
    from tests.portal_http import portal_client
    from src.controllers.dependencies import get_connection, get_user
    from src.main import app
    from src.models.identidad_acceso import Rol, Usuario, UsuarioCliente, Vista
    from src.services import correctivo_service
    from src.services.filtros_service import list_filters
    from src.errors import AppError
    from test_preventivos import _seed

    _seed(engine)
    with engine.begin() as db:
        db.execute(text("INSERT INTO cliente (id,id_cliente,numero_documento,razon_social,estado) VALUES (2,'CLI-2','DOC-2','Cliente Dos','activo')"))
        db.execute(text("UPDATE local SET id_cliente='CLI-2' WHERE id_local=22"))
        db.execute(text("INSERT INTO mantenimiento (id_mantenimiento,tipo_registro,id_origen,numero_registro,unidad,fecha_creacion) VALUES (10,'CORRECTIVO',10,10,'U1',now()),(11,'CORRECTIVO',11,11,'U2',now())"))
        db.execute(text("INSERT INTO mantenimiento_correctivo (id_mantenimiento,trabajo) VALUES (10,'Uno'),(11,'Dos')"))
    with Session(engine) as db:
        db.add_all([Rol(id_rol=1, codigo='cliente', nombre='Cliente'), Vista(id_vista=1,codigo='correctivos',nombre='Correctivos'),
            Usuario(id_usuario='scope-user',id_rol=1,emisor_identidad='externo',sujeto_identidad='scope-user',nombre_usuario='scope-user',nombre_completo='Scope',estado='activo')])
        db.flush()
        first = UsuarioCliente(id_usuario_cliente='a1',id_usuario='scope-user',id_cliente=1,tipo_acceso='completo',permite_exportar=False)
        second = UsuarioCliente(id_usuario_cliente='a2',id_usuario='scope-user',id_cliente=2,tipo_acceso='completo',permite_exportar=False)
        db.add_all([first, second]); db.flush()
        user = SimpleNamespace(id_usuario='scope-user')
        assert correctivo_service.list_page(db,user,limit=24,offset=0)['total'] == 1
        assert correctivo_service.list_page(db,user,limit=24,offset=0,cliente_ids=[2])['total'] == 0
        with pytest.raises(AppError): list_filters(db,user,'correctivos',client_id=2)
        app.dependency_overrides[get_connection] = lambda: db
        app.dependency_overrides[get_user] = lambda: user
        try:
            with portal_client(app) as client:
                dashboard = client.get('/api/v1/corrective_maintenance/dashboard')
                blocked = client.get('/api/v1/corrective_maintenance/dashboard', params={'cliente_ids': 2})
        finally:
            app.dependency_overrides.clear()
        assert dashboard.status_code == 200
        combined = dashboard.json()
        assert combined['cliente_id'] == 1
        assert [local['id_local'] for local in combined['filtros']['locaciones']] == [11]
        assert combined['pagina']['total'] == combined['resumen']['total'] == 1
        assert blocked.status_code == 403
        first.fecha_deshabilitacion = first.fecha_asignacion + timedelta(seconds=1); db.flush()
        assert correctivo_service.summary(db,user)['total'] == 0
        first.fecha_deshabilitacion = None
        first.tipo_acceso = 'parcial'; db.flush()
        assert correctivo_service.summary(db,user)['total'] == 0
        with pytest.raises(AppError): list_filters(db,user,'correctivos')
