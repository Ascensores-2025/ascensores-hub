from types import SimpleNamespace

import pytest

from src.core import error_codes as errors
from src.errors import AppError


def test_download_routes_are_registered():
    from src.main import app

    paths = app.openapi()["paths"]
    assert "post" in paths["/api/v1/exports/{dataset}"]
    assert "get" in paths["/api/v1/exports/{dataset}/{record_id}/certificate"]
    assert "get" in paths["/api/v1/exports/{dataset}/tareas/{nro_tarea_of}/certificate"]
    assert "get" in paths["/api/v1/exports/machines/{machine_id}/history"]


def test_export_rejects_incomplete_or_mixed_selection():
    from src.services.exportacion_service import require_export_rows

    rows = [{"record_id": 10, "id_local": 1}, {"record_id": 11, "id_local": 2}]
    scope = SimpleNamespace(exportable={1})
    with pytest.raises(AppError) as denied:
        require_export_rows(rows, scope, {10, 11})
    assert denied.value.definition == errors.ACCESS_DENIED
    with pytest.raises(AppError):
        require_export_rows(rows[:1], scope, {10, 11})
    assert require_export_rows(rows[:1], scope, {10}) == rows[:1]


def test_export_files_are_real_documents_and_spreadsheet_text_stays_text():
    from io import BytesIO
    from openpyxl import load_workbook
    from src.services.exportacion_service import render_document

    rows = [["=1+1", "Inspección"]]
    csv = render_document("csv", "Informe", ["Valor", "Descripción"], rows)
    assert "'=1+1" in csv.decode("utf-8-sig")
    excel = render_document("xlsx", "Informe", ["Valor", "Descripción"], rows)
    cell = load_workbook(BytesIO(excel)).active["A2"]
    assert cell.data_type == "s" and cell.value == "=1+1"
    assert render_document("pdf", "Informe", ["Valor", "Descripción"], rows).startswith(b"%PDF-")


def test_machine_history_only_returns_activities_for_permitted_views(monkeypatch):
    from datetime import datetime
    from src.models.maquina import Maquina
    from src.services import maquina_service

    machine = Maquina(id=1, id_maquina=1, id_local=7, unidad="EQ1", eliminado=False)
    row = {"id_mantenimiento": 1, "numero_registro": 1, "fecha": datetime(2026, 12, 3), "detalle": "Servicio"}
    monkeypatch.setattr(maquina_service, "list_machines", lambda *_: [machine])
    monkeypatch.setattr(maquina_service.acceso_service, "current_role", lambda *_: "cliente")
    monkeypatch.setattr(maquina_service.acceso_service, "authorized_locations",
                        lambda db, user, view: [SimpleNamespace(id_local=7)] if view == "preventivos" else [])
    monkeypatch.setattr(maquina_service.maquina_repository, "list_history",
                        lambda *_: [dict(row, tipo="Preventivo"), dict(row, tipo="Correctivo")])
    result = maquina_service.get_machine(object(), object(), 1)
    assert [entry.tipo for entry in result.historial] == ["Preventivo"]


def test_contracts_require_machine_view_in_the_specific_location(portal, engine):
    from sqlalchemy.orm import Session
    from src.services import contrato_service

    seed_exports(engine)
    with Session(engine) as db:
        user = SimpleNamespace(id_usuario="exports-user", codigo_rol="cliente")
        assert [contract.unidad for contract in contrato_service.list_contracts(db, user)] == ["U1"]


_partial_client_sql = """
INSERT INTO usuario (id_usuario, id_rol, nombre_usuario, nombre_completo, emisor_identidad, sujeto_identidad, contrasena_hash, estado)
SELECT 'exports-user', id_rol, 'exports@test.local', 'Operador de prueba', 'local', 'exports-user',
       :password_hash, 'activo' FROM rol WHERE codigo = 'cliente';
INSERT INTO usuario_cliente (id_usuario_cliente, id_usuario, id_cliente, tipo_acceso, permite_exportar)
VALUES ('exports-assignment', 'exports-user', 1, 'parcial', false);
INSERT INTO acceso_vista (id_acceso_vista, id_usuario_cliente, id_local, id_vista, permite_exportar)
SELECT 'grant-' || codigo, 'exports-assignment', 11, id_vista, true FROM vista WHERE codigo IN ('preventivos', 'maquinas');
INSERT INTO acceso_vista (id_acceso_vista, id_usuario_cliente, id_local, id_vista, permite_exportar)
SELECT 'grant-north', 'exports-assignment', 22, id_vista, false FROM vista WHERE codigo = 'preventivos';
"""


def seed_exports(engine):
    from sqlalchemy import text
    from src.core.passwords import passwords
    from test_preventivos import _seed

    _seed(engine)
    with engine.begin() as connection:
        commands = _partial_client_sql.strip().rstrip(';').split(';')
        connection.execute(text(commands[0]), {"password_hash": passwords.hash("Exports-local-password-42")})
        for command in commands[1:]:
            connection.execute(text(command))


