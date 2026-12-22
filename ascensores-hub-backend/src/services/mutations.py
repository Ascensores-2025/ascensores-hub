from functools import wraps
from src.errors import AppError
from src.core import error_codes as errors
from src.repositories import persistence
from . import auditoria_service
from .row_audit import stamp


def mutation(entity, id_field):
    def decorate(fn):
        @wraps(fn)
        def run(db, user, payload):
            from .acceso_service import require_admin
            require_admin(db, user)
            identifier = getattr(payload, id_field, None)
            def work():
                row = fn(db, user, payload)
                stamp(row, user.id_usuario)
                detail = auditoria_service.audit_change(row, entity)
                return row, lambda: auditoria_service.record_event(
                    db, user, "administracion.guardar", "permitido", entity, str(getattr(row, id_field)), detail)

            def denied(error):
                code = getattr(error, "error_code", errors.RECORD_CONFLICT.code)
                reason = {"error_code": code}
                original = getattr(error, "orig", None)
                diagnostic = getattr(original, "diag", None)
                for key, value in (("sqlstate", getattr(original, "sqlstate", None)),
                                   ("constraint", getattr(diagnostic, "constraint_name", None)),
                                   ("table", getattr(diagnostic, "table_name", None))):
                    if value:
                        reason[key] = value
                detail = {"motivo": reason}
                client_id = getattr(payload, "id_cliente", None)
                if client_id is not None:
                    detail["id_cliente"] = client_id
                auditoria_service.record_event(db, user, "administracion.guardar", "denegado", entity,
                                               str(identifier) if identifier is not None else None, detail)

            return persistence.run_mutation(db, work, denied)
        return run
    return decorate


def required(row, label):
    if row is None:
        raise AppError(errors.RECORD_NOT_FOUND, label=label)
    return row


def apply(row, payload, excluded=()):
    for key, value in payload.model_dump(exclude=set(excluded)).items():
        setattr(row, key, value)
    return row
