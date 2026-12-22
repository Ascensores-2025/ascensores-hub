from datetime import datetime
from typing import Literal
from pydantic import Field
from src.schemas.base import SecurityModel


class CrearMaquina(SecurityModel):
    id_maquina: int = Field(gt=0)
    unidad: str = Field(min_length=1, max_length=10)
    alias: str | None = Field(default=None, max_length=100)
    id_local: int = Field(gt=0)
    modelo: str | None = None
    capacidad_carga: int | None = Field(default=None, ge=0)
    pasajeros: int | None = Field(default=None, ge=0)
    edad: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    marca: str | None = None
    tipo_maquina: str | None = None
    latitud_instalacion_maquina: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    longitud_instalacion_maquina: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)
    anio_instalacion: int | None = Field(default=None, ge=0, le=9999)
    estado_maquina: str | None = None


class Maquina(CrearMaquina):
    id: int
    eliminado: bool = False


class ActividadMaquina(SecurityModel):
    id_mantenimiento: int
    numero_registro: int
    nro_tarea_of: int | None = None
    tipo: Literal['Preventivo', 'Correctivo', 'Emergencia']
    fecha: datetime
    detalle: str
    estado: str | None = None
    tecnico: str | None = None
    supervisor: str | None = None


class DetalleMaquina(Maquina):
    tecnico: str | None = None
    supervisor: str | None = None
    ultimo_mantenimiento: datetime | None = None
    historial: list[ActividadMaquina] = Field(default_factory=list)
