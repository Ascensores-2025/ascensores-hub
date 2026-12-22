from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from src.schemas.maintenance import (
    CorrectiveDashboard, CorrectiveRecord, CorrectiveRequestProgress, CorrectiveSummary, Page,
    PreventiveDashboard, PreventiveRecord, PreventiveSummary,
)
from src.schemas.portal import Llamada, MantenimientoCorrectivo, MantenimientoPreventivo, Maquina
from src.schemas.dashboard import EmergencyDashboard, EmergencyMetrics, EmergencyRow, Overview, OverviewWithFilters
from src.services import dashboard_service, portal_service
from src.services import preventivo_service, correctivo_service, exportacion_service
from .dependencies import CurrentUser, Database

router = APIRouter(tags=["portal"])
YearMonth = Annotated[str, StringConstraints(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]
CalendarYear = Annotated[int, Field(ge=1900, le=2200)]
PositiveId = Annotated[int, Field(gt=0)]
PreventiveSort = Literal["numero_registro", "servicio", "fecha_periodo", "estado", "cliente", "local", "maquina", "tecnico", "supervisor"]


@router.get("/elevators", response_model=list[Maquina], response_model_exclude_none=True)
def list_elevators(db: Database, user: CurrentUser):
    return portal_service.list_activity(db, user, "elevators", "maquinas")


@router.get("/emergencies", response_model=list[Llamada], response_model_exclude_none=True)
def list_emergencies(db: Database, user: CurrentUser):
    return portal_service.list_activity(db, user, "emergencies", "emergencias")


@router.get("/preventive_maintenance", response_model=list[MantenimientoPreventivo], response_model_exclude_none=True)
def list_preventive_maintenance(db: Database, user: CurrentUser):
    return portal_service.list_activity(db, user, "preventive_maintenance", "preventivos")


class SummaryFilters(BaseModel):
    cliente_ids: list[PositiveId] | None = None
    local_ids: list[PositiveId] | None = None
    periodos: list[YearMonth] | None = None

    def repository_filters(self):
        filters = self.model_dump()
        filters["local_filter_ids"] = filters.pop("local_ids")
        if "q" in filters:
            filters["search"] = filters.pop("q")
        return filters


class ActivityPageFilters(SummaryFilters):
    limit: int = Field(24, ge=1, le=100)
    offset: int = Field(0, ge=0)
    maquina_ids: list[PositiveId] | None = None
    estados: list[str] | None = None
    numero_registro: str | None = None
    nro_tarea: str | None = None
    tecnico: str | None = None
    supervisor: str | None = None
    q: str | None = None
    fecha_desde: date | None = None
    fecha_hasta: date | None = None
    sort_order: Literal["asc", "desc"] = "desc"


class PreventivePageFilters(ActivityPageFilters):
    limit: int = Field(6, ge=1, le=100)
    servicio: str | None = None
    sort_by: PreventiveSort = "numero_registro"
    export: bool = False


class CorrectivePageFilters(ActivityPageFilters):
    trabajo: str | None = None
    numero_solicitud: str | None = None
    sort_by: Literal["numero_registro", "nro_tarea", "trabajo", "fecha_periodo", "estado",
                     "cliente", "local", "maquina", "tecnico", "supervisor"] = "numero_registro"


FileFormat = Literal["csv", "xlsx", "pdf"]
ActivityDataset = Literal["preventivos", "correctivos", "emergencias"]
ExportDataset = Literal["preventivos", "correctivos", "emergencias", "maquinas"]


class PreventiveReportFilters(PreventivePageFilters):
    formato: FileFormat


class ExportSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ids: list[PositiveId] = Field(min_length=1, max_length=exportacion_service.LIMIT)


def export_response(content, filename, file_format):
    return Response(content, media_type=exportacion_service.FORMATS[file_format], headers={
        "Content-Disposition": f'attachment; filename="{filename}.{file_format}"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
    })


@router.get("/exports/preventivos/report", response_class=Response)
def preventive_export(db: Database, user: CurrentUser, query: Annotated[PreventiveReportFilters, Query()]):
    filters = query.repository_filters()
    file_format = filters.pop("formato")
    for unused in ("limit", "offset", "export"):
        filters.pop(unused, None)
    return export_response(exportacion_service.preventive_report(db, user, filters, file_format), "mantenimientos-preventivos", file_format)


@router.post("/exports/{dataset}", response_class=Response)
def selected_export(dataset: ExportDataset, payload: ExportSelection, formato: FileFormat, db: Database, user: CurrentUser):
    ids = list(dict.fromkeys(payload.ids))
    return export_response(exportacion_service.selected(db, user, dataset, ids, formato), dataset, formato)


@router.get("/exports/{dataset}/{record_id}/certificate", response_class=Response)
def activity_certificate(dataset: ActivityDataset, record_id: PositiveId, db: Database, user: CurrentUser):
    file = exportacion_service.certificado(db, user, dataset, record_id)
    return export_response(file, f"certificado-{dataset}-{record_id}", "pdf")


@router.get("/exports/{dataset}/tareas/{nro_tarea_of}/certificate", response_class=Response)
def activity_certificate_by_task(dataset: ActivityDataset, nro_tarea_of: PositiveId, db: Database, user: CurrentUser):
    file = exportacion_service.certificado(db, user, dataset, nro_tarea_of=nro_tarea_of)
    return export_response(file, f"certificado-{dataset}-{nro_tarea_of}", "pdf")


@router.get("/exports/machines/{machine_id}/history", response_class=Response)
def history_export(machine_id: PositiveId, db: Database, user: CurrentUser,
                   tipos: Annotated[list[Literal["Preventivo", "Correctivo", "Emergencia"]] | None, Query()] = None):
    return export_response(exportacion_service.machine_history(db, user, machine_id, tipos), f"historial-{machine_id}", "csv")


class PreventiveSummaryFilters(SummaryFilters):
    years: list[CalendarYear] | None = None


class PreventiveDashboardFilters(PreventiveSummaryFilters):
    cliente_ids: list[PositiveId] | None = Field(None, max_length=1)


class CorrectiveSummaryFilters(SummaryFilters):
    maquina_ids: list[PositiveId] | None = None


class CorrectiveDashboardFilters(CorrectiveSummaryFilters):
    cliente_ids: list[PositiveId] | None = Field(None, max_length=1)


@router.get("/preventive_maintenance/dashboard", response_model=PreventiveDashboard)
def preventive_dashboard(db: Database, user: CurrentUser,
                         query: Annotated[PreventiveDashboardFilters, Query()]):
    client_id = query.cliente_ids[0] if query.cliente_ids else None
    return preventivo_service.dashboard(db, user, client_id, query.repository_filters())


@router.get("/preventive_maintenance/page", response_model=Page[PreventiveRecord])
def page_preventive_maintenance(db: Database, user: CurrentUser,
                                query: Annotated[PreventivePageFilters, Query()]):
    return preventivo_service.list_page(db, user, **query.repository_filters())


@router.get("/preventive_maintenance/summary", response_model=PreventiveSummary)
def summary_preventive_maintenance(db: Database, user: CurrentUser,
                                   query: Annotated[PreventiveSummaryFilters, Query()]):
    return preventivo_service.summary(db, user, **query.repository_filters())


@router.get("/corrective_maintenance", response_model=list[MantenimientoCorrectivo], response_model_exclude_none=True)
def list_corrective_maintenance(db: Database, user: CurrentUser):
    return portal_service.list_activity(db, user, "corrective_maintenance", "correctivos")


@router.get("/corrective_maintenance/dashboard", response_model=CorrectiveDashboard)
def corrective_dashboard(db: Database, user: CurrentUser,
                         query: Annotated[CorrectiveDashboardFilters, Query()]):
    client_id = query.cliente_ids[0] if query.cliente_ids else None
    return correctivo_service.dashboard(db, user, client_id, query.repository_filters())


@router.get("/corrective_maintenance/page", response_model=Page[CorrectiveRecord])
def page_corrective_maintenance(db: Database, user: CurrentUser,
                                query: Annotated[CorrectivePageFilters, Query()]):
    return correctivo_service.list_page(db, user, **query.repository_filters())


@router.get("/corrective_maintenance/summary", response_model=CorrectiveSummary)
def summary_corrective_maintenance(db: Database, user: CurrentUser,
                                   query: Annotated[CorrectiveSummaryFilters, Query()]):
    return correctivo_service.summary(db, user, **query.repository_filters())


@router.get("/corrective_maintenance/requests/{request_id}", response_model=CorrectiveRequestProgress | None)
def corrective_request_detail(db: Database, user: CurrentUser, request_id: PositiveId,
                              query: Annotated[CorrectiveSummaryFilters, Query()]):
    return correctivo_service.request_detail(db, user, request_id, **query.repository_filters())


@router.get("/emergencies/dashboard", response_model=EmergencyDashboard)
def emergency_dashboard(db: Database, user: CurrentUser, cliente_id: PositiveId | None = None,
                        anios: list[CalendarYear] | None = Query(None),
                        meses: list[Annotated[int, Field(ge=1, le=12)]] | None = Query(None)):
    return dashboard_service.emergency_dashboard(db, user, cliente_id, anios, meses)


@router.get("/emergencies/page", response_model=Page[EmergencyRow])
def page_emergencies(db: Database, user: CurrentUser, cliente_id: PositiveId | None = None,
                     anios: list[CalendarYear] | None = Query(None),
                     meses: list[Annotated[int, Field(ge=1, le=12)]] | None = Query(None),
                     limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0)):
    return dashboard_service.emergency_page(db, user, cliente_id, limit, offset, anios, meses)


