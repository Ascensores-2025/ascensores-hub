from contextvars import ContextVar
from uuid import uuid4

from src.models.auditoria import AuditLogs
from .row_audit import stamp
from src.repositories import auditoria_repository
from src.errors import AppError
from src.core import error_codes as errors
from src.schemas.auditoria.audit_log import AuditPage

correlation_id = ContextVar("correlation_id", default=None)
DETAIL_KEYS = {"antes", "despues", "id_usuario", "id_cliente", "id_local", "id_vista",
               "id_usuario_cliente", "campos", "motivo", "exportar", "vista", "tipo_acceso"}


def record_event(db, user, accion, resultado, entidad=None, id_registro=None, detalle=None):
    """Add a business event to the caller's transaction; never serialize requests."""
    if detalle is not None and not set(detalle) <= DETAIL_KEYS:
        raise ValueError("Audit detail contains unsupported keys")
    event = AuditLogs(
        id_sesion=user.id_sesion if user else None,
        accion=accion, resultado=resultado, entidad=entidad, id_registro=str(id_registro) if id_registro is not None else None,
        id_correlacion=correlation_id.get() or str(uuid4()), detalle=detalle,
    )
    stamp(event, user.id_usuario if user else None)
    return auditoria_repository.add_event(db, event)


AUDIT_FIELDS = {
    "maquina": ("id", "id_maquina", "id_local", "eliminado"),
    "contrato": ("id_contrato", "unidad", "id_cliente", "tipo_contrato", "estado", "eliminado"),
    "rol": ("id_rol", "codigo", "eliminado"),
    "vista": ("id_vista", "codigo", "eliminado"),
    "cliente": ("id", "id_cliente", "eliminado"),
    "local": ("id_local", "id_cliente", "tipo_local", "eliminado"),
    "usuario": ("id_usuario", "id_rol", "estado", "eliminado"),
    "usuario_cliente": ("id_usuario_cliente", "id_usuario", "id_cliente", "tipo_acceso", "eliminado", "permite_exportar"),
    "acceso_vista": ("id_acceso_vista", "id_usuario_cliente", "id_local", "id_vista", "eliminado", "permite_exportar"),
}


def audit_change(row, entity):
    """Read only an explicit permission/state allowlist, never request data."""
    return auditoria_repository.snapshot(row, AUDIT_FIELDS[entity])

def list_audit_logs(db, user, limit=100, offset=0):
    from .acceso_service import require_admin
    require_admin(db, user)
    if not 1 <= limit <= 200 or offset < 0:
        raise AppError(errors.INVALID_PAGINATION)
    return AuditPage(items=auditoria_repository.list_events(db, limit, offset),
                     total=auditoria_repository.count_events(db), limit=limit, offset=offset)
