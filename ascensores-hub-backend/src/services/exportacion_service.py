import csv
import re
from io import BytesIO, StringIO
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, TableStyle
from src.core import error_codes as errors
from src.errors import AppError
from src.repositories import acceso_repository, correctivo_repository, dashboard_repository, exportacion_repository, persistence, preventivo_repository
from src.services import certificados_service, maquina_service
from src.services.auditoria_service import record_event


LIMIT = 5000
FORMATS = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pdf": "application/pdf",
}

ACTIVITIES = {
    "preventivos": (preventivo_repository.v, "id_mantenimiento", "Mantenimientos preventivos", {
        "nro_tarea": "N° de tarea", "fecha_periodo": "Fecha", "cliente": "Cliente", "local": "Locación",
        "unidad": "Unidad", "maquina": "Equipo", "servicio": "Servicio", "estado": "Estado",
        "tecnico": "Técnico", "supervisor": "Supervisor", "observacion": "Observación",
    }),
    "correctivos": (correctivo_repository.v, "id_mantenimiento", "Mantenimientos correctivos", {
        "numero_registro": "N° de registro", "nro_tarea": "N° de tarea", "fecha_periodo": "Fecha",
        "cliente": "Cliente", "local": "Locación", "unidad": "Unidad", "maquina": "Equipo",
        "trabajo": "Trabajo", "estado": "Estado", "tecnico": "Técnico", "supervisor": "Supervisor",
        "observacion": "Observación",
    }),
    "emergencias": (dashboard_repository.emergencies, "id", "Llamadas de emergencia", {
        "ticket": "N° de llamada", "fecha": "Fecha", "locacion": "Locación", "codigo_maquina": "Unidad",
        "ubicacion_maquina": "Ubicación", "reclamo": "Reclamo", "estado": "Estado",
        "mecanico_emergencia": "Técnico", "minutos": "Minutos", "observacion": "Observación",
    }),
}
INVENTORY = {"unidad": "Código del equipo", "alias": "Ubicación", "nombre": "Locación", "marca": "Marca",
             "modelo": "Modelo", "estado_maquina": "Estado"}
HISTORY = {"numero_registro": "Registro", "nro_tarea_of": "Tarea", "tipo": "Tipo", "fecha": "Fecha",
           "detalle": "Detalle", "estado": "Estado", "tecnico": "Técnico", "supervisor": "Supervisor"}


def require_export_rows(rows, scope, requested=None):
    if requested is not None and {row["record_id"] for row in rows} != requested:
        raise AppError(errors.ACCESS_DENIED)
    if any(row["id_local"] not in scope.exportable for row in rows):
        raise AppError(errors.ACCESS_DENIED)
    return rows


def _audit(db, user, dataset, allowed):
    record_event(db, user, "exportacion.descargar", "permitido" if allowed else "denegado", detalle={"vista": dataset})


@persistence.persist_result
def selected(db, user, dataset, ids, file_format):
    scope = acceso_repository.resolve_scope(db, user, dataset)
    try:
        if dataset == "maquinas":
            title, columns = "Inventario de ascensores", INVENTORY
            rows = exportacion_repository.inventory_rows(db, scope.local_ids, ids)
        else:
            projection, identifier, title, columns = ACTIVITIES[dataset]
            rows = exportacion_repository.activity_rows(db, projection, identifier, columns, scope.local_ids, ids)
        require_export_rows(rows, scope, set(ids))
    except AppError:
        _audit(db, user, dataset, False)
        raise
    headers = list(columns.values())
    body = [[row[key] for key in columns] for row in rows]
    file = render_document(file_format, title, headers, body)
    _audit(db, user, dataset, True)
    return file


@persistence.persist_result
def certificado(db, user, dataset, record_id=None, *, nro_tarea_of=None):
    scope = acceso_repository.resolve_scope(db, user, dataset)
    projection, identifier, _, _ = ACTIVITIES[dataset]
    campo_tarea = "ticket" if dataset == "emergencias" else "nro_tarea"
    try:
        if nro_tarea_of is None:
            rows = exportacion_repository.activity_rows(db, projection, identifier, (campo_tarea,), scope.local_ids, [record_id])
            row = require_export_rows(rows, scope, {record_id})[0]
        else:
            row = exportacion_repository.certificate_row_by_task(
                db, projection, identifier, campo_tarea, scope.local_ids, nro_tarea_of,
            )
            if row is None:
                raise AppError(errors.ACCESS_DENIED)
            require_export_rows([row], scope)
    except AppError:
        _audit(db, user, dataset, False)
        raise

    numero = str(row[campo_tarea])
    if not re.fullmatch(r"[0-9]+", numero) or exportacion_repository.tarea_compartida(db, int(row["record_id"]), int(numero)):
        raise AppError(errors.CERTIFICATE_NOT_FOUND)
    file = certificados_service.leer_certificado(numero)
    _audit(db, user, dataset, True)
    return file


