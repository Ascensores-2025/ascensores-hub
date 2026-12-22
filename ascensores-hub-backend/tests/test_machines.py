from src.main import app


def test_machine_crud_routes_are_registered():
    paths = app.openapi()['paths']
    assert paths['/api/v1/machines'].keys() == {'get'}
    assert paths['/api/v1/machines/{machine_id}'].keys() == {'get', 'put'}


def test_machine_validation_rejects_bad_values():
    import pytest
    from pydantic import ValidationError
    from src.schemas.maquina import CrearMaquina
    with pytest.raises(ValidationError):
        CrearMaquina(id_maquina=1, unidad='12345678901', id_local=1)
    with pytest.raises(ValidationError):
        CrearMaquina(id_maquina=1, unidad='123', id_local=1, latitud_instalacion_maquina=91)


def test_machine_read_is_scoped_to_authorized_local(monkeypatch):
    from types import SimpleNamespace
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from src.models.base import Base
    from src.models.maquina import Maquina
    from src.services import maquina_service
    engine = create_engine('sqlite://')
    Maquina.__table__.create(engine, checkfirst=True)
    with Session(engine) as db:
        db.add_all([Maquina(id_maquina=1, unidad='A', id_local=1), Maquina(id_maquina=2, unidad='B', id_local=2)])
        db.commit()
        monkeypatch.setattr(maquina_service.acceso_service, 'current_role', lambda *_: 'cliente')
        monkeypatch.setattr(maquina_service.acceso_service, 'authorized_locations', lambda *_: [SimpleNamespace(id_local=1)])
        monkeypatch.setattr(maquina_service.maquina_repository, 'effective_status', lambda _: 'maquina.estado_maquina')
        assert [m.id_maquina for m in maquina_service.list_machines(db, object())] == [1]


def test_machine_detail_reads_normalized_history_and_latest_staff(monkeypatch):
    from datetime import datetime
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import Session
    from src.models.maquina import Maquina
    from src.services import maquina_service

    engine = create_engine('sqlite://', connect_args={'check_same_thread': False})
    Maquina.__table__.create(engine)
    with engine.begin() as connection:
        for ddl in [
            'CREATE TABLE mantenimiento (id_mantenimiento INTEGER, numero_registro INTEGER, nro_tarea_of INTEGER, unidad TEXT, tipo_registro TEXT, mecanico TEXT, supervisor TEXT, fecha_actualizacion TIMESTAMP, fecha_creacion TIMESTAMP, id_estado_mantenimiento INTEGER)',
            'CREATE TABLE mantenimiento_preventivo (id_mantenimiento INTEGER, observacion TEXT, tipo_mantenimiento TEXT, fecha_salida_mant TIMESTAMP, fecha_llegada_mant TIMESTAMP)',
            'CREATE TABLE mantenimiento_correctivo (id_mantenimiento INTEGER, trabajo TEXT, observacion TEXT, fecha_salida_correc TIMESTAMP, fecha_llegada_correc TIMESTAMP)',
            'CREATE TABLE emergencia (id_mantenimiento INTEGER, observacion_tecnico TEXT, descripcion_reclamo TEXT, id_estado_llamada INTEGER, fecha_llamada TIMESTAMP, fecha_llegada TIMESTAMP, fecha_salida TIMESTAMP, fecha_solucion TIMESTAMP)',
            'CREATE TABLE estado_mantenimiento (id_estado_mantenimiento INTEGER, estado TEXT, eliminado BOOLEAN, es_preventivo BOOLEAN, es_correctivo BOOLEAN, es_llamada BOOLEAN)',
        ]:
            connection.execute(text(ddl))
        connection.execute(text("""
            INSERT INTO mantenimiento VALUES
            (1, 81, 901, 'A', 'PREVENTIVO', 'Ana', 'Luis', '2026-10-10 10:00:00', '2026-11-01 10:00:00', 1),
            (2, 82, NULL, 'A', 'CORRECTIVO', NULL, 'Rosa', '2026-11-15 10:00:00', '2026-09-01 10:00:00', 2),
            (3, 83, 903, 'A', 'EMERGENCIA', 'Eva', 'Juan', NULL, '2026-11-16 10:00:00', NULL),
            (4, 84, 904, 'B', 'PREVENTIVO', 'Ajeno', 'Ajeno', NULL, '2026-11-16 10:00:00', 1),
            (5, 85, 905, 'A', 'PREVENTIVO', 'Pendiente', 'Pendiente', NULL, '2026-11-20 10:00:00', 3)
        """))
        connection.execute(text("INSERT INTO mantenimiento_preventivo VALUES (1, 'Inspección mensual', 'Mensual', NULL, NULL)"))
        connection.execute(text("INSERT INTO mantenimiento_correctivo VALUES (2, 'Cambio de cable', NULL, '2026-11-15 10:00:00', NULL)"))
        connection.execute(text("INSERT INTO emergencia VALUES (3, NULL, 'Equipo detenido', NULL, '2026-11-16 10:00:00', NULL, NULL, NULL)"))
        connection.execute(text("INSERT INTO estado_mantenimiento VALUES (1, 'Completo', false, true, false, false), (2, 'Regularizar firma', false, false, true, false), (3, 'Pendiente', false, true, false, false)"))
    monkeypatch.setattr(maquina_service.acceso_service, 'current_role', lambda *_: 'superadmin')
    with Session(engine) as db:
        row = Maquina(id_maquina=10, unidad='A', id_local=1, edad=12.5, anio_instalacion=2014)
        db.add_all([row, Maquina(id_maquina=20, unidad='B', id_local=2)])
        db.commit()
        detail = maquina_service.get_machine(db, object(), row.id)
        assert detail.edad == 12.5
        assert detail.anio_instalacion == 2014
        assert [item.numero_registro for item in detail.historial] == [85, 83, 82, 81]
        assert [item.detalle for item in detail.historial[1:]] == ['Equipo detenido', 'Cambio de cable', 'Inspección mensual']
        assert detail.historial[1].nro_tarea_of == 903
        assert detail.historial[2].nro_tarea_of is None
        assert detail.historial[2].estado == 'Regularizar firma'
        assert detail.estado_maquina == 'Parado'
        assert detail.ultimo_mantenimiento == datetime.fromisoformat('2026-11-15T10:00:00')
        assert detail.supervisor == 'Rosa'
        assert detail.tecnico is None  # Nunca mezclar responsables de servicios distintos.
        from tests.portal_http import portal_client
        from src.controllers.dependencies import get_connection, get_user
        app.dependency_overrides[get_connection] = lambda: db
        app.dependency_overrides[get_user] = lambda: object()
        try:
            with portal_client(app) as client:
                response = client.get(f'/api/v1/machines/{row.id}')
            assert response.status_code == 200
            assert response.json()['historial'][2]['numero_registro'] == 82
            assert response.json()['ultimo_mantenimiento'] == '2026-11-15T10:00:00'
        finally:
            app.dependency_overrides.clear()
        db.execute(text("UPDATE emergencia SET fecha_llegada='2026-11-16 11:00:00', fecha_solucion='2026-11-16 12:00:00'"))
        db.execute(text("""
            INSERT INTO mantenimiento VALUES
            (6, 86, 906, 'A', 'EMERGENCIA', NULL, NULL, NULL, '2026-11-10 10:00:00', NULL)
        """))
        db.execute(text("INSERT INTO emergencia VALUES (6, NULL, 'Pendiente antiguo', NULL, '2026-11-10 10:00:00', NULL, NULL, NULL)"))
        resolved = maquina_service.get_machine(db, object(), row.id)
        assert resolved.estado_maquina == row.estado_maquina
        assert resolved.ultimo_mantenimiento == datetime.fromisoformat('2026-11-16T12:00:00')
        assert (resolved.tecnico, resolved.supervisor) == ('Eva', 'Juan')
        db.execute(text("INSERT INTO estado_mantenimiento VALUES (4, 'Operativo', false, false, false, true)"))
        db.execute(text("UPDATE emergencia SET id_estado_llamada=4, fecha_llegada=NULL, fecha_solucion=NULL WHERE id_mantenimiento=3"))
        assert maquina_service.get_machine(db, object(), row.id).estado_maquina == row.estado_maquina
        monkeypatch.setattr(maquina_service.acceso_service, 'current_role', lambda *_: 'cliente')
        monkeypatch.setattr(maquina_service.acceso_service, 'authorized_locations', lambda *_: [])
        import pytest
        from src.errors import AppError
        with pytest.raises(AppError):
            maquina_service.get_machine(db, object(), row.id)


