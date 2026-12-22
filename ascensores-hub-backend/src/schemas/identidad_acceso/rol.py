from src.schemas.base import SecurityModel, Identifier, Name


class GuardarRol(SecurityModel):
    id_rol: int
    codigo: Identifier
    nombre: Name
    eliminado: bool = False


class Rol(GuardarRol):
    pass
