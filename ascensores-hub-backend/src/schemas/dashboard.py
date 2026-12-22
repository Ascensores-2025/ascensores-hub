from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from src.schemas.filtros import FiltrosVista
from src.schemas.maintenance import MonthCount, Page
from src.schemas.portal import Llamada


class EmergencyRow(Llamada):
    model_config = ConfigDict(extra="ignore")
    ticket: str | None
    estado: Literal["Pendiente", "En atención", "Resuelta", "Rechazado"]
    tipo_reclamo_final: str | None
    estado_catalogo: str | None
    id_estado_llamada: int | None
    id_estado_mantenimiento: int | None
    id_local: int
    permite_exportar: bool


class CallTotals(BaseModel):
    total: int
    pendientes: int
    ultima: datetime | None


class Progress(BaseModel):
    total: int
    completados: int


class RecentActivity(BaseModel):
    id: str
    tipo: Literal["Emergencia", "Preventivo", "Correctivo"]
    fecha: datetime
    id_maquina: str
    locacion: str
    estado: str | None
    id_estado_mantenimiento: int | None


class Overview(BaseModel):
    llamadas: CallTotals
    evolucion: list[MonthCount]
    preventivos: Progress
    correctivos: Progress
    actividad: list[RecentActivity]


class OverviewWithFilters(Overview):
    cliente_id: int | None
    filtros: FiltrosVista


class EmergencyTotals(BaseModel):
    received: int
    attended: int
    open: int
    inoperative: int


class DayCount(BaseModel):
    day: int
    count: int


class CategoryCount(BaseModel):
    name: str
    value: int


class ComplaintTypeCount(CategoryCount):
    label: str


class EmergencyMetrics(BaseModel):
    totals: EmergencyTotals
    daily: list[DayCount]
    tipo: list[ComplaintTypeCount]
    grupo: list[CategoryCount]
    subgrupo: list[CategoryCount]
    elemento_utilizado: list[CategoryCount]


class EmergencyDashboard(BaseModel):
    cliente_id: int | None
    filtros: FiltrosVista
    pagina: Page[EmergencyRow]
    metricas: EmergencyMetrics