@persistence.persist_result
def preventive_report(db, user, filters, file_format):
    scope = acceso_repository.resolve_scope(db, user, "preventivos", filters.get("cliente_ids"))
    requested_locals = set(filters.get("local_filter_ids") or ())
    requested_clients = set(filters.get("cliente_ids") or ())
    try:
        if requested_locals.difference(scope.local_ids) or requested_clients.difference(client.id for client in scope.clients):
            raise AppError(errors.ACCESS_DENIED)
        task = filters.pop("nro_tarea", None)
        if task:
            filters["numero_registro"] = task
        page = preventivo_repository.list_page(db, scope.local_ids, limit=LIMIT + 1, offset=0, **filters)
        if len(page["items"]) > LIMIT or page["total"] > LIMIT:
            raise AppError(errors.ErrorCode("EXPORT_LIMIT", "Reduce los filtros para exportar hasta 5000 registros.", 422))
        rows = require_export_rows(page["items"], scope)
    except AppError:
        _audit(db, user, "preventivos", False)
        raise
    _, _, title, columns = ACTIVITIES["preventivos"]
    file = render_document(file_format, title, list(columns.values()), [[row[key] for key in columns] for row in rows])
    _audit(db, user, "preventivos", True)
    return file


@persistence.persist_result
def machine_history(db, user, machine_id, types):
    scope = acceso_repository.resolve_scope(db, user, "maquinas")
    try:
        machine = maquina_service.get_machine(db, user, machine_id)
        require_export_rows([{"id_local": machine.id_local}], scope)
        history = [row.model_dump() for row in machine.historial if not types or row.tipo in types]
        for kind, view in maquina_service.HISTORY_VIEWS.items():
            if any(row["tipo"] == kind for row in history):
                allowed = acceso_repository.resolve_scope(db, user, view)
                require_export_rows([{"id_local": machine.id_local}], allowed)
    except AppError:
        _audit(db, user, "maquinas", False)
        raise AppError(errors.ACCESS_DENIED) from None
    file = render_document("csv", "Historial de máquina", list(HISTORY.values()),
                           [[row[key] for key in HISTORY] for row in history])
    _audit(db, user, "maquinas", True)
    return file


def _cell_text(value):
    return "" if value is None else str(value)


def render_document(file_format, title, headers, rows):
    values = [[_cell_text(value) for value in row] for row in (headers, *rows)]
    if file_format == "csv":
        result = StringIO(newline="")
        writer = csv.writer(result)
        for row in values:
            writer.writerow([f"'{value}" if value.lstrip().startswith(("=", "+", "-", "@"))
                             or value.startswith(("\t", "\r", "\n")) else value for value in row])
        return result.getvalue().encode("utf-8-sig")
    result = BytesIO()
    if file_format == "xlsx":
        workbook = Workbook(write_only=True)
        sheet = workbook.create_sheet("Informe")
        for row in values:
            cells = []
            for value in row:
                clean = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", value)
                cell = WriteOnlyCell(sheet, value=clean)
                cell.data_type = "s"
                cells.append(cell)
            sheet.append(cells)
        workbook.save(result)
        return result.getvalue()
    styles = getSampleStyleSheet()
    styles["BodyText"].fontSize = 8
    styles["BodyText"].leading = 10
    pagesize = landscape(A4) if len(headers) > 5 else A4
    document = SimpleDocTemplate(result, pagesize=pagesize, title=title, leftMargin=28, rightMargin=28)
    table = LongTable([[Paragraph(escape(value).replace("\n", "<br/>"), styles["BodyText"]) for value in row]
                       for row in values], colWidths=[(document.width - 12) / len(headers)] * len(headers),
                      repeatRows=1, splitInRow=1)
    table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#DFEAF4")),
                               ("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.lightgrey)]))
    document.build([Paragraph(escape(title), styles["Title"]), table])
    return result.getvalue()