def test_http_downloads_authorize_before_returning_any_file(portal, engine, monkeypatch):
    from src.services import certificados_service

    consultas = []

    def leer_certificado(numero):
        consultas.append(numero)
        return b"%PDF- original SISMAN"

    monkeypatch.setattr(certificados_service, "leer_certificado", leer_certificado)
    client, _ = portal
    seed_exports(engine)
    login = client.post("/api/v1/auth/login", json={
        "nombre_usuario": "exports@test.local", "contrasena": "Exports-local-password-42", "codigo_cliente": "CLI-1",
    })
    assert login.status_code == 200
    base = "/api/v1/exports"
    assert client.get(f"{base}/preventivos/1/certificate").content == b"%PDF- original SISMAN"
    assert client.get(f"{base}/preventivos/4/certificate").status_code == 403
    assert consultas == ["901"]
    result = client.post(f"{base}/preventivos?formato=xlsx", json={"ids": [1, 4]})
    assert result.status_code == 403 and "Content-Disposition" not in result.headers
    assert client.get(f"{base}/preventivos/report?formato=csv").status_code == 403
    allowed = client.get(f"{base}/preventivos/report?formato=csv&local_ids=11")
    assert allowed.status_code == 200 and "Sede Central" in allowed.text and "Sede Norte" not in allowed.text
    assert allowed.headers["Cache-Control"] == "no-store"
    assert client.get(f"{base}/machines/101/history").status_code == 200
    assert client.get(f"{base}/machines/202/history").status_code == 403


def test_ambiguous_legacy_unit_never_attributed_to_the_latest_location(portal, engine):
    from sqlalchemy import text

    client, _ = portal
    seed_exports(engine)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO maquina (id, id_maquina, unidad, id_local) VALUES (301, 3001, 'U1', 22)"))
    login = client.post("/api/v1/auth/login", json={
        "nombre_usuario": "exports@test.local", "contrasena": "Exports-local-password-42", "codigo_cliente": "CLI-1",
    })
    assert login.status_code == 200
    result = client.get("/api/v1/preventive_maintenance/page")
    assert result.status_code == 200
    assert [row["id_mantenimiento"] for row in result.json()["items"]] == [4]
    assert client.get("/api/v1/exports/preventivos/1/certificate").status_code == 403


def test_certificates_use_task_number_and_location_permissions(portal, engine, monkeypatch):
    from io import BytesIO
    from unittest.mock import Mock

    from sqlalchemy import text

    from src.services import certificados_service

    client, _ = portal
    seed_exports(engine)
    with engine.begin() as connection:
        connection.execute(text("""
            INSERT INTO acceso_vista (id_acceso_vista, id_usuario_cliente, id_local, id_vista, permite_exportar)
            SELECT 'grant-' || codigo, 'exports-assignment', 11, id_vista, true
            FROM vista WHERE codigo IN ('emergencias', 'correctivos')
        """))
        connection.execute(text("""
            INSERT INTO mantenimiento (id_mantenimiento, tipo_registro, id_origen, numero_registro,
                                       nro_tarea_of, unidad, id_contrato, fecha_creacion)
            VALUES (10870, 'PREVENTIVO', 10, 110, 581452, 'U1', 'CT-1', now()),
                   (10879, 'EMERGENCIA', 1, 101, 581844, 'U1', 'CT-1', now()),
                   (10880, 'EMERGENCIA', 2, 102, 581845, 'U2', 'CT-1', now()),
                   (11149, 'CORRECTIVO', 1, 201, 582387, 'U1', 'CT-1', now()),
                   (11150, 'CORRECTIVO', 2, 202, 582388, 'U2', 'CT-1', now())
        """))
        connection.execute(text("INSERT INTO mantenimiento_preventivo (id_mantenimiento, tipo_mantenimiento) VALUES (10870, 'Mensual')"))
        connection.execute(text("INSERT INTO mantenimiento_correctivo (id_mantenimiento, trabajo) VALUES (11149, 'Ajuste'), (11150, 'Ajuste')"))
        connection.execute(text("""
            INSERT INTO emergencia (id_mantenimiento, fecha_llamada) VALUES (10879, now()), (10880, now())
        """))

    pdf = b"%PDF- original SISMAN"
    s3 = Mock()
    s3.get_object.side_effect = lambda **_: {"Body": BytesIO(pdf)}
    monkeypatch.setattr(certificados_service, "cliente_s3", lambda _: s3)
    monkeypatch.setenv("CERTIFICADOS_S3_BUCKET", "test-bucket")
    monkeypatch.setenv("CERTIFICADOS_S3_PREFIX", "certificados/bcp")

    assert client.post("/api/v1/auth/login", json={
        "nombre_usuario": "exports@test.local", "contrasena": "Exports-local-password-42", "codigo_cliente": "CLI-1",
    }).status_code == 200
    base = "/api/v1/exports"
    for dataset, task, internal_id, forbidden_task in (
        ("preventivos", 581452, 10870, 904),
        ("correctivos", 582387, 11149, 582388),
        ("emergencias", 581844, 10879, 581845),
    ):
        result = client.get(f"{base}/{dataset}/tareas/{task}/certificate")
        assert result.status_code == 200 and result.content == pdf
        assert f"certificado-{dataset}-{task}.pdf" in result.headers["Content-Disposition"]
        s3.get_object.assert_called_once_with(Bucket="test-bucket", Key=f"certificados/bcp/{task}.pdf")
        assert client.get(f"{base}/{dataset}/tareas/{internal_id}/certificate").status_code == 403
        assert client.get(f"{base}/{dataset}/tareas/{forbidden_task}/certificate").status_code == 403
        assert s3.get_object.call_count == 1
        s3.get_object.reset_mock()

    with engine.begin() as connection:
        connection.execute(text("UPDATE mantenimiento SET nro_tarea_of = 581844 WHERE id_mantenimiento = 10880"))
    assert client.get(f"{base}/emergencias/tareas/581844/certificate").status_code == 404
    s3.get_object.assert_not_called()
