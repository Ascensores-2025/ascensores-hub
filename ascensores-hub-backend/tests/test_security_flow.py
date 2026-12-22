from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from src.core.passwords import passwords
from src.models.security import AuditLogs, Cliente, Local, Rol, Sesion, Usuario, Vista
from tests.portal_http import cookie_header

API = "/api/v1"


def login(client, password, username="admin@test.local", code=""):
    response = client.post(API + "/auth/login", json={"nombre_usuario": username, "contrasena": password,
                                                        "codigo_cliente": code})
    assert response.status_code == 200, response.text
    return cookie_header(response)


@pytest.fixture
def provision(portal, engine):
    client, password = portal
    admin = login(client, password)

    def put(path, payload):
        response = client.put(API + path, headers=admin, json=payload)
        assert response.status_code == 200, response.text
        return response.json()

    with Session(engine, expire_on_commit=False) as db:
        clients = [Cliente(id_cliente=code, numero_documento=code, razon_social=code, estado="ACTIVO")
                   for code in ("a", "b")]
        db.add_all(clients)
        db.flush()
        locations = [Local(id_cliente=owner.id_cliente, nombre="Centro", tipo_local="sede") for owner in clients]
        db.add_all(locations)
        role = db.scalar(select(Rol).where(Rol.codigo == "cliente"))
        view = db.scalar(select(Vista).where(Vista.codigo == "maquinas"))
        db.add(Usuario(id_usuario="customer", id_rol=role.id_rol, nombre_usuario="customer", nombre_completo="Cliente",
                       correo="customer@test.local", emisor_identidad="local", sujeto_identidad="customer",
                       contrasena_hash=passwords.hash(password), estado="activo"))
        db.commit()

    assignment = client.post(API + "/user-clients", headers=admin,
                             json={"id_usuario": "customer", "id_cliente": clients[0].id, "tipo_acceso": "parcial"})
    assert assignment.status_code == 201, assignment.text
    grant = {"id_acceso_vista": "av-a", "id_usuario_cliente": assignment.json()["id_usuario_cliente"],
             "id_local": locations[0].id_local, "id_vista": view.id_vista}
    put("/view-accesses/av-a", grant)
    return admin, put, login(client, password, "customer", "a"), clients, locations, role.id_rol, grant


def test_end_to_end_local_access_and_audit(portal, engine, provision):
    client, password = portal
    admin, put, customer, clients, locations, _, grant = provision
    assert client.get(API + "/auth/session", headers=customer).json() == {
        "id_cliente": clients[0].id, "puede_administrar_portal": False, "nombre_completo": "Cliente",
    }
    assert [c["id_cliente"] for c in client.get(API + "/clients", headers=customer).json()] == ["a"]
    params = {"id_cliente": clients[0].id, "id_local": locations[0].id_local, "vista": "maquinas"}
    foreign = {"id_cliente": clients[1].id, "id_local": locations[1].id_local, "vista": "maquinas"}
    assert client.get(API + "/auth/access", headers=customer, params=params).status_code == 200
    assert client.get(API + "/auth/access", headers=customer, params={**params, "exportar": True}).status_code == 403
    assert client.get(API + "/auth/access", headers=customer, params=foreign).status_code == 403
    assert client.get(API + "/users", headers=customer).status_code == 403
    bad = client.put(API + "/view-accesses/bad", headers=admin,
                     json={**grant, "id_acceso_vista": "bad", "id_local": locations[1].id_local})
    assert bad.status_code == 422
    assignment = client.post(API + "/user-clients", headers=admin,
                             json={"id_usuario": "customer", "id_cliente": clients[1].id, "tipo_acceso": "completo"})
    assert assignment.status_code == 201, assignment.text
    assert client.get(API + "/auth/access", headers=customer, params=foreign).status_code == 200
    put("/view-accesses/av-a", {**grant, "eliminado": True})
    assert client.get(API + "/auth/access", headers=customer, params=params).status_code == 403
    assert client.delete(API + "/auth/session", headers=customer).status_code == 204
    assert client.get(API + "/auth/session", headers=customer).status_code == 401
    events = client.get(API + "/audit-logs", headers=admin)
    assert events.status_code == 200, events.text
    actions = {event["accion"] for event in events.json()["items"]}
    assert {"sesion.iniciar", "sesion.cerrar", "acceso.validar"} <= actions
    assert "contrasena" not in events.text and password not in events.text
    with Session(engine) as db:
        assert db.scalar(select(Sesion).where(Sesion.id_usuario == "customer")).fecha_revocacion is not None
        assert db.scalar(select(AuditLogs).where(AuditLogs.resultado == "denegado")) is not None


