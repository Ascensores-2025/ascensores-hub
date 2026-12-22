from contextlib import contextmanager
from functools import cache

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from .settings import database_schema, database_url


class DatabaseTLSConfigurationError(ValueError):
    pass


def database_connect_url():
    url = make_url(database_url()).set(drivername="postgresql+psycopg")
    if "host" in url.query:
        raise DatabaseTLSConfigurationError("Configure el host de PostgreSQL en la autoridad de DATABASE_URL.")
    uses_network = "hostaddr" in url.query or url.host not in (None, "localhost", "127.0.0.1", "::1")
    if uses_network and url.query.get("sslmode") != "verify-full":
        raise DatabaseTLSConfigurationError("DATABASE_URL de PostgreSQL remoto requiere sslmode=verify-full.")
    return url


@cache
def get_engine():
    return create_engine(database_connect_url(), pool_pre_ping=True, hide_parameters=True,
                         connect_args={"connect_timeout": 5,
                                       "options": f"-c timezone=America/Lima -c search_path={database_schema()}"})


@contextmanager
def session_scope():
    with Session(get_engine(), expire_on_commit=False) as session:
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise


def get_connection():
    with session_scope() as session:
        yield session
