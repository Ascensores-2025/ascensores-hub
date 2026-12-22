"""Apply an optional data bundle to the migrated portal schema."""
from argparse import ArgumentParser

from sqlalchemy import func, inspect, select

from scripts.migrate import PORTAL_SQL_LOCK, VIEWS_MIGRATION, run_sql, versions
from src.config import database
from src.config.settings import ROOT, database_schema

CATALOGOS = (
    "import_catalogos_mantenimiento.sql",
    "import_tipo_falla.sql",
    "import_tipo_correctivos.sql",
    "import_elementos_maquina.sql",
)
BCP = ("import_locales_bcp.sql", "import_maquinas.sql", "import_contratos_bcp.sql")
NEGOCIACIONES = ("import_solicitudes.sql",)
LOTES = {
    "catalogos": CATALOGOS,
    "bcp": BCP,
    "negociaciones": NEGOCIACIONES,
    "todo": CATALOGOS + BCP + NEGOCIACIONES,
}


def import_data(lote, engine=None, schema=None):
    files = LOTES[lote]
    namespace = database_schema(schema)
    with (engine or database.get_engine()).begin() as connection:
        connection.execute(select(func.set_config("search_path", namespace, True)))
        connection.execute(select(func.set_config("lock_timeout", "5s", True)))
        connection.execute(select(func.set_config("TimeZone", "America/Lima", True)))
        connection.execute(select(func.set_config("standard_conforming_strings", "on", True)))
        connection.execute(select(func.pg_advisory_xact_lock(PORTAL_SQL_LOCK)))
        if not inspect(connection).has_table(versions.name, schema=namespace) or not connection.scalar(
            select(versions.c.version).where(versions.c.version == VIEWS_MIGRATION)
        ):
            raise RuntimeError("Ejecute python -m scripts.migrate antes de importar los datos.")
        for filename in files:
            run_sql(connection, ROOT / "queries" / filename)

    for filename in files:
        print(f"Importado {filename}")


if __name__ == "__main__":
    parser = ArgumentParser(description="Importa un lote SQL al esquema configurado en DB_SCHEMA.")
    parser.add_argument("lote", choices=LOTES)
    import_data(parser.parse_args().lote)