def test_polling_does_not_extend_idle_timeout(portal, engine):
    client, password = portal
    headers = login(client, password)
    with Session(engine) as db:
        original = db.scalar(select(Sesion)).fecha_ultima_actividad
    assert client.get(API + "/auth/session", headers=headers).status_code == 200
    with Session(engine) as db:
        assert db.scalar(select(Sesion)).fecha_ultima_actividad == original
        now = datetime.now(UTC)
        db.execute(update(Sesion).values(fecha_inicio=now - timedelta(minutes=30), fecha_ultima_actividad=now - timedelta(minutes=21)))
        db.commit()
    assert client.post(API + "/auth/interaction", headers=headers).status_code == 401
    with Session(engine) as db:
        assert db.scalar(select(Sesion)).motivo_revocacion == "inactividad"


def test_local_login_denials_and_http_validation_hide_secrets(portal, engine):
    client, password = portal
    response = client.post(API + "/auth/login", json={"nombre_usuario": "missing", "contrasena": password})
    assert response.status_code == 401
    invalid = client.post(API + "/auth/login", json={"nombre_usuario": "x", "contrasena": "secret" * 50})
    assert invalid.status_code == 422 and "secret" not in invalid.text
    admin = login(client, password)
    events = client.get(API + "/audit-logs", headers=admin).json()["items"]
    assert any(e["accion"] == "sesion.iniciar" and e["resultado"] == "denegado" for e in events)
    assert all("id_sesion" not in event for event in events)
    with Session(engine) as db:
        denied = db.scalar(select(AuditLogs).where(AuditLogs.accion == "sesion.iniciar", AuditLogs.resultado == "denegado"))
        assert denied is not None and denied.id_sesion is None


def test_password_change_revokes_old_session(portal, provision):
    client, password = portal
    _, put, customer, _, _, role_id, _ = provision
    new_password = "Another-local-password-42"
    put("/users/customer", {"id_usuario": "customer", "id_rol": role_id, "nombre_usuario": "customer", "nombre_completo": "Cliente", "correo": "customer@test.local", "contrasena": new_password})
    assert client.get(API + "/auth/session", headers=customer).status_code == 401
    assert login(client, new_password, "customer", "a")


def test_explicit_interaction_advances_activity_but_absolute_expiry_still_wins(portal, engine):
    client, password = portal
    headers = login(client, password)
    with Session(engine) as db:
        now = datetime.now(UTC)
        db.execute(update(Sesion).values(fecha_inicio=now - timedelta(minutes=10), fecha_ultima_actividad=now - timedelta(minutes=5)))
        db.commit()
    response = client.post(API + "/auth/interaction", headers=headers)
    assert response.status_code == 204, response.text
    with Session(engine) as db:
        session = db.scalar(select(Sesion))
        assert datetime.now(UTC) - session.fecha_ultima_actividad < timedelta(seconds=10)
        session.fecha_expiracion = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()
    assert client.get(API + "/auth/session", headers=headers).status_code == 401
    with Session(engine) as db:
        assert db.scalar(select(Sesion)).motivo_revocacion == "vencimiento"


def test_client_deactivation_revokes_session_even_after_reactivation(portal, provision):
    client, password = portal
    admin, _, customer, clients, *_ = provision
    for state in ("INACTIVO", "ACTIVO"):
        response = client.patch(API + f"/clients/{clients[0].id}", headers=admin, json={"estado": state})
        assert response.status_code == 200, response.text
    assert client.get(API + "/auth/session", headers=customer).status_code == 401


