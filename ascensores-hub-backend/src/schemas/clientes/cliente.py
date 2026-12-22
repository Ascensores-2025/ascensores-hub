from typing import Annotated, Literal
from pydantic import Field, field_validator
from src.schemas.base import SecurityModel, Name
from src.schemas.auditoria.campos import Auditoria


class GuardarCliente(SecurityModel):
    id: int
    id_cliente: Annotated[str, Field(min_length=1)]
    numero_documento: Annotated[str, Field(min_length=1, max_length=32)]
    razon_social: Name
    clase_cliente: str | None = None
    documento: str | None = None
    contacto: str | None = None
    correo_contacto: str | None = None
    telefono_contacto: str | None = None
    edificio: str | None = None
    direccion: str | None = None
    distrito: str | None = None
    provincia: str | None = None
    departamento: str | None = None
    estado: str | None = None
    grupo_especial: str | None = None
    linea_negocio: str | None = None
    tipo_contrato: str | None = None
    vendedor: str | None = None
    eliminado: bool = False


class CambioEstadoCliente(SecurityModel):
    estado: Literal["ACTIVO", "INACTIVO"]

    @field_validator("estado", mode="before")
    @classmethod
    def normalize_state(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


class Cliente(GuardarCliente, Auditoria):
    pass


class PaginaClientes(SecurityModel):
    items: list[Cliente]
    total: int
    limit: int
    offset: int
