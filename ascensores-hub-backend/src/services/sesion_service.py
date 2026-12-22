from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from src.errors import AppError
from src.core import error_codes as errors
from src.schemas.identidad_acceso.sesion import Sesion as SesionResponse
from src.config.settings import session_hours
from src.models.identidad_acceso import Sesion
from src.models.usuario_portal import UsuarioAutenticado
from src.repositories import acceso_repository, sesion_repository, usuario_repository, persistence
from .auditoria_service import record_event
from .row_audit import revoke_session, stamp

IDLE_TIMEOUT = timedelta(minutes=20)
COOKIE_SESSION_PREFIX = "s1."


@dataclass(frozen=True)
class IssuedSession:
    identifier: str = field(repr=False)
    max_age: int
    profile: SesionResponse


def revoke_sessions(db, user_ids, reason, actor_id):
    now = datetime.now(UTC)
    for row in sesion_repository.lock_user_sessions(db, user_ids):
        revoke_session(row, actor_id, reason, now)


def token_digest(token):
    return sha256(token.encode()).hexdigest()


def principal(account, role, session):
    return UsuarioAutenticado(account.id_usuario, session.id_sesion, account.nombre_usuario,
                              account.nombre_completo, role.codigo)


@persistence.persist_denial
def authenticate(db, token):
    if not token.startswith(COOKIE_SESSION_PREFIX):
        raise AppError(errors.SESSION_INVALID)
    session, account = sesion_repository.find_session(db, token_digest(token))
    role = usuario_repository.get_role(db, account.id_rol) if account else None
    now = datetime.now(UTC)
    reason = None
    if not session or not account:
        reason = "sesion_invalida"
    elif session.eliminado or session.fecha_revocacion is not None:
        reason = "sesion_revocada"
    elif session.fecha_expiracion <= now:
        reason = "vencimiento"
    elif now - session.fecha_ultima_actividad >= IDLE_TIMEOUT:
        reason = "inactividad"
    elif (account.estado != "activo" or account.eliminado or not role or role.eliminado
          or role.codigo not in ("superadmin", "admin", "cliente")):
        reason = "cuenta_inactiva"
    if reason:
        user = principal(account, role, session) if account and role and session else None
        if session and session.fecha_revocacion is None:
            revoke_session(session, None, reason, now)
        record_event(db, user, "sesion.validar", "denegado", detalle={"motivo": reason})
        raise AppError(errors.SESSION_INVALID)
    return principal(account, role, session)


def session_payload(db, user) -> SesionResponse:
    client_id = None
    if user.codigo_rol in ("admin", "cliente"):
        assignments = acceso_repository.active_assignments(db, user.id_usuario)
        if assignments:
            client_id = assignments[0].id_cliente
    return SesionResponse(nombre_completo=user.nombre_completo,
                          puede_administrar_portal=user.codigo_rol == "superadmin",
                          id_cliente=client_id)


@persistence.persist_result
def logout(db, user):
    session = sesion_repository.get_session(db, user.id_sesion)
    revoke_session(session, user.id_usuario, "cierre_sesion")
    record_event(db, user, "sesion.cerrar", "permitido")


@persistence.persist_result
def interaction(db, user) -> None:
    # Authentication checked the timeout first; ordinary reads never update this field.
    session = sesion_repository.get_session(db, user.id_sesion)
    now = datetime.now(UTC)
    session.fecha_ultima_actividad = now
    stamp(session, user.id_usuario, now)


@persistence.persist_result
def start_session(db, account, role) -> IssuedSession:
    now = datetime.now(UTC)
    lifetime = timedelta(hours=session_hours())
    token = COOKIE_SESSION_PREFIX + token_urlsafe(32)
    session = Sesion(id_usuario=account.id_usuario, huella_token_sesion=token_digest(token),
                     fecha_inicio=now, fecha_ultima_actividad=now, fecha_expiracion=now + lifetime)
    stamp(session, account.id_usuario, now)
    sesion_repository.add_session(db, session)
    user = principal(account, role, session)
    record_event(db, user, "sesion.iniciar", "permitido")
    return IssuedSession(identifier=token, max_age=int(lifetime.total_seconds()), profile=session_payload(db, user))
