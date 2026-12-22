from datetime import datetime
from zoneinfo import ZoneInfo

from src.repositories import filtros_repository

from sqlalchemy import BigInteger, DateTime, Integer, String, and_, cast, column, func, select, table, text


LIMA = ZoneInfo("America/Lima")
v = table(
    "vw_preventivos",
    column("id_mantenimiento", BigInteger), column("numero_registro", BigInteger),
    column("unidad", String), column("maquina_pk", Integer), column("id_maquina", Integer),
    column("maquina", String), column("id_local", Integer), column("local", String),
    column("id_cliente", String), column("cliente_id", Integer), column("cliente", String),
    column("id_contrato", String), column("tipo_mantenimiento", String),
    column("id_estado_mantenimiento", Integer), column("estado", String),
    column("tecnico", String), column("supervisor", String),
    column("fecha_creacion", DateTime(timezone=True)), column("fecha_emision", DateTime(timezone=True)),
    column("fecha_llegada", DateTime(timezone=True)), column("fecha_salida", DateTime(timezone=True)),
    column("fecha_prog_inicio", DateTime(timezone=True)), column("fecha_prog_fin", DateTime(timezone=True)),
    column("fecha_periodo", DateTime(timezone=True)), column("origen_fecha_periodo", String),
    column("servicio", String), column("observacion", String), column("nro_tarea", BigInteger),
)

SORT_COLUMNS = {
    "numero_registro": v.c.nro_tarea, "servicio": v.c.servicio,
    "fecha_periodo": v.c.fecha_periodo, "estado": v.c.estado, "cliente": v.c.cliente,
    "local": v.c.local, "maquina": v.c.maquina, "tecnico": v.c.tecnico,
    "supervisor": v.c.supervisor,
}


def _filters(local_ids, *, cliente_ids=None, local_filter_ids=None, maquina_ids=None,
             periodos=None, estados=None, unidad=None, tecnico=None, supervisor=None,
             fecha_desde=None, fecha_hasta=None, numero_registro=None, servicio=None, search=None):
    conditions = filtros_repository.activity_conditions(
        v, local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids,
        maquina_ids=maquina_ids, periodos=periodos, estados=estados, unidad=unidad,
        tecnico=tecnico, supervisor=supervisor, fecha_desde=fecha_desde, fecha_hasta=fecha_hasta,
    )
    if numero_registro:
        conditions.append(cast(v.c.nro_tarea, String).ilike(f"%{numero_registro}%"))
    if servicio:
        conditions.append(v.c.servicio.ilike(f"%{servicio}%"))
    if search:
        conditions.append(and_(
            cast(v.c.nro_tarea, String).ilike(f"%{search}%")
            | v.c.servicio.ilike(f"%{search}%")
            | v.c.maquina.ilike(f"%{search}%")
            | v.c.unidad.ilike(f"%{search}%")
            | v.c.local.ilike(f"%{search}%")
        ))
    return conditions


def list_page(db, local_ids, *, limit, offset, cliente_ids=None, local_filter_ids=None,
              maquina_ids=None, periodos=None, estados=None, unidad=None, tecnico=None,
              supervisor=None, fecha_desde=None, fecha_hasta=None, search=None,
              numero_registro=None, servicio=None, sort_by="numero_registro", sort_order="desc"):
    conditions = _filters(
        local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids,
        maquina_ids=maquina_ids, periodos=periodos, estados=estados, unidad=unidad,
        tecnico=tecnico, supervisor=supervisor, fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta, numero_registro=numero_registro,
        servicio=servicio, search=search,
    )
    total = db.scalar(select(func.count()).select_from(v).where(*conditions)) or 0
    sort_column = SORT_COLUMNS[sort_by]
    ordering = sort_column.asc() if sort_order == "asc" else sort_column.desc()
    rows = db.execute(select(*v.c).where(*conditions).order_by(
        ordering, v.c.id_mantenimiento.desc()).limit(limit).offset(offset)).mappings().all()
    return {"items": [dict(row) for row in rows], "total": total, "limit": limit, "offset": offset}


def _catalog_states(db):
    rows = db.execute(text(
        "SELECT id_estado_mantenimiento, estado FROM estado_mantenimiento "
        "WHERE es_preventivo = true AND eliminado = false ORDER BY estado, id_estado_mantenimiento"
    )).mappings().all()
    return [dict(row) for row in rows]


def summary(db, local_ids, *, cliente_ids=None, local_filter_ids=None, periodos=None, years=None):
    context = _filters(local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids)
    metrics_conditions = _filters(local_ids, cliente_ids=cliente_ids,
                                  local_filter_ids=local_filter_ids, periodos=periodos)
    # One grouped scan supplies total, completion and annulment counts, including null states.
    grouped = db.execute(select(
        v.c.id_estado_mantenimiento, v.c.estado, func.count().label("total"),
    ).where(*metrics_conditions).group_by(v.c.id_estado_mantenimiento, v.c.estado)).mappings().all()
    counts = {(row["id_estado_mantenimiento"], row["estado"]): row["total"] for row in grouped}
    total = sum(counts.values())
    anulados = sum(count for (_, estado), count in counts.items() if estado == "Anulado")
    completos = sum(count for (_, estado), count in counts.items() if estado in ("Completo", "Completado"))
    no_anulados = total - anulados
    states = _catalog_states(db)
    por_estado = [{**state, "total": counts.get((state["id_estado_mantenimiento"], state["estado"]), 0)}
                  for state in states]

    year_expr = cast(func.extract("year", v.c.fecha_periodo.op("AT TIME ZONE")("America/Lima")), Integer)
    if years:
        selected_years = sorted(set(years))
    else:
        selected_years = sorted(set(db.scalars(select(year_expr).where(*context).distinct())))
        if not selected_years:
            selected_years = [datetime.now(LIMA).year]
    months = db.execute(select(
        func.to_char(v.c.fecha_periodo.op("AT TIME ZONE")("America/Lima"), "YYYY-MM").label("periodo"),
        func.count().label("total"),
        func.count().filter(v.c.estado.in_(("Completo", "Completado"))).label("completos"),
        func.count().filter(v.c.estado == "Anulado").label("anulados"),
    ).where(*context, year_expr.in_(selected_years)).group_by("periodo")).mappings().all()
    month_counts = {row["periodo"]: dict(row) for row in months}
    por_mes = [month_counts.get(f"{year:04d}-{month:02d}", {
        "periodo": f"{year:04d}-{month:02d}", "total": 0, "completos": 0, "anulados": 0,
    }) for year in selected_years for month in range(1, 13)]
    return {
        "total": total, "no_anulados": no_anulados, "anulados": anulados,
        "cumplimiento": completos / no_anulados * 100 if no_anulados else None,
        "por_estado": por_estado, "por_mes": por_mes,
    }

