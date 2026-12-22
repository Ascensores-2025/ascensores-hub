from datetime import datetime
from pydantic import Field
from src.schemas.base import SecurityModel


class ContratoDatos(SecurityModel):
    id_contrato: str = Field(min_length=1)
    unidad: str = Field(min_length=1, max_length=10)
    id_cliente: str = Field(min_length=1)
    tipo_contrato: str = Field(min_length=1)
    estado: str = Field(min_length=1)
    contrato_base: str = Field(min_length=1)
    fecha_creacion: datetime
    fecha_actualizacion: datetime


class Contrato(ContratoDatos):
    eliminado: bool = False
