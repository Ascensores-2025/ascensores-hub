import ast
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from src.core import error_codes
from src.errors import AppError


def test_services_do_not_operate_on_database_sessions_directly():
    forbidden = {"add", "commit", "rollback", "flush", "execute", "scalar", "scalars", "get", "delete", "no_autoflush"}
    for path in Path("src/services").glob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        assert not [(node.lineno, node.attr) for node in ast.walk(tree)
                    if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name)
                    and node.value.id == "db" and node.attr in forbidden], str(path)


def test_mutation_rolls_back_failed_write_before_committing_denial():
    from src.repositories.persistence import run_mutation
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE events (event TEXT)"))
    with Session(engine) as db:
        def work():
            db.execute(text("INSERT INTO events VALUES ('write')"))
            raise AppError(error_codes.ROLE_INACTIVE)

        def denial(_error):
            db.execute(text("INSERT INTO events VALUES ('denied')"))

        with pytest.raises(AppError):
            run_mutation(db, work, denial)
    with engine.connect() as connection:
        assert connection.execute(text("SELECT event FROM events")).scalars().all() == ["denied"]


def test_failed_audit_rolls_back_successful_mutation():
    from src.repositories.persistence import run_mutation
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE events (event TEXT)"))
    with Session(engine) as db:
        def work():
            db.execute(text("INSERT INTO events VALUES ('write')"))
            return object(), lambda: (_ for _ in ()).throw(RuntimeError("audit failed"))

        with pytest.raises(RuntimeError, match="audit failed"):
            run_mutation(db, work, lambda _error: None)
    with engine.connect() as connection:
        assert connection.execute(text("SELECT event FROM events")).scalars().all() == []
