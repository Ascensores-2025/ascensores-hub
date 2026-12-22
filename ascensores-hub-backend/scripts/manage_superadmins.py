"""Change a global role from the server using a privileged operator's database configuration."""

import argparse
from typing import Literal

from sqlalchemy import func, select

from src.core.roles import CLIENT_ROLES
from src.models.identidad_acceso import Rol, Usuario
from src.repositories.acceso_repository import lock_user_assignments
from src.services.auditoria_service import audit_change, record_event
from src.services.row_audit import stamp
from src.services.sesion_service import revoke_sessions


def change_superadmin_role(db, username: str, action: Literal["grant", "revoke"]) -> None:
    if action not in ("grant", "revoke"):
        raise ValueError("Operación de superadministrador inválida.")

    # Serialize changes for this schema so concurrent revocations cannot remove the last administrator.
    db.execute(select(func.pg_advisory_xact_lock(1979969314, func.hashtext(func.current_schema()))))
    account = db.scalar(select(Usuario).where(func.lower(Usuario.nombre_usuario) == username.strip().lower())
                        .with_for_update().execution_options(populate_existing=True))
    if account is None:
        raise ValueError("La cuenta indicada no existe.")

    roles = {role.codigo: role for role in db.scalars(select(Rol).where(Rol.eliminado.is_(False)))}
    superadmin = roles.get("superadmin")
    if superadmin is None:
        raise ValueError("El rol superadmin debe estar activo.")

    if action == "grant":
        client_roles = {roles[code].id_rol for code in CLIENT_ROLES if code in roles}
        if (account.id_rol not in client_roles or account.eliminado or account.estado != "activo"
                or account.emisor_identidad != "local" or not account.contrasena_hash):
            raise ValueError("Solo se puede conceder el rol a una cuenta de cliente local activa.")
        if any(not assignment.eliminado and assignment.fecha_deshabilitacion is None
               for assignment in lock_user_assignments(db, account.id_usuario)):
            raise ValueError("Retire las asignaciones activas antes de conceder el rol.")
        account.id_rol = superadmin.id_rol
        event = "administracion.superadmin.conceder"
    else:
        if account.id_rol != superadmin.id_rol:
            raise ValueError("La cuenta indicada no tiene el rol superadmin.")
        another_admin = db.scalar(select(Usuario.id_usuario).where(
            Usuario.id_rol == superadmin.id_rol, Usuario.id_usuario != account.id_usuario,
            Usuario.estado == "activo", Usuario.eliminado.is_(False), Usuario.emisor_identidad == "local",
            Usuario.contrasena_hash.is_not(None),
        ).limit(1))
        if account.estado == "activo" and not account.eliminado and another_admin is None:
            raise ValueError("No se puede retirar la última cuenta de superadministrador activa.")
        customer = roles.get("cliente")
        if customer is None:
            raise ValueError("El rol cliente debe estar activo para retirar el rol superadmin.")
        account.id_rol = customer.id_rol
        account.estado = "bloqueado"
        event = "administracion.superadmin.retirar"

    stamp(account)
    changes = audit_change(account, "usuario")
    revoke_sessions(db, [account.id_usuario], "rol_superadmin_actualizado", None)
    record_event(db, None, event, "permitido", "usuario", account.id_usuario, changes)


def main() -> None:
    from src.config.database import session_scope

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("grant", "revoke"))
    parser.add_argument("--username", required=True)
    args = parser.parse_args()
    try:
        with session_scope() as db:
            change_superadmin_role(db, args.username, args.action)
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