def test_machine_detail_without_services(monkeypatch):
    from types import SimpleNamespace
    from src.services import maquina_service
    row = SimpleNamespace(id=1, id_maquina=1, unidad='A', id_local=1)
    monkeypatch.setattr(maquina_service, 'list_machines', lambda *_: [row])
    monkeypatch.setattr(maquina_service.maquina_repository, 'list_history', lambda *_: [], raising=False)
    detail = maquina_service.get_machine(None, None, 1)
    assert detail.historial == []
    assert detail.tecnico is None
    assert detail.supervisor is None
    assert detail.ultimo_mantenimiento is None


def test_machine_put_updates_existing_record(portal, engine):
    from sqlalchemy.orm import Session
    from src.models.clientes import Cliente, Local
    from src.models.maquina import Maquina
    client, password = portal
    with Session(engine) as db:
        db.add(Cliente(id_cliente='machine-client', numero_documento='123', razon_social='Cliente'))
        db.flush()
        local = Local(id_cliente='machine-client', nombre='Sede', tipo_local='sede')
        db.add(local)
        db.flush()
        machine = Maquina(id_maquina=2726, unidad='67NE3480', id_local=local.id_local, edad=13.85)
        db.add(machine)
        db.commit()
        machine_id, local_id = machine.id, local.id_local
    login = client.post('/api/v1/auth/login', json={'nombre_usuario': 'admin@test.local', 'contrasena': password})
    from tests.portal_http import cookie_header
    assert login.status_code == 200, login.text
    headers = cookie_header(login)
    payload = {'id_maquina': 2726, 'unidad': '67NE3480', 'id_local': local_id, 'edad': 13.85, 'alias': 'Ascensor 04'}
    response = client.put(f'/api/v1/machines/{machine_id}', json=payload, headers=headers)
    assert response.status_code == 200 and response.json()['alias'] == 'Ascensor 04'
