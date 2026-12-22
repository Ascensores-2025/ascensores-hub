from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import inspect, select
from sqlalchemy.exc import IntegrityError

from src.models.security import AuditLogs, Cliente, Rol, Sesion, Usuario

ACTOR_TABLES = ("usuario", "usuario_cliente", "acceso_vista", "cliente", "sesion")


def test_migrations_install_all_shared_audit_columns_with_comments(engine):
    inspector = inspect(engine)
    expected_tables = {
        "rol", "usuario", "usuario_cliente", "vista", "acceso_vista",
        "local", "cliente", "sesion", "audit_logs",
    }
    assert expected_tables <= set(inspector.get_table_names())
    common = {
        "fecha_creacion", "fecha_actualizacion", "fecha_eliminacion",
        "id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion", "eliminado",
    }
    for table in expected_tables:
        columns = {column["name"]: column for column in inspector.get_columns(table)}
        if table in ACTOR_TABLES:
            assert common <= columns.keys()
            assert columns["fecha_creacion"]["nullable"] is False
            assert columns["fecha_actualizacion"]["nullable"] is True
            assert columns["fecha_eliminacion"]["nullable"] is True
        assert columns["eliminado"]["nullable"] is False
        assert columns["eliminado"]["default"] in ("false", "false::boolean")
        assert all(columns[name]["comment"] for name in columns)


def test_soft_delete_defaults_and_audit_session_history_is_restricted(db):
    role = Rol(codigo="superadmin", nombre="Admin")
    client = Cliente(id_cliente="client-audit", numero_documento="FA", razon_social="Auditoria")
    db.add_all([role, client])
    db.flush()
    user = Usuario(
        id_usuario="user-audit", id_rol=role.id_rol, emisor_identidad="local",
        sujeto_identidad="user-audit", nombre_usuario="audit-user", nombre_completo="Audit User",
        correo="audit@example.invalid", estado="activo", contrasena_hash="hashed",
    )
    db.add(user)
    db.flush()
    now = datetime.now(UTC)
    session = Sesion(
        id_sesion="session-audit", id_usuario=user.id_usuario,
        huella_token_sesion="digest-audit", fecha_inicio=now,
        fecha_ultima_actividad=now, fecha_expiracion=now + timedelta(hours=1),
    )
    db.add(session)
    db.flush()
    event = AuditLogs(
        id_audit_log="event-audit", id_sesion=session.id_sesion,
        accion="login", resultado="permitido", id_correlacion="correlation-audit",
    )
    db.add(event)
    db.commit()

    assert db.get(Rol, role.id_rol).eliminado is False
    assert db.get(Usuario, user.id_usuario).eliminado is False
    assert db.get(Sesion, session.id_sesion).eliminado is False
    assert db.get(AuditLogs, event.id_audit_log).eliminado is False
    assert db.get(Sesion, session.id_sesion).id_usuario_creacion is None
    assert db.get(AuditLogs, event.id_audit_log).fecha_evento.tzinfo is not None

    db.delete(session)
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()
    assert db.scalar(select(AuditLogs).where(AuditLogs.id_audit_log == event.id_audit_log)) is not None
    assert db.get(Sesion, "session-audit") is not None


def test_audit_actor_ids_reference_users_and_history_has_no_delete_cascade(engine):
    inspector = inspect(engine)
    audit_fks = inspector.get_foreign_keys("audit_logs")
    assert {tuple(fk["constrained_columns"]): fk["referred_table"] for fk in audit_fks} == {
        ("id_sesion",): "sesion",
    }
    for table in (*ACTOR_TABLES, "rol", "vista", "local", "audit_logs"):
        fks = inspector.get_foreign_keys(table)
        for fk in fks:
            assert fk.get("options", {}).get("ondelete") is None
    actor_cols = {"id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion"}
    for table in ACTOR_TABLES:
        fks = inspector.get_foreign_keys(table)
        for column in actor_cols:
            fk = next(fk for fk in fks if fk["constrained_columns"] == [column])
            assert fk["referred_table"] == "usuario"
            assert fk["referred_columns"] == ["id_usuario"]
            assert fk["options"]["deferrable"] is True
            assert fk["options"]["initially"] == "DEFERRED"


def test_nonexistent_audit_actor_is_rejected_at_commit(db):
    orphan = Cliente(id_cliente="orphan", numero_documento="orphan", razon_social="Orphan",
                     id_usuario_creacion="nonexistent")
    db.add(orphan)
    db.flush()
    orphan_id = orphan.id
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    assert db.get(Cliente, orphan_id) is None


def test_bootstrap_can_reference_user_created_later_in_transaction(db):
    role = Rol(codigo="superadmin", nombre="Admin")
    owner = Cliente(id_cliente="owner-audit", numero_documento="OA", razon_social="Owner",
                    id_usuario_creacion="self-user")
    db.add_all([role, owner])
    db.flush()
    db.add(Usuario(id_usuario="self-user", id_rol=role.id_rol, emisor_identidad="local",
                   nombre_usuario="self", nombre_completo="Self", estado="inactivo",
                   id_usuario_creacion="self-user"))
    db.commit()
    assert db.get(Cliente, owner.id).id_usuario_creacion == "self-user"
