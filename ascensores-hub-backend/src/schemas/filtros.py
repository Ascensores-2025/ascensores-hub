from datetime import datetime
from pydantic import BaseModel


class ClienteFiltro(BaseModel):
    id: int
    id_cliente: str
    numero_documento: str
    nombre: str


class LocacionFiltro(BaseModel):
    id_local: int
    id_cliente: str
    nombre: str


class MaquinaFiltro(BaseModel):
    id: str
    id_local: int
    codigo: str
    nombre: str
    id_maquina: int | None = None
    unidad: str | None = None
    alias: str | None = None
    modelo: str | None = None
    capacidad_carga: int | None = None
    pasajeros: int | None = None
    edad: float | None = None
    marca: str | None = None
    tipo_maquina: str | None = None
    latitud_instalacion_maquina: float | None = None
    longitud_instalacion_maquina: float | None = None
    anio_instalacion: int | None = None
    estado_maquina: str | None = None
    ultimo_mantenimiento: datetime | None = None


class SeleccionInicialFiltros(BaseModel):
    locaciones: list[int]
    maquinas: list[str]
    anios: list[int]
    meses: list[int]
    estados: list[str]


class DisponibilidadFiltros(BaseModel):
    maquinas: bool
    estados: bool
    periodos: bool


class FiltrosVista(BaseModel):
    vista: str
    clientes: list[ClienteFiltro]
    locaciones: list[LocacionFiltro]
    maquinas: list[MaquinaFiltro]
    estados: list[str]
    anios: list[int]
    meses: list[int]
    seleccion_inicial: SeleccionInicialFiltros
    disponibilidad: DisponibilidadFiltros
    contenido_disponible: bool

class CatalogosFiltros(BaseModel):
    maquinas: list[MaquinaFiltro]
    estados: list[str]
    anios: list[int]
