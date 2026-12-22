from typing import Literal
from src.schemas.base import SecurityModel, Identifier, Name


class GuardarVista(SecurityModel):
    id_vista: int
    codigo: Literal["resumen", "emergencias", "preventivos", "correctivos", "maquinas"]
    nombre: Name
    eliminado: bool = False


class Vista(GuardarVista):
    pass
