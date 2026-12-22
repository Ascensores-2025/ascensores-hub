from types import SimpleNamespace
from contextlib import nullcontext

import pytest
from sqlalchemy.exc import IntegrityError
from src.errors import AppError
from src.services import mutations


def test_denial_records_safe_database_diagnostics(monkeypatch):
    events = []
    monkeypatch.setattr('src.services.acceso_service.require_admin', lambda *_: None)
    monkeypatch.setattr(mutations.auditoria_service, 'record_event', lambda *args: events.append(args))
    class DB:
        no_autoflush = nullcontext()
        def flush(self): pass
        def rollback(self): pass
        def commit(self): pass
    class Cause(Exception):
        sqlstate = '23503'
        diag = SimpleNamespace(constraint_name='access_assignment_fk', table_name='acceso_vista')
    @mutations.mutation('usuario', 'id_usuario')
    def create(db, user, payload):
        raise IntegrityError('secret SQL', {'password': 'sensitive'}, Cause('sensitive database message'))
    with pytest.raises(AppError):
        create(DB(), SimpleNamespace(id_usuario='actor'), SimpleNamespace())
    detail = events[0][-1]
    assert detail == {'motivo': {'error_code': 'RECORD_CONFLICT', 'sqlstate': '23503', 'constraint': 'access_assignment_fk', 'table': 'acceso_vista'}}
    assert 'sensitive' not in str(detail)
