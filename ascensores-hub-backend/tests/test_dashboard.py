from types import SimpleNamespace

from tests.portal_http import portal_client
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.controllers.dependencies import get_connection, get_user
from src.config.settings import ROOT
from src.main import app
from scripts.migrate import migrate
from src.repositories.maquina_repository import list_history
from test_preventivos import _seed


def test_dashboard_uses_the_permission_for_each_view(engine):
    _seed(engine)
    with engine.begin() as db:
        db.execute(text("""
            INSERT INTO vista (id_vista, codigo, nombre)
                VALUES (1, 'emergencias', 'Emergencias'), (2, 'resumen', 'Resumen');
            INSERT INTO rol (id_rol, codigo, nombre) VALUES (1, 'cliente', 'Cliente');
            INSERT INTO usuario (id_usuario, id_rol, emisor_identidad, sujeto_identidad,
                nombre_usuario, nombre_completo, estado) VALUES ('actor', 1, 'ext', 'actor', 'actor', 'Actor', 'activo');
            INSERT INTO usuario_cliente (id_usuario_cliente, id_usuario, id_cliente, tipo_acceso)
                VALUES ('assignment', 'actor', 1, 'parcial');
            INSERT INTO acceso_vista (id_acceso_vista, id_usuario_cliente, id_local, id_vista)
                VALUES ('emergency', 'assignment', 11, 1), ('overview', 'assignment', 22, 2);
            INSERT INTO tipo_reclamo (id_tipo_reclamo, codigo, reclamo) VALUES (101, 'R', 'Reclamo R'), (102, 'O', 'Reclamo O');
            INSERT INTO estado_mantenimiento (id_estado_mantenimiento, estado, es_llamada, es_preventivo, es_correctivo)
                VALUES (23, 'Rechazado', true, true, true), (24, 'Completado', false, true, true);
            UPDATE mantenimiento SET id_estado_mantenimiento = 24 WHERE id_mantenimiento = 4;
            INSERT INTO mantenimiento (id_mantenimiento, tipo_registro, id_origen, numero_registro, nro_tarea_of, unidad, fecha_creacion, id_estado_mantenimiento)
                VALUES (10, 'EMERGENCIA', 10, 100, 9100, 'U1', now(), 23),
                       (11, 'EMERGENCIA', 11, 110, 9110, 'U2', now(), NULL),
                       (12, 'EMERGENCIA', 12, 120, NULL, 'U1', now(), NULL);
            INSERT INTO emergencia (id_mantenimiento, fecha_llamada, fecha_llegada, id_tipo_reclamo, tipo_reclamo_final)
                VALUES (10, '2026-11-01T07:00:00Z', '2026-11-01T07:30:00Z', 101, NULL),
                       (11, '2026-11-01T04:59:00Z', NULL, 101, 'O'),
                       (12, '2026-10-01T07:00:00Z', NULL, 101, 'O')
        """))
    migrate(engine=engine)
    with engine.begin() as connection:
        connection.execute(text("UPDATE emergencia SET id_estado_llamada = 23 WHERE id_mantenimiento = 12"))
        connection.execute(text("DROP VIEW vw_resumen"))
    migrate(engine=engine)
    with Session(engine) as db:
        history = {row['id_mantenimiento']: row['estado'] for row in list_history(db, 'U1', 11)}
        assert history[12] == 'Rechazado'
        app.dependency_overrides[get_connection] = lambda: db
        app.dependency_overrides[get_user] = lambda: SimpleNamespace(id_usuario='actor', codigo_rol='cliente')
        try:
            with portal_client(app) as client:
                page = client.get('/api/v1/emergencies/page', params={'limit': 1, 'anios': 2026, 'meses': 11})
                october = client.get('/api/v1/emergencies/page', params={'anios': 2026, 'meses': 10})
                metrics = client.get('/api/v1/emergencies/summary', params={'dias': 2, 'meses': 11})
                emergency_dashboard = client.get('/api/v1/emergencies/dashboard', params={'anios': 2026, 'meses': 11})
                monthly_metrics = client.get('/api/v1/emergencies/summary', params={'anios': 2026, 'meses': 11})
                metadata = client.get('/api/v1/filters', params={'view': 'emergencias'})
                overview = client.get('/api/v1/overview', params={'periodo': '2026-11'})
                blocked = client.get('/api/v1/overview', params={'periodo': '2026-11', 'local_ids': 11})
                combined = client.get('/api/v1/overview', params={'periodo': '2026-11', 'incluir_filtros': True})
        finally:
            app.dependency_overrides.clear()
    assert page.status_code == metadata.status_code == overview.status_code == blocked.status_code == 200
    assert metrics.status_code == 200
    assert metrics.json()['totals']['received'] == 0
    assert metrics.json()['daily'] == [{'day': 1, 'count': 1}]
    assert page.json()['total'] == 1
    assert page.json()['items'][0]['id_local'] == 11
    assert page.json()['items'][0]['minutos'] == 30
    assert page.json()['items'][0]['ticket'] == '9100'
    assert page.json()['items'][0]['tipo_reclamo_final'] == 'R'
    assert page.json()['items'][0]['estado_catalogo'] == 'Rechazado'
    assert october.json()['items'][0]['tipo_reclamo_final'] == 'O'
    assert october.json()['items'][0]['id_estado_llamada'] == 23
    assert october.json()['items'][0]['estado_catalogo'] == 'Rechazado'
    assert page.json()['items'][0]['permite_exportar'] is False
    assert emergency_dashboard.status_code == monthly_metrics.status_code == 200
    emergency_data = emergency_dashboard.json()
    assert emergency_data['cliente_id'] == 1
    assert emergency_data['pagina']['items'] == page.json()['items']
    assert emergency_data['filtros'] == metadata.json()
    assert emergency_data['metricas'] == monthly_metrics.json()
    assert [row['id_local'] for row in metadata.json()['locaciones']] == [11]
    assert 2026 in metadata.json()['anios']
    assert metadata.json()['estados'] == ['Rechazado']
    assert metadata.json()['meses'] == list(range(1, 13))
    assert overview.json()['llamadas']['total'] == 0
    assert overview.json()['evolucion'] == [{'periodo': '2026-10', 'total': 1}]
    assert overview.json()['preventivos'] == {'total': 1, 'completados': 1}
    assert blocked.json()['preventivos']['total'] == 0
    assert combined.status_code == 200
    combined_data = combined.json()
    assert combined_data.pop('cliente_id') == 1
    filters = combined_data.pop('filtros')
    assert [row['id'] for row in filters['clientes']] == [1]
    assert [row['id_local'] for row in filters['locaciones']] == [22]
    assert combined_data == overview.json()


