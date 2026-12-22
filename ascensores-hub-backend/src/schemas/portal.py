from datetime import date, datetime, time
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator

EstadoOperativo = Literal["Operativo", "Parado", "Provisional"]
EstadoMantenimiento = Literal["Completado", "En curso", "Pendiente"]
RolUsuario = Literal["Administrador", "Cliente"]
VistaPortal = Literal["maquinas", "emergencias", "preventivos", "correctivos"]


class Registro(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)


class Actividad(Registro):
    fecha: datetime

    @field_validator("fecha", "fecha_fin", mode="before", check_fields=False)
    @classmethod
    def normalizar_fecha_lima(cls, valor):
        if valor is None:
            return None
        if isinstance(valor, str):
            valor = datetime.fromisoformat(valor)
        elif isinstance(valor, date) and not isinstance(valor, datetime):
            valor = datetime.combine(valor, time.min)
        if not isinstance(valor, datetime):
            raise ValueError("Se requiere una fecha ISO 8601")
        lima = ZoneInfo("America/Lima")
        return valor.astimezone(lima) if valor.tzinfo else valor.replace(tzinfo=lima)


class Cliente(Registro):
    nombre: str
    ruc: str
    locaciones: list[str]
    activo: bool


class UsuarioPortal(Registro):
    """First-generation demo fixture format; never used for authorization."""
    nombre: str
    apellido: str | None = None
    correo: str | None = None
    nombre_usuario: str
    rol: RolUsuario
    rol_cliente: Literal["Administrador", "Responsable de sede"] | None = None
    id_cliente: str | None = None
    locaciones: list[str]
    vistas_por_locacion: dict[str, list[VistaPortal]]
    activo: bool


class Maquina(Registro):
    codigo: str
    nombre: str
    marca: str
    modelo: str
    tecnico: str | None = None
    supervisor: str | None = None
    fecha_instalacion: date | None = None
    capacidad_kg: int | None = None
    capacidad_personas: int | None = None
    categoria: str | None = None
    locacion: str
    id_cliente: str
    estado: EstadoOperativo
    fecha_inicio_inoperatividad: date | None = None
    ultimo_mantenimiento: date


class Llamada(Actividad):
    id_maquina: str
    codigo_maquina: str | None = None
    ubicacion_maquina: str | None = None
    id_cliente: str
    locacion: str
    tipo: str
    grupo: str
    subgrupo: str
    estado: Literal["Pendiente", "En atención", "Resuelta"]
    minutos: int
    elemento_utilizado: str
    observacion: str
    estado_operativo: EstadoOperativo
    reclamo: str | None = None
    mecanico_emergencia: str | None = None
    tipo_reclamo_final: Literal["AA", "A", "B", "C", "D", "O"] | None = None


class MantenimientoPreventivo(Actividad):
    id_maquina: str
    id_cliente: str
    locacion: str
    estado: EstadoMantenimiento
    motivo_pendiente: Literal["Pendiente de firma", "Pendiente de aprobación"] | None = None
    tecnico: str
    supervisor: str | None = None
    servicio: str | None = None
    fecha_fin: datetime | None = None
    codigo_maquina: str | None = None
    ubicacion_maquina: str | None = None


class MantenimientoCorrectivo(Actividad):
    id_maquina: str
    id_cliente: str
    locacion: str
    distrito: str
    fecha_fin: datetime | None = None
    descripcion: str
    estado: EstadoMantenimiento
    monto: float
    duracion_minutos: int | None = None
    tecnico: str
    supervisor: str | None = None


