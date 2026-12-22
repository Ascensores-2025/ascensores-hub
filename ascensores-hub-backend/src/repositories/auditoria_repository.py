from sqlalchemy import func, inspect, select

from src.models.auditoria import AuditLogs


def add_event(db, event):
    db.add(event)
    return event


def snapshot(row, fields):
    state = inspect(row)
    after = {key: getattr(row, key) for key in fields}
    before = None if state.pending else {
        key: state.attrs[key].history.deleted[0] if state.attrs[key].history.deleted else value
        for key, value in after.items()
    }
    return {"antes": before, "despues": after}


def list_events(db, limit, offset):
    query = select(AuditLogs).where(AuditLogs.eliminado.is_(False))
    return list(db.scalars(query.order_by(AuditLogs.fecha_evento.desc(), AuditLogs.id_audit_log)
                           .limit(limit).offset(offset)))


def count_events(db):
    return db.scalar(select(func.count()).select_from(AuditLogs).where(AuditLogs.eliminado.is_(False)))
