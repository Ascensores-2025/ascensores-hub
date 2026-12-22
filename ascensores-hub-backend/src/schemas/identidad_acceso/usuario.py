from typing import Annotated, Literal
from pydantic import Field, SecretStr, field_validator
from src.schemas.base import SecurityModel, Identifier, Name


class Usuario(SecurityModel):
    id_usuario: Identifier
    id_rol: int
    nombre_usuario: Name
    nombre_completo: Name
    correo: Annotated[str, Field(min_length=1, max_length=254)] | None = None
    estado: Literal["activo", "bloqueado", "inactivo"] = "activo"
    eliminado: bool


class GuardarUsuario(SecurityModel):
    id_usuario: Identifier
    id_rol: int
    nombre_usuario: Name
    nombre_completo: Name
    correo: Annotated[str, Field(min_length=1, max_length=254)] | None = None
    estado: Literal["activo", "bloqueado", "inactivo"] = "activo"
    eliminado: bool = False
    contrasena: SecretStr | None = Field(default=None, min_length=12, max_length=128)

    @field_validator("nombre_usuario")
    @classmethod
    def normalize_username(cls, value):
        value = value.strip().lower()
        if not value:
            raise ValueError("Nombre de usuario requerido")
        return value


class CrearUsuario(SecurityModel):
    id_rol: int
    nombre_usuario: Name
    nombre_completo: Name
    correo: Annotated[str, Field(min_length=1, max_length=254)] | None = None
    contrasena: SecretStr = Field(min_length=12, max_length=128)

    @field_validator("nombre_usuario")
    @classmethod
    def normalize_username(cls, value):
        value = value.strip().lower()
        if not value:
            raise ValueError("Nombre de usuario requerido")
        return value


class AccesoInicial(SecurityModel):
    id_local: int
    id_vistas: list[int]


class CrearUsuarioCliente(CrearUsuario):
    estado: Literal["activo", "inactivo"] = "activo"
    id_cliente: int
    accesos: list[AccesoInicial]

    @field_validator("accesos")
    @classmethod
    def unique_accesses(cls, accesses):
        pairs = [(access.id_local, view) for access in accesses for view in access.id_vistas]
        if not accesses or any(not access.id_vistas for access in accesses) or len({access.id_local for access in accesses}) != len(accesses) or len(pairs) != len(set(pairs)):
            raise ValueError("No se permiten accesos duplicados")
        return accesses


class ActualizarUsuarioCliente(GuardarUsuario):
    id_cliente: int
    accesos: list[AccesoInicial]

    @field_validator("accesos")
    @classmethod
    def unique_accesses(cls, accesses):
        local_ids = [access.id_local for access in accesses]
        pairs = [(access.id_local, view) for access in accesses for view in access.id_vistas]
        if not accesses or any(not access.id_vistas for access in accesses) or len(local_ids) != len(set(local_ids)) or len(pairs) != len(set(pairs)):
            raise ValueError("No se permiten accesos duplicados")
        return accesses

class UsuarioEditor(SecurityModel):
    id_usuario: str
    id_rol: int
    nombre_completo: str
    nombre_usuario: str
    correo: str | None
    estado: str


class UsuarioClienteResumen(UsuarioEditor):
    codigo_rol: str
    locaciones: list[str]


class LocalEditor(SecurityModel):
    id_local: int
    nombre: str


class VistaEditor(SecurityModel):
    id_vista: int
    codigo: str
    nombre: str


class EditorUsuarioCliente(SecurityModel):
    locales: list[LocalEditor]
    vistas: list[VistaEditor]
    accesos: list[AccesoInicial]
    usuario: UsuarioEditor | None
