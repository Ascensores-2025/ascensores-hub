import os
import re

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url


def database_schema() -> str:
    """Lee el esquema de PostgreSQL y valida que sea apto para los scripts."""
    name = os.getenv("DB_SCHEMA", "portal")
    if (not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", name)
            or name in {"public", "information_schema"} or name.startswith("pg_")):
        raise ValueError("DB_SCHEMA debe ser un esquema dedicado en minúsculas, como portal.")
    return name


def create_database_engine(schema):
    """Prepara la conexión al esquema elegido con la hora local de Lima."""
    url = make_url(os.environ["DATABASE_URL"]).set(drivername="postgresql+psycopg")
    if "host" in url.query:
        raise ValueError("Configure el host de PostgreSQL en la autoridad de DATABASE_URL.")
    uses_network = "hostaddr" in url.query or url.host not in (None, "localhost", "127.0.0.1", "::1")
    if uses_network and url.query.get("sslmode") != "verify-full":
        raise ValueError("DATABASE_URL de PostgreSQL remoto requiere sslmode=verify-full.")
    return create_engine(
        url, pool_pre_ping=True, hide_parameters=True,
        connect_args={"connect_timeout": 5, "options": f"-c timezone=America/Lima -c search_path={schema}"},
    )
