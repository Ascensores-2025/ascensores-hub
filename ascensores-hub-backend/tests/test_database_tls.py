import pytest
from sqlalchemy.engine import make_url

from src.config import database


def test_remote_postgres_requires_tls_and_hostname_verification(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://db.example.test/portal?sslmode=require")
    with pytest.raises(ValueError, match="verify-full"):
        database.database_connect_url()
    monkeypatch.setenv("DATABASE_URL", "postgresql://db.example.test/portal?sslmode=verify-full")
    result = database.database_connect_url()
    assert result == make_url("postgresql+psycopg://db.example.test/portal?sslmode=verify-full")


def test_local_test_database_does_not_need_database_tls(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://127.0.0.1:55487/portal")
    assert database.database_connect_url().host == "127.0.0.1"
