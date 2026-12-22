import pytest
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from scripts.migrate import migrate, run_sql, versions
from src.config.settings import ROOT
from src.models.clientes import Cliente, Local
from tests.portal_http import cookie_header


DETAILS = {
    "edificio": "Torre Central", "direccion": "Av. Lima 123",
    "distrito": "Miraflores", "provincia": "Lima", "departamento": "Lima",
    "vendedor": "Ana", "supervisor": "Luis", "pisos": 12,
}


def test_local_fields_round_trip_through_create_update_and_list(portal, engine):
    client, password = portal
    with Session(engine) as db:
        owner = Cliente(id_cliente="local-test", numero_documento="123", razon_social="Cliente")
        db.add(owner)
        db.commit()
        owner_id = owner.id_cliente
    login = client.post("/api/v1/auth/login", json={
        "nombre_usuario": "admin@test.local", "contrasena": password,
    })
    assert login.status_code == 200, login.text
    headers = cookie_header(login)
    payload = {"id_cliente": owner_id, "nombre": "Sede", "tipo_local": "oficina",
               "eliminado": False, **DETAILS}
    created = client.post("/api/v1/locals", headers=headers, json=payload)
    assert created.status_code == 201, created.text
    local_id = created.json()["id_local"]
    assert created.json() == {"id_local": local_id, **payload}
    payload.update(pisos=15, supervisor="Maria", edificio=None)
    saved = client.put(f"/api/v1/locals/{local_id}", headers=headers,
                       json={"id_local": local_id, **payload})
    assert saved.status_code == 200, saved.text
    assert saved.json() == {"id_local": local_id, **payload}
    listed = client.get("/api/v1/locals", headers=headers, params={"client_id": owner_id})
    assert listed.status_code == 200, listed.text
    assert listed.json() == [{"id_local": local_id, **payload}]
    with Session(engine) as db:
        row = db.get(Local, local_id)
        assert row.pisos == 15 and row.supervisor == "Maria" and row.edificio is None
    minimal = client.post("/api/v1/locals", headers=headers, json={
        "id_cliente": owner_id, "nombre": "Otra sede", "tipo_local": "oficina",
    })
    assert minimal.status_code == 201, minimal.text
    assert all(minimal.json()[field] is None for field in DETAILS)


@pytest.mark.parametrize("tracked", [True, False])
def test_upgrade_adds_local_details_without_losing_existing_rows(empty_engine, tracked):
    engine = empty_engine
    if tracked:
        migrate(engine=engine)
    with engine.begin() as conn:
        if tracked:
            conn.exec_driver_sql("DROP VIEW vw_resumen; DROP VIEW vw_correctivos")
        else:
            # An original installation may predate the migration tracker.
            for file in sorted((ROOT / "migrations").glob("*.sql"))[:15]:
                run_sql(conn, file)
        conn.execute(text("INSERT INTO cliente (id_cliente, numero_documento, razon_social) "
                          "VALUES ('upgrade', '123', 'Cliente')"))
        local_id = conn.scalar(text("INSERT INTO local (id_cliente, nombre, tipo_local) "
                                    "VALUES ('upgrade', 'Sede antigua', 'oficina') RETURNING id_local"))
        for field in DETAILS:
            conn.exec_driver_sql(f'ALTER TABLE local DROP COLUMN IF EXISTS "{field}"')
        if tracked:
            conn.execute(versions.delete().where(versions.c.version == "016_local_campos.sql"))
    migrate(engine=engine)
    migrate(engine=engine)
    columns = {column["name"]: column for column in inspect(engine).get_columns("local")}
    assert set(DETAILS) <= columns.keys()
    assert all(columns[field]["comment"] for field in DETAILS)
    with Session(engine) as db:
        row = db.get(Local, local_id)
        assert row.nombre == "Sede antigua" and row.id_cliente == "upgrade"
        assert all(getattr(row, field) is None for field in DETAILS)
