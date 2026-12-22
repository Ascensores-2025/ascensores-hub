"""Explicitly create the first local administrator without committing the caller's session."""

from __future__ import annotations

import argparse
import getpass
import os
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from pwdlib import PasswordHash

from src.models.identidad_acceso import Rol, Usuario, Vista
from src.services.auditoria_service import audit_change, record_event


passwords = PasswordHash.recommended()

_ROLES = {
    "superadmin": "Administrador",
    "admin": "Administrador de cliente",
    "cliente": "Cliente",
}
_VIEWS = {
    "resumen": "Resumen",
    "maquinas": "Máquinas",
    "emergencias": "Emergencias",
    "preventivos": "Preventivos",
    "correctivos": "Correctivos",
}


def _seed_catalogs(db: Session) -> None:
    for code, name in _ROLES.items():
        row = db.scalar(select(Rol).where(Rol.codigo == code))
        if row is None:
            db.add(Rol(codigo=code, nombre=name, eliminado=False))

    for code, name in _VIEWS.items():
        row = db.scalar(select(Vista).where(Vista.codigo == code))
        if row is None:
            db.add(Vista(codigo=code, nombre=name, eliminado=False))


def bootstrap(
    db: Session,
    username: str,
    password: str,
    name: str = "Administrador",
    correo: str | None = None,
) -> Usuario:
    """Create or return the active administrator matching ``username``.

    The caller owns the transaction and must commit or roll back ``db``.
    Existing usernames are never changed or promoted.
    """
    normalized_username = username.strip().lower() if isinstance(username, str) else ""
    clean_name = name.strip() if isinstance(name, str) else ""
    clean_email = correo.strip() if isinstance(correo, str) else None
    if not normalized_username:
        raise ValueError("El nombre de usuario no puede estar vacío")
    if not clean_name:
        raise ValueError("El nombre no puede estar vacío")
    if not isinstance(password, str) or not 12 <= len(password) <= 128:
        raise ValueError("La contraseña debe tener entre 12 y 128 caracteres")
    if correo is not None and not clean_email:
        raise ValueError("El correo no puede estar vacío")

    found = db.scalar(
        select(Usuario).where(func.lower(Usuario.nombre_usuario) == normalized_username)
    )
    if found is not None:
        role = db.get(Rol, found.id_rol)
        if role is None or role.eliminado or role.codigo != "superadmin":
            raise ValueError("El nombre de usuario ya pertenece a una cuenta que no es administradora activa")
        if found.estado != "activo" or found.eliminado:
            raise ValueError("La cuenta administradora existente no está activa")
        _seed_catalogs(db)
        return found

    _seed_catalogs(db)
    admin_role = db.scalar(select(Rol).where(Rol.codigo == "superadmin"))
    if admin_role is None or admin_role.eliminado:
        raise ValueError("El rol administrador no está activo")

    user_id = str(uuid4())
    user = Usuario(
        id_usuario=user_id,
        id_rol=admin_role.id_rol,
        emisor_identidad="local",
        sujeto_identidad=user_id,
        nombre_usuario=normalized_username,
        nombre_completo=clean_name,
        correo=clean_email,
        estado="activo",
        eliminado=False,
        contrasena_hash=passwords.hash(password),
    )
    db.add(user)
    record_event(db, None, "administracion.superadmin.crear", "permitido", "usuario", user.id_usuario,
                 audit_change(user, "usuario"))
    db.flush()
    return user


def main() -> None:
    # Load .env before reading the optional bootstrap password.
    from src.config.database import session_scope

    parser = argparse.ArgumentParser(description="Crear el administrador local inicial")
    parser.add_argument("--username", required=True)
    parser.add_argument("--name", default="Administrador")
    parser.add_argument("--correo")
    args = parser.parse_args()

    password = os.environ.get("BOOTSTRAP_PASSWORD")
    if not password:
        password = getpass.getpass("Contraseña nueva: ")
        confirmation = getpass.getpass("Confirme la contraseña: ")
        if password != confirmation:
            parser.error("Las contraseñas no coinciden")

    with session_scope() as db:
        user = bootstrap(db, args.username, password, args.name, args.correo)
        user_id = user.id_usuario
    print(user_id)


if __name__ == "__main__":
    main()
