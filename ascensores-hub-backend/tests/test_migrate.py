from sqlalchemy import Column, MetaData, String, Table, inspect, select, text
from sqlalchemy.orm import Session
import pytest

from scripts.bootstrap_admin import bootstrap
from scripts.migrate import MAINTENANCE_VIEWS, migrate, run_sql, versions
from src.config.settings import ROOT
from src.models.security import Base, Usuario
from test_security_constraints import ACTOR_TABLES

SECURITY_TABLES = set(Base.metadata.tables) - {"contrato", "maquina"}
PORTAL_TABLES = set(Base.metadata.tables) | {
    "schema_migrations", "sisman_sync_run", "negociacion",
    "tipo_mantenimiento", "estado_mantenimiento", "tipo_falla", "tipo_reclamo",
    "tipo_correctivo", "grupo_elemento_maquina", "subgrupo_elemento_maquina",
    "elemento_maquina", "mantenimiento", "mantenimiento_preventivo",
    "mantenimiento_correctivo", "emergencia",
}


def test_upgrade_restores_missing_foreign_keys_without_duplicates(engine):
    with engine.begin() as connection:
        for table in SECURITY_TABLES:
            for fk in inspect(connection).get_foreign_keys(table):
                connection.exec_driver_sql(f'ALTER TABLE "{table}" DROP CONSTRAINT "{fk["name"]}"')
        connection.execute(versions.delete().where(versions.c.version == "012_foreign_keys_existentes.sql"))
    migrate(engine=engine)
    inspector = inspect(engine)
    for name in SECURITY_TABLES:
        table = Base.metadata.tables[name]
        actual = {tuple(fk["constrained_columns"]): (fk["referred_table"], tuple(fk["referred_columns"])) for fk in inspector.get_foreign_keys(table.name)}
        for fk in table.foreign_keys:
            assert actual[(fk.parent.name,)] == (fk.column.table.name, (fk.column.name,))
        if name in ACTOR_TABLES:
            for column in ("id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion"):
                assert actual[(column,)] == ("usuario", ("id_usuario",))
    with engine.begin() as connection:
        run_sql(connection, ROOT / "migrations" / "012_foreign_keys_existentes.sql")
    for table in SECURITY_TABLES:
        fks = inspect(engine).get_foreign_keys(table)
        assert len(fks) == len({tuple(fk["constrained_columns"]) for fk in fks})


def test_migrations_build_complete_portal_schema(engine):
    inspector = inspect(engine)
    assert set(inspector.get_table_names()) == PORTAL_TABLES
    assert set(inspector.get_view_names()) == MAINTENANCE_VIEWS
    for table in SECURITY_TABLES:
        assert inspector.get_table_comment(table)["text"]
        assert all(column["comment"] for column in inspector.get_columns(table))


def test_migrator_can_be_rerun_without_losing_data_or_indexes(engine):
    with Session(engine) as db:
        account = bootstrap(db, "admin@test.local", "Test-password-123")
        identifier, password_hash = account.id_usuario, account.contrasena_hash
        db.commit()
    before = {table: inspect(engine).get_indexes(table) for table in PORTAL_TABLES}
    migrate(engine=engine)
    migrate(engine=engine)
    with Session(engine) as db:
        assert db.get(Usuario, identifier).contrasena_hash == password_hash
        assert len(db.scalars(select(Usuario)).all()) == 1
    assert {table: inspect(engine).get_indexes(table) for table in PORTAL_TABLES} == before
    with engine.connect() as connection:
        assert set(connection.scalars(select(versions.c.version))) == {
            file.name for file in (ROOT / "migrations").glob("*.sql")
        }


def test_upgrade_preserves_maintenance_records_and_repairs_missing_element_fk(engine):
    with engine.begin() as connection:
        connection.exec_driver_sql("""
            ALTER TABLE emergencia DROP CONSTRAINT fk_emergencia_elemento_2;
            INSERT INTO mantenimiento (id_mantenimiento, tipo_registro, id_origen,
                numero_registro, unidad, fecha_creacion)
            VALUES (42, 'EMERGENCIA', 20, 200, 'U1', now());
            INSERT INTO emergencia (id_mantenimiento, fecha_llamada) VALUES (42, now())
        """)
        connection.execute(versions.delete().where(
            versions.c.version.in_(("037_mantenimiento.sql", "038_vistas_mantenimiento.sql"))
        ))
    migrate(engine=engine)
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT id_mantenimiento FROM emergencia")) == 42
    element_keys = [
        fk["constrained_columns"][0] for fk in inspect(engine).get_foreign_keys("emergencia")
        if fk["referred_table"] == "elemento_maquina"
    ]
    assert sorted(element_keys) == [
        "id_elemento_maquina", "id_elemento_maquina2", "id_elemento_maquina3", "id_elemento_maquina4",
    ]


