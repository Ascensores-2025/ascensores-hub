"""Apply versioned DDL in a transaction; application queries use SQLAlchemy."""
from sqlalchemy import Column, DateTime, MetaData, String, Table, func, insert, inspect, select
from sqlalchemy.schema import CreateSchema

from src.config import database
from src.config.settings import ROOT, database_schema
from src.models.base import Base

versions = Table("schema_migrations", MetaData(),
                 Column("version", String, primary_key=True),
                 Column("applied_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
                 comment="Control tecnico de archivos DDL aplicados; no contiene datos del portal.")

MAINTENANCE_VIEWS = {"vw_preventivos", "vw_correctivos", "vw_emergencias", "vw_resumen"}
VIEWS_MIGRATION = "038_vistas_mantenimiento.sql"
PORTAL_SQL_LOCK = 874241


def run_sql(connection, file):
    connection.exec_driver_sql(file.read_text(encoding="utf-8"),
                               execution_options={"no_parameters": True})


def migrate(engine=None, schema=None):
    with (engine or database.get_engine()).begin() as connection:
        connection.execute(select(func.pg_advisory_xact_lock(PORTAL_SQL_LOCK)))
        namespace = database_schema(schema or (
            inspect(connection).default_schema_name if engine is not None else database_schema()
        ))
        connection.execute(CreateSchema(namespace, if_not_exists=True))
        # LOCAL prevents schema selection leaking when the connection returns to a pool.
        connection.execute(select(func.set_config("search_path", namespace, True)))
        inspector = inspect(connection)
        existing = set(inspector.get_table_names(schema=namespace))
        if "schema_migrations" not in existing and existing & {"sisman_sync_run", "solicitud", "negociacion"}:
            raise RuntimeError(
                "Falta schema_migrations en una base con cambios versionados. "
                "Restaure el registro de migraciones antes de continuar."
            )
        versions.create(connection, checkfirst=True)
        applied = set(connection.scalars(select(versions.c.version)))
        for table in Base.metadata.sorted_tables:
            if table.name in existing:
                columns = {column["name"] for column in inspector.get_columns(table.name, schema=namespace)}
                missing = set(table.c.keys()) - columns
                # La migracion 016 agrega estos campos a locales ya existentes.
                if table.name == "local" and "016_local_campos.sql" not in applied:
                    missing -= {"edificio", "direccion", "distrito", "provincia",
                                "departamento", "vendedor", "supervisor", "pisos"}
                if table.name == "maquina" and "017_maquina.sql" not in applied and "id_maquina" not in columns:
                    continue
                if missing:
                    raise RuntimeError(
                        f"Tabla {table.name} incompatible; faltan columnas: {', '.join(sorted(missing))}. "
                        "Use un esquema vacio o prepare una migracion explicita; no se modifica la tabla existente."
                    )
        migrations = ROOT / "migrations"
        executed = []
        for file in sorted(migrations.glob("*.sql")):
            if file.name in applied:
                continue
            # Only trusted, versioned DDL files are executed verbatim.
            run_sql(connection, file)
            connection.execute(insert(versions).values(version=file.name))
            executed.append(file.name)
        if VIEWS_MIGRATION in applied and not MAINTENANCE_VIEWS.issubset(
            inspector.get_view_names(schema=namespace)
        ):
            run_sql(connection, migrations / VIEWS_MIGRATION)

    for filename in executed:
        print(f"Applied {filename}")


if __name__ == "__main__":
    migrate()
