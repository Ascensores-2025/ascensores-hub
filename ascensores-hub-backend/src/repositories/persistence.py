"""Shared persistence and transaction boundaries."""
from functools import wraps

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError

from src.core import error_codes as errors
from src.errors import AppError


def locked(db, model, identifier):
    return db.scalar(select(model).where(model.__mapper__.primary_key[0] == identifier)
                     .with_for_update().execution_options(populate_existing=True))


def add(db, row):
    db.add(row)
    return row


def check_tables(engine, metadata):
    with engine.connect() as connection:
        for table in metadata.sorted_tables:
            connection.execute(select(table).limit(0))


def persist_denial(fn):
    @wraps(fn)
    def run(db, *args, **kwargs):
        try:
            return fn(db, *args, **kwargs)
        except HTTPException:
            db.commit()
            raise
    return run


def persist_result(fn):
    @wraps(fn)
    def run(db, *args, **kwargs):
        try:
            result = fn(db, *args, **kwargs)
            db.commit()
            return result
        except HTTPException:
            db.commit()
            raise
        except Exception:
            db.rollback()
            raise
    return run


def run_mutation(db, work, denied):
    try:
        with db.no_autoflush:
            row, audit_success = work()
        db.flush()
        audit_success()
        db.commit()
        return row
    except (HTTPException, IntegrityError, OperationalError) as error:
        db.rollback()
        if isinstance(error, OperationalError) and getattr(error.orig, "sqlstate", None) not in ("40P01", "40001"):
            raise
        denied(error)
        db.commit()
        if not isinstance(error, HTTPException):
            raise AppError(errors.RECORD_CONFLICT) from error
        raise
    except Exception:
        db.rollback()
        raise