def test_incompatible_existing_table_is_rejected_without_changes(empty_engine):
    incompatible = Table("cliente", MetaData(), Column("id", String, primary_key=True))
    incompatible.create(empty_engine)
    with empty_engine.begin() as connection:
        connection.execute(incompatible.insert().values(id="preserved"))
    with pytest.raises(RuntimeError, match="cliente.*incompatible"):
        migrate(engine=empty_engine)
    assert inspect(empty_engine).get_table_names() == ["cliente"]
    with empty_engine.connect() as connection:
        assert connection.scalar(select(incompatible.c.id)) == "preserved"


def test_migration_uses_the_configured_schema_without_touching_the_default(empty_engine, monkeypatch):
    from sqlalchemy.schema import DropSchema
    from src.config import database
    original_schema = inspect(empty_engine).default_schema_name
    target_schema = original_schema + "_explicit"
    monkeypatch.setenv("DB_SCHEMA", target_schema)
    monkeypatch.setattr(database, "get_engine", lambda: empty_engine)
    try:
        migrate()
        inspector = inspect(empty_engine)
        assert inspector.get_table_names(schema=original_schema) == []
        assert set(inspector.get_table_names(schema=target_schema)) == PORTAL_TABLES
        with empty_engine.connect() as connection:
            # Transaction-local schema selection must not leak to a pooled connection.
            from sqlalchemy import func
            assert connection.scalar(select(func.current_schema())) == original_schema
    finally:
        with empty_engine.begin() as connection:
            connection.execute(DropSchema(target_schema, cascade=True, if_exists=True))


@pytest.mark.parametrize("value", ["portal; DROP SCHEMA public", "portal,public", "pg_catalog", "information_schema"])
def test_schema_configuration_rejects_unsafe_identifiers(monkeypatch, value):
    from src.config.settings import database_schema
    monkeypatch.setenv("DB_SCHEMA", value)
    with pytest.raises(ValueError):
        database_schema()


def test_runtime_connections_use_only_the_configured_schema(engine, monkeypatch):
    from sqlalchemy import func
    from src.config import database
    target = inspect(engine).default_schema_name
    monkeypatch.setenv("DB_SCHEMA", target)
    monkeypatch.setenv("DATABASE_URL", engine.url.render_as_string(hide_password=False))
    runtime_engine = database.get_engine.__wrapped__()
    try:
        with runtime_engine.connect() as connection:
            assert connection.scalar(select(func.current_schema())) == target
            assert connection.scalar(select(func.current_setting("search_path"))) == target
            assert connection.scalar(select(func.count()).select_from(Usuario)) == 0
    finally:
        runtime_engine.dispose()


def test_upgrade_retires_invited_users_without_granting_access(engine):
    from sqlalchemy.exc import IntegrityError

    with engine.begin() as connection:
        connection.exec_driver_sql("ALTER TABLE usuario DROP CONSTRAINT ck_usuario_estado")
        connection.exec_driver_sql("ALTER TABLE usuario ADD CONSTRAINT usuario_estado_check CHECK (estado IN ('invitado', 'activo', 'bloqueado', 'inactivo'))")
        connection.exec_driver_sql("ALTER TABLE usuario ALTER COLUMN estado SET DEFAULT 'invitado'")
        connection.exec_driver_sql("INSERT INTO rol (id_rol, codigo, nombre) VALUES (1, 'cliente', 'Cliente')")
        connection.exec_driver_sql("INSERT INTO usuario (id_usuario, id_rol, emisor_identidad, nombre_usuario, nombre_completo) VALUES ('pending', 1, 'local', 'pending', 'Pending')")
        connection.execute(versions.delete().where(versions.c.version == "011_usuario_estados.sql"))
    migrate(engine=engine)
    with engine.connect() as connection:
        assert connection.execute(text("SELECT estado, sujeto_identidad, contrasena_hash FROM usuario WHERE id_usuario = 'pending'")).one() == ("inactivo", None, None)
    with pytest.raises(IntegrityError):
        with engine.begin() as connection:
            connection.execute(text("UPDATE usuario SET estado = 'invitado' WHERE id_usuario = 'pending'"))
