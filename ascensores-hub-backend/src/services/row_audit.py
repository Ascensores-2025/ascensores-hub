"""Server-owned audit fields shared by the nine security tables."""
from datetime import UTC, datetime

from sqlalchemy import inspect
from src.models.base import AuditoriaMixin


def stamp(row, actor_id=None, now=None):
    if not isinstance(row, AuditoriaMixin):
        if row.eliminado is None:
            row.eliminado = False
        return row
    now = now or datetime.now(UTC)
    state = inspect(row)
    if state.transient or state.pending:
        row.fecha_creacion = row.fecha_creacion or now
        row.id_usuario_creacion = actor_id
    else:
        row.fecha_actualizacion = now
        row.id_usuario_actualizacion = actor_id
    if row.eliminado is None:
        row.eliminado = False
    if row.eliminado:
        if row.fecha_eliminacion is None:
            row.fecha_eliminacion = now
            row.id_usuario_eliminacion = actor_id
    else:
        row.fecha_eliminacion = None
        row.id_usuario_eliminacion = None
    return row


def revoke_session(row, actor_id, reason, now=None):
    now = now or datetime.now(UTC)
    if row.fecha_revocacion is None:
        row.fecha_revocacion = now
        row.motivo_revocacion = reason
    row.eliminado = True
    return stamp(row, actor_id, now)
