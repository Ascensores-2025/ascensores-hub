from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from src.main import app
from src.models.activity import legacy_cliente, maquina
from src.models.security import Cliente, Local, Rol, Usuario, UsuarioCliente
from src.core.passwords import passwords
from tests.legacy_support import create_legacy_tables
from tests.portal_http import cookie_header


def add_machine(db, identifier, client_id, locacion):
    db.execute(insert(maquina).values(
        id=identifier, codigo=identifier.upper(), nombre=f"Ascensor {identifier}",
        marca="Marca", modelo="Modelo", tecnico="Tecnico", supervisor=None,
        fecha_instalacion=None, capacidad_kg=630, capacidad_personas=8,
        categoria="Pasajeros", locacion=locacion, id_cliente=client_id,
        estado="Operativo", fecha_inicio_inoperatividad=None,
        ultimo_mantenimiento=date(2026, 1, 1),
    ))


def test_legacy_activity_is_filtered_by_normalized_client_and_local_pairs(portal, engine):
    client, password = portal
    create_legacy_tables(engine)
    admin_headers = login(client, "admin@test.local", password)
    with Session(engine) as db:
        client_role = db.scalar(select(Rol).where(Rol.codigo == "cliente"))
        db.execute(insert(legacy_cliente), [
            {"id": "legacy-a", "nombre": "A", "ruc": "A", "locaciones": ["Centro"], "activo": True},
            {"id": "legacy-b", "nombre": "B", "ruc": "B", "locaciones": ["Centro"], "activo": True},
            {"id": "unmapped-client", "nombre": "Unmapped", "ruc": "U", "locaciones": [], "activo": True},
        ])
        client_a = Cliente(id_cliente="legacy-a", numero_documento="FA", razon_social="Cliente A", estado="ACTIVO")
        db.add_all([
            client_a,
            Cliente(id_cliente="legacy-b", numero_documento="FB", razon_social="Cliente B", estado="ACTIVO"),
            Local(id_cliente="legacy-a", nombre="Centro", tipo_local="sede"),
            Local(id_cliente="legacy-b", nombre="Centro", tipo_local="sede"),
        ])
        user = Usuario(
            id_usuario="customer-user", id_rol=client_role.id_rol,
            emisor_identidad="local", sujeto_identidad="customer-user",
            nombre_usuario="customer@test.local", nombre_completo="Customer",
            correo="customer@test.local", estado="activo",
            contrasena_hash=passwords.hash(password),
        )
        db.add(user)
        db.flush()
        db.add(UsuarioCliente(
            id_usuario_cliente="customer-assignment", id_usuario=user.id_usuario,
            id_cliente=client_a.id, tipo_acceso="completo",
        ))
        add_machine(db, "machine-a", "legacy-a", "Centro")
        add_machine(db, "machine-b", "legacy-b", "Centro")
        add_machine(db, "machine-unresolved", "unmapped-client", "Unknown")
        db.commit()

    admin_rows = client.get("/api/v1/elevators", headers=admin_headers)
    assert admin_rows.status_code == 200, admin_rows.text
    assert {row["id"] for row in admin_rows.json()} == {"machine-a", "machine-b", "machine-unresolved"}
    customer_headers = login(client, "customer@test.local", password, code="legacy-a")
    customer_rows = client.get("/api/v1/elevators", headers=customer_headers)
    assert customer_rows.status_code == 200, customer_rows.text
    assert {row["id"] for row in customer_rows.json()} == {"machine-a"}


def test_duplicate_local_names_within_client_fail_closed_for_customer(portal, engine):
    client, password = portal
    create_legacy_tables(engine)
    admin_headers = login(client, "admin@test.local", password)
    with Session(engine) as db:
        client_role = db.scalar(select(Rol).where(Rol.codigo == "cliente"))
        db.execute(insert(legacy_cliente).values(
            id="legacy-dup", nombre="Duplicate", ruc="D", locaciones=["Repeated"], activo=True,
        ))
        owner = Cliente(id_cliente="legacy-dup", numero_documento="FD", razon_social="Duplicate Client", estado="ACTIVO")
        db.add(owner)
        db.add_all([
            Local(id_cliente="legacy-dup", nombre="Repeated", tipo_local="sede"),
            Local(id_cliente="legacy-dup", nombre="Repeated", tipo_local="agencia"),
        ])
        user = Usuario(
            id_usuario="duplicate-user", id_rol=client_role.id_rol,
            emisor_identidad="local", sujeto_identidad="duplicate-user",
            nombre_usuario="duplicate-user", nombre_completo="Duplicate User",
            correo="duplicate-user@example.invalid", estado="activo",
            contrasena_hash=passwords.hash(password),
        )
        db.add(user)
        db.flush()
        db.add(UsuarioCliente(
            id_usuario_cliente="duplicate-assignment", id_usuario=user.id_usuario,
            id_cliente=owner.id, tipo_acceso="completo",
        ))
        add_machine(db, "machine-ambiguous", "legacy-dup", "Repeated")
        db.commit()

    admin_rows = client.get("/api/v1/elevators", headers=admin_headers)
    assert admin_rows.status_code == 200, admin_rows.text
    assert "machine-ambiguous" in {row["id"] for row in admin_rows.json()}
    customer_headers = login(client, "duplicate-user", password, code="legacy-dup")
    customer_rows = client.get("/api/v1/elevators", headers=customer_headers)
    assert customer_rows.status_code == 200, customer_rows.text
    assert "machine-ambiguous" not in {row["id"] for row in customer_rows.json()}


def login(client: TestClient, username: str, password: str, code: str = ""):
    response = client.post("/api/v1/auth/login", json={
        "nombre_usuario": username, "contrasena": password, "codigo_cliente": code,
    })
    assert response.status_code == 200, response.text
    return cookie_header(response)