@router.get("/overview", response_model=OverviewWithFilters | Overview)
def overview(db: Database, user: CurrentUser, periodo: Annotated[str, StringConstraints(pattern=r"^(19|20|21|22)\d{2}-(0[1-9]|1[0-2])$")],
             cliente_id: PositiveId | None = None,
             local_ids: list[PositiveId] | None = Query(None), incluir_filtros: bool = False):
    if incluir_filtros:
        return dashboard_service.overview_with_filters(db, user, cliente_id, local_ids, periodo)
    return dashboard_service.overview(db, user, cliente_id, local_ids, periodo)

class EmergencyMetricFilters(BaseModel):
    cliente_id: PositiveId | None = None
    local_ids: list[PositiveId] | None = None
    maquina_ids: list[str] | None = None
    anios: list[CalendarYear] | None = None
    meses: list[Annotated[int, Field(ge=1, le=12)]] | None = None
    dias: list[Annotated[int, Field(ge=1, le=31)]] | None = None
    estados: list[str] | None = None
    tipo: list[str] | None = None
    grupo: list[str] | None = None
    subgrupo: list[str] | None = None
    elemento_utilizado: list[str] | None = None
    q: str | None = Field(None, max_length=500)


@router.get("/emergencies/summary", response_model=EmergencyMetrics)
def summary_emergencies(db: Database, user: CurrentUser,
                        query: Annotated[EmergencyMetricFilters, Query()]):
    return dashboard_service.emergency_metrics(db, user, query.model_dump())
