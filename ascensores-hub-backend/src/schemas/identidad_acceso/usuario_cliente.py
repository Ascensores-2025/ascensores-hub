from datetime import datetime
from typing import Literal
from src.schemas.base import SecurityModel, Identifier
from src.schemas.auditoria.campos import Auditoria


class CrearUsuarioCliente(SecurityModel):
    id_usuario: Identifier
    id_cliente: int
    tipo_acceso: Literal["completo", "parcial"]
    eliminado: bool = False
    permite_exportar: bool = False


class GuardarUsuarioCliente(CrearUsuarioCliente):
    id_usuario_cliente: Identifier


class UsuarioCliente(GuardarUsuarioCliente, Auditoria):
    fecha_asignacion: datetime
    fecha_deshabilitacion: datetime | None
