from src.errors import AppError
from src.core import error_codes as errors
from src.core.passwords import dummy_hash, verify_password
from src.repositories import acceso_repository, identidad_repository, usuario_repository, persistence
from . import sesion_service
from .auditoria_service import record_event

@persistence.persist_denial
def login(db, credentials):
    account = identidad_repository.find_credentials(db, credentials.nombre_usuario)
    role = usuario_repository.get_role(db, account.id_rol) if account else None
    hashed = account.contrasena_hash if account and account.emisor_identidad == "local" and account.contrasena_hash else dummy_hash
    valid = verify_password(credentials.contrasena, hashed)
    allowed = bool(account and valid and account.emisor_identidad == "local" and
                   account.estado == "activo" and not account.eliminado and role and not role.eliminado
                   and role.codigo in ("superadmin", "admin", "cliente"))
    code = credentials.codigo_cliente.strip()
    if allowed and role.codigo in ("admin", "cliente"):
        allowed = bool(code) and acceso_repository.has_client_assignment(db, account.id_usuario, code)
    elif allowed and code:
        allowed = acceso_repository.has_client_assignment(db, account.id_usuario, code)
    if not allowed:
        record_event(db, None, "sesion.iniciar", "denegado")
        raise AppError(errors.INVALID_CREDENTIALS)
    return sesion_service.start_session(db, account, role)
