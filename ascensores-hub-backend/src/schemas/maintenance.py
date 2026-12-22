from datetime import datetime
from decimal import Decimal
from typing import Generic, TypeVar

from pydantic import BaseModel

from src.schemas.filtros import FiltrosVista

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class MaintenanceRecord(BaseModel):
    id_mantenimiento: int
    numero_registro: int
    nro_tarea: int | None
    unidad: str | None
    maquina_pk: int
    id_maquina: int
    maquina: str
    id_local: int
    local: str
    id_cliente: str
    cliente_id: int
    cliente: str
    id_contrato: str | None
    id_estado_mantenimiento: int | None
    estado: str | None
    tecnico: str | None
    supervisor: str | None
    fecha_creacion: datetime
    fecha_llegada: datetime | None
    fecha_salida: datetime | None
    fecha_periodo: datetime
    origen_fecha_periodo: str
    observacion: str | None


class PreventiveRecord(MaintenanceRecord):
    tipo_mantenimiento: str | None
    servicio: str | None
    fecha_emision: datetime | None
    fecha_prog_inicio: datetime | None
    fecha_prog_fin: datetime | None


class CorrectiveRecord(MaintenanceRecord):
    distrito: str | None
    trabajo: str | None
    tipo_correctivo: str | None
    id_solicitud: int | None = None
    numero_solicitud: str | None = None
    fecha_autorizacion: datetime | None = None


class StateCount(BaseModel):
    id_estado_mantenimiento: int
    estado: str
    total: int


class MonthCount(BaseModel):
    periodo: str
    total: int


class PreventiveMonth(MonthCount):
    completos: int
    anulados: int


class SiteCount(BaseModel):
    id_local: int
    local: str
    total: int
    por_estado: list[StateCount]


class PreventiveSummary(BaseModel):
    total: int
    no_anulados: int
    anulados: int
    cumplimiento: float | None
    por_estado: list[StateCount]
    por_mes: list[PreventiveMonth]


class PreventiveDashboard(BaseModel):
    cliente_id: int | None
    filtros: FiltrosVista
    pagina: Page[PreventiveRecord]
    resumen: PreventiveSummary


class CorrectiveMachineCount(BaseModel):
    maquina_pk: int
    id_maquina: int
    unidad: str | None
    maquina: str
    local: str
    total: int


class CorrectiveRequestWork(BaseModel):
    id_mantenimiento: int
    numero_registro: int
    nro_tarea: int | None
    estado: str | None
    fecha_salida: datetime | None
    periodo_finalizacion: str | None


class CorrectiveRequestProgress(BaseModel):
    id_solicitud: int
    numero_solicitud: str
    unidad: str
    alias: str | None = None
    estado_solicitud: str
    moneda: str | None
    valor_venta: Decimal
    descripcion: str | None
    fecha_solicitud: datetime
    fecha_autorizacion: datetime | None
    total_correctivos: int
    finalizados_periodo: int
    trabajos: list[CorrectiveRequestWork]


class CorrectiveQuoteAmount(BaseModel):
    moneda: str | None
    monto: Decimal


class CorrectiveMonth(MonthCount):
    cotizaciones: list[CorrectiveQuoteAmount]


class CorrectiveSummary(BaseModel):
    total: int
    por_estado: list[StateCount]
    por_sede: list[SiteCount]
    por_mes: list[CorrectiveMonth]
    top_maquinas: list[CorrectiveMachineCount]
    solicitudes: list[CorrectiveRequestProgress]
    total_cotizado: list[CorrectiveQuoteAmount]


class CorrectiveDashboard(BaseModel):
    cliente_id: int | None
    filtros: FiltrosVista
    pagina: Page[CorrectiveRecord]
    resumen: CorrectiveSummary