def test_openapi_exposes_paged_maintenance_contracts():
    paths = app.openapi()['paths']
    for route, record, summary in (
        ('preventive_maintenance', 'PreventiveRecord', 'PreventiveSummary'),
        ('corrective_maintenance', 'CorrectiveRecord', 'CorrectiveSummary'),
    ):
        for endpoint, expected in (('page', f'Page_{record}_'), ('summary', summary)):
            operation = paths[f'/api/v1/{route}/{endpoint}']['get']
            schema = operation['responses']['200']['content']['application/json']['schema']
            assert schema['$ref'] == f'#/components/schemas/{expected}'
    params = paths['/api/v1/preventive_maintenance/page']['get']['parameters']
    assert {'numero_registro', 'nro_tarea'} <= {p['name'] for p in params}


def test_maintenance_wire_fields_match_typescript():
    import re
    import pytest

    api = ROOT.parent / 'ascensores-hub-frontend' / 'src' / 'api'
    if not api.is_dir():
        pytest.skip('The frontend checkout is needed for the cross-layer contract.')
    schemas = app.openapi()['components']['schemas']
    for name, filename in (
        ('PreventiveRecord', 'portalRepository.ts'), ('PreventiveSummary', 'portalRepository.ts'),
        ('CorrectiveRecord', 'correctiveContracts.ts'), ('CorrectiveSummary', 'correctiveContracts.ts'),
    ):
        source = (api / filename).read_text(encoding='utf-8-sig')
        interface = re.search(rf'^export interface {name} \{{\n(.*?)^\}}', source, re.M | re.S)
        fields = set(re.findall(r'^  (\w+)\??:', interface.group(1), re.M))
        assert fields == set(schemas[name]['properties'])
    source = (api / 'portalRepository.ts').read_text(encoding='utf-8-sig')
    page = re.search(r'^export interface Page<T> \{\n(.*?)^\}', source, re.M | re.S)
    fields = set(re.findall(r'^  (\w+):', page.group(1), re.M))
    assert fields == set(schemas['Page_PreventiveRecord_']['properties'])
    assert fields == set(schemas['Page_CorrectiveRecord_']['properties'])
