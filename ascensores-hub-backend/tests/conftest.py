"""Integration tests run only in disposable schemas on an explicit test URL."""
import os
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool


@pytest.fixture
def empty_engine():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to a disposable PostgreSQL instance.")
    schema = "portal_test_" + uuid4().hex
    with psycopg.connect(url, autocommit=True) as connection:
        connection.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
    engine = create_engine(
        make_url(url).set(drivername="postgresql+psycopg"), poolclass=NullPool,
        connect_args={"options": f"-c search_path={schema} -c timezone=America/Lima"},
    )
    try:
        yield engine
    finally:
        engine.dispose()
        with psycopg.connect(url, autocommit=True) as connection:
            connection.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


@pytest.fixture
def engine(empty_engine):
    from scripts.migrate import migrate
    migrate(engine=empty_engine)
    migrate(engine=empty_engine)
    return empty_engine


@pytest.fixture
def db(engine):
    with Session(engine, expire_on_commit=False) as session:
        yield session
        session.rollback()


@pytest.fixture
def portal(engine, monkeypatch):
    from src.config import database
    from src.main import app
    from scripts.bootstrap_admin import bootstrap
    from tests.portal_http import ORIGIN, portal_client

    monkeypatch.setattr(database, "get_engine", lambda: engine)
    monkeypatch.setenv("FRONTEND_ORIGIN", ORIGIN)
    password = "Test-local-password-42"
    with Session(engine) as session:
        bootstrap(session, "admin@test.local", password)
        session.commit()
    with portal_client(app) as client:
        yield client, password