def test_request_correlation_and_user_response_do_not_expose_password_hash(portal, provision):
    client, password = portal
    admin, _, _, clients, *_ = provision
    record_id = clients[0].id
    response = client.put(API + f"/clients/{record_id}", headers=admin,
                          json={"id": record_id, "id_cliente": "a", "numero_documento": "a",
                                "razon_social": "Actualizado", "estado": "ACTIVO"})
    assert response.status_code == 200, response.text
    correlation = response.headers["X-Correlation-ID"]
    logs = client.get(API + "/audit-logs", headers=admin).json()["items"]
    assert any(event["id_correlacion"] == correlation and event["entidad"] == "cliente" for event in logs)
    users = client.get(API + "/users", headers=admin)
    assert "contrasena_hash" not in users.text and "$argon2" not in users.text
    assert users.headers["Cache-Control"] == "no-store"


def test_server_populates_audit_actors_for_create_update_and_soft_delete(portal, engine):
    client, password = portal
    admin = login(client, password)
    with Session(engine) as db:
        actor = db.scalar(select(Usuario.id_usuario).where(Usuario.nombre_usuario == "admin@test.local"))
    body = {"id": 123, "id_cliente": "audited", "numero_documento": "AUDIT-1", "razon_social": "Auditado"}
    created = client.put(API + "/clients/123", headers=admin, json=body)
    assert created.status_code == 200, created.text
    first = created.json()
    assert first["eliminado"] is False
    assert first["id_usuario_creacion"] == actor
    assert first["id_usuario_actualizacion"] is None
    assert first["id_usuario_eliminacion"] is None
    assert first["fecha_creacion"] and first["fecha_actualizacion"] is None

    changed = client.put(API + "/clients/123", headers=admin, json={**body, "razon_social": "Modificado"})
    assert changed.status_code == 200, changed.text
    assert datetime.fromisoformat(changed.json()["fecha_creacion"]) == datetime.fromisoformat(first["fecha_creacion"])
    assert changed.json()["id_usuario_actualizacion"] == actor
    assert changed.json()["fecha_actualizacion"] is not None

    deleted = client.put(API + "/clients/123", headers=admin, json={**body, "eliminado": True})
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["id_usuario_eliminacion"] == actor
    assert deleted.json()["fecha_eliminacion"] is not None
    events = client.get(API + "/audit-logs", headers=admin).json()["items"]
    assert events
    assert all("id_sesion" not in event and "id_usuario_creacion" not in event for event in events)


def test_deleting_user_revokes_session_even_if_estado_remains_activo(portal, provision):
    client, password = portal
    _, put, customer, _, _, role_id, _ = provision
    put("/users/customer", {"id_usuario": "customer", "id_rol": role_id,
        "nombre_usuario": "customer", "nombre_completo": "Cliente", "correo": "customer@test.local",
        "estado": "activo", "eliminado": True})
    assert client.get(API + "/auth/session", headers=customer).status_code == 401
    rejected = client.post(API + "/auth/login", json={"nombre_usuario": "customer", "contrasena": password,
                                                      "codigo_cliente": "a"})
    assert rejected.status_code == 401


def test_session_rows_record_creation_and_logout_actors(portal, engine):
    client, password = portal
    admin = login(client, password)
    assert client.delete(API + "/auth/session", headers=admin).status_code == 204
    with Session(engine) as db:
        actor = db.scalar(select(Usuario.id_usuario).where(Usuario.nombre_usuario == "admin@test.local"))
        session = db.scalar(select(Sesion).where(Sesion.id_usuario == actor))
        assert session.eliminado is True
        assert session.id_usuario_creacion == actor
        assert session.id_usuario_actualizacion == actor
        assert session.id_usuario_eliminacion == actor
        assert session.fecha_eliminacion and session.fecha_revocacion
