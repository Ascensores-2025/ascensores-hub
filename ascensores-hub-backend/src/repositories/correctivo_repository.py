from datetime import datetime
from zoneinfo import ZoneInfo

from src.repositories import filtros_repository

from sqlalchemy import BigInteger, DateTime, Integer, Numeric, String, and_, cast, column, func, select, table, text, true
from sqlalchemy.dialects.postgresql import aggregate_order_by

from src.models.clientes.cliente import Cliente
from src.models.clientes.local import Local
from src.models.maquina import Maquina
from src.repositories.maquina_repository import known_unit_location


LIMA = ZoneInfo("America/Lima")
UNAUTHORIZED_DATE = datetime(1900, 1, 1)
v = table(
    "vw_correctivos",
    column("id_mantenimiento", BigInteger), column("numero_registro", BigInteger),
    column("unidad", String), column("maquina_pk", Integer), column("id_maquina", Integer),
    column("maquina", String), column("id_local", Integer), column("local", String),
    column("id_cliente", String), column("cliente_id", Integer), column("cliente", String),
    column("id_contrato", String), column("distrito", String),
    column("id_estado_mantenimiento", Integer), column("estado", String),
    column("tecnico", String), column("supervisor", String),
    column("fecha_creacion", DateTime(timezone=True)),
    column("fecha_llegada", DateTime(timezone=True)), column("fecha_salida", DateTime(timezone=True)),
    column("fecha_periodo", DateTime(timezone=True)), column("origen_fecha_periodo", String),
    column("trabajo", String), column("observacion", String), column("nro_tarea", BigInteger), column("tipo_correctivo", String),
    column("id_solicitud", Integer), column("numero_solicitud", String),
    column("fecha_autorizacion", DateTime(timezone=True)),
)

negociacion = table(
    "negociacion", column("id_solicitud", Integer), column("numero_solicitud", String),
    column("unidad", String), column("estado_solicitud", String), column("moneda", String),
    column("valor_venta", Numeric), column("descripcion", String),
    column("fecha_solicitud", DateTime), column("fecha_autorizacion", DateTime),
)

SORT_COLUMNS = {
    "numero_registro": v.c.numero_registro, "nro_tarea": v.c.nro_tarea, "trabajo": v.c.trabajo,
    "fecha_periodo": v.c.fecha_periodo, "estado": v.c.estado, "cliente": v.c.cliente,
    "local": v.c.local, "maquina": v.c.maquina, "tecnico": v.c.tecnico,
    "supervisor": v.c.supervisor,
}


def _filters(local_ids, *, cliente_ids=None, local_filter_ids=None, maquina_ids=None,
             periodos=None, estados=None, unidad=None, tecnico=None, supervisor=None,
             fecha_desde=None, fecha_hasta=None, numero_registro=None, nro_tarea=None,
             numero_solicitud=None, trabajo=None, search=None):
    conditions = filtros_repository.activity_conditions(
        v, local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids,
        maquina_ids=maquina_ids, periodos=periodos, estados=estados, unidad=unidad,
        tecnico=tecnico, supervisor=supervisor, fecha_desde=fecha_desde, fecha_hasta=fecha_hasta,
    )
    if numero_registro:
        conditions.append(cast(v.c.numero_registro, String).ilike(f"%{numero_registro}%"))
    if nro_tarea:
        conditions.append(cast(v.c.nro_tarea, String).ilike(f"%{nro_tarea}%"))
    if numero_solicitud:
        conditions.append(v.c.numero_solicitud.ilike(f"%{numero_solicitud}%"))
    if trabajo:
        conditions.append(v.c.trabajo.ilike(f"%{trabajo}%"))
    if search:
        conditions.append(and_(
            cast(v.c.numero_registro, String).ilike(f"%{search}%")
            | cast(v.c.nro_tarea, String).ilike(f"%{search}%")
            | v.c.numero_solicitud.ilike(f"%{search}%")
            | v.c.trabajo.ilike(f"%{search}%")
            | v.c.maquina.ilike(f"%{search}%")
            | v.c.unidad.ilike(f"%{search}%")
            | v.c.local.ilike(f"%{search}%")
        ))
    return conditions


def list_page(db, local_ids, *, limit, offset, cliente_ids=None, local_filter_ids=None,
              maquina_ids=None, periodos=None, estados=None, unidad=None, tecnico=None,
              supervisor=None, fecha_desde=None, fecha_hasta=None, search=None,
              numero_registro=None, nro_tarea=None, numero_solicitud=None, trabajo=None,
              sort_by="numero_registro", sort_order="desc"):
    conditions = _filters(
        local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids,
        maquina_ids=maquina_ids, periodos=periodos, estados=estados, unidad=unidad,
        tecnico=tecnico, supervisor=supervisor, fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta, numero_registro=numero_registro, nro_tarea=nro_tarea,
        numero_solicitud=numero_solicitud, trabajo=trabajo, search=search,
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
        "WHERE es_correctivo = true AND eliminado = false ORDER BY estado, id_estado_mantenimiento"
    )).mappings().all()
    return [dict(row) for row in rows]


def _lima_month(date_column):
    return func.to_char(date_column.op("AT TIME ZONE")("America/Lima"), "YYYY-MM")


def _negotiations(local_ids, *, cliente_ids=None, local_filter_ids=None, maquina_ids=None):
    machine = (
        select(Maquina.id, Maquina.id_local, Maquina.alias)
        .where(Maquina.unidad == negociacion.c.unidad, Maquina.eliminado.is_(False))
        .order_by(Maquina.id.desc()).limit(1).lateral()
    )
    authorization = func.nullif(negociacion.c.fecha_autorizacion, UNAUTHORIZED_DATE)
    query = (
        select(*negociacion.c, func.nullif(func.btrim(machine.c.alias), "").label("alias"),
               authorization.label("autorizacion_local"))
        .select_from(negociacion)
        .join(machine, true())
        .join(Local, Local.id_local == machine.c.id_local)
        .join(Cliente, Cliente.id_cliente == Local.id_cliente)
        .where(Local.id_local.in_(local_ids), Local.eliminado.is_(False), Cliente.eliminado.is_(False),
               known_unit_location(negociacion.c.unidad, machine.c.id_local))
    )
    for field, ids in ((Cliente.id, cliente_ids), (Local.id_local, local_filter_ids), (machine.c.id, maquina_ids)):
        if ids:
            query = query.where(field.in_(ids))
    return query.subquery()


def negotiation_years(db, local_ids):
    scoped = _negotiations(local_ids)
    return set(db.scalars(select(cast(func.extract("year", scoped.c.autorizacion_local), Integer)).distinct()
                          .where(scoped.c.autorizacion_local.is_not(None))))


def _monthly_quotes(db, scoped, periods):
    month = func.to_char(scoped.c.autorizacion_local, "YYYY-MM")
    rows = db.execute(
        select(month.label("periodo"), scoped.c.moneda, func.sum(scoped.c.valor_venta).label("monto"))
        .where(month.in_(periods))
        .group_by(month, scoped.c.moneda)
        .order_by(month, scoped.c.moneda)
    ).mappings()
    quotes = {}
    for row in rows:
        quotes.setdefault(row["periodo"], []).append({"moneda": row["moneda"], "monto": row["monto"]})
    return quotes


def _request_progress(db, scoped, periodos, *, request_id=None):
    candidates = select(scoped)
    if request_id is not None:
        candidates = candidates.where(scoped.c.id_solicitud == request_id)
    else:
        candidates = candidates.where(scoped.c.autorizacion_local.is_not(None))
        if periodos:
            candidates = candidates.where(func.to_char(scoped.c.autorizacion_local, "YYYY-MM").in_(periodos))
    candidates = candidates.cte()
    completed_month = _lima_month(v.c.fecha_salida)
    completed = v.c.fecha_salida.is_not(None)
    if periodos:
        completed = completed_month.in_(periodos)
    completed_count = func.count().filter(completed)
    work = func.jsonb_build_object(
        "id_mantenimiento", v.c.id_mantenimiento,
        "numero_registro", v.c.numero_registro,
        "nro_tarea", v.c.nro_tarea,
        "estado", v.c.estado,
        "fecha_salida", v.c.fecha_salida,
        "periodo_finalizacion", completed_month,
    )
    ordered_work = func.jsonb_agg(aggregate_order_by(
        work, v.c.fecha_salida.asc().nulls_last(), v.c.fecha_creacion.asc(), v.c.id_mantenimiento.asc(),
    )).label("trabajos")
    grouped = (
        select(
            v.c.id_solicitud, v.c.unidad,
            func.count().label("total_correctivos"),
            completed_count.label("finalizados_periodo"),
            ordered_work,
        )
        .join(candidates, and_(v.c.id_solicitud == candidates.c.id_solicitud, v.c.unidad == candidates.c.unidad))
        .group_by(v.c.id_solicitud, v.c.unidad)
    )
    progress = grouped.subquery()
    rows = db.execute(
        select(
            candidates.c.id_solicitud, candidates.c.numero_solicitud, candidates.c.unidad, candidates.c.alias,
            candidates.c.estado_solicitud, candidates.c.moneda, candidates.c.valor_venta, candidates.c.descripcion,
            func.timezone("America/Lima", candidates.c.fecha_solicitud).label("fecha_solicitud"),
            func.timezone("America/Lima", candidates.c.autorizacion_local).label("fecha_autorizacion"),
            func.coalesce(progress.c.total_correctivos, 0).label("total_correctivos"),
            func.coalesce(progress.c.finalizados_periodo, 0).label("finalizados_periodo"),
            func.coalesce(progress.c.trabajos, text("'[]'::jsonb")).label("trabajos"),
        )
        .outerjoin(progress, and_(progress.c.id_solicitud == candidates.c.id_solicitud,
                                  progress.c.unidad == candidates.c.unidad))
        .order_by(candidates.c.autorizacion_local.desc(), candidates.c.id_solicitud.desc())
    ).mappings().all()
    return [dict(row) for row in rows]


def request_detail(db, local_ids, request_id, *, periodos=None, **filters):
    rows = _request_progress(db, _negotiations(local_ids, **filters), periodos, request_id=request_id)
    return rows[0] if rows else None


def summary(db, local_ids, *, cliente_ids=None, local_filter_ids=None, periodos=None, maquina_ids=None):
    context = _filters(local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids)
    conditions = _filters(local_ids, cliente_ids=cliente_ids,
                          local_filter_ids=local_filter_ids, periodos=periodos)
    grouped = db.execute(select(v.c.id_local, v.c.local, v.c.id_estado_mantenimiento,
                                v.c.estado, func.count().label("total"))
                         .where(*conditions).group_by(v.c.id_local, v.c.local,
                                                      v.c.id_estado_mantenimiento, v.c.estado)).mappings().all()
    states = _catalog_states(db)
    totals_by_state = {}
    sites = {}
    for row in grouped:
        key = (row["id_estado_mantenimiento"], row["estado"])
        totals_by_state[key] = totals_by_state.get(key, 0) + row["total"]
        site = sites.setdefault((row["id_local"], row["local"]), {"total": 0, "states": {}})
        site["total"] += row["total"]
        site["states"][key] = site["states"].get(key, 0) + row["total"]

    def state_counts(counts):
        return [{**state, "total": counts.get((state["id_estado_mantenimiento"], state["estado"]), 0)}
                for state in states]

    por_sede = [{"id_local": site_id, "local": name, "total": data["total"],
                 "por_estado": state_counts(data["states"])}
                for (site_id, name), data in sorted(sites.items())]
    now = datetime.now(LIMA)
    index = now.year * 12 + now.month - 1
    periods = [f"{i // 12:04d}-{i % 12 + 1:02d}" for i in range(index - 11, index + 1)]
    month = _lima_month(v.c.fecha_periodo)
    months = db.execute(select(month.label("periodo"), func.count().label("total"))
                        .where(*context, month.in_(periods)).group_by(month)).mappings().all()
    counts = {r["periodo"]: r["total"] for r in months}
    scoped = _negotiations(local_ids, cliente_ids=cliente_ids, local_filter_ids=local_filter_ids,
                           maquina_ids=maquina_ids)
    quotes = _monthly_quotes(db, scoped, periods)
    requests = _request_progress(db, scoped, periodos)
    totals_by_currency = {}
    for request in requests:
        currency = request["moneda"]
        totals_by_currency[currency] = totals_by_currency.get(currency, 0) + request["valor_venta"]
    machine_columns = (v.c.maquina_pk, v.c.id_maquina, v.c.unidad, v.c.maquina, v.c.local)
    machine_total = func.count().label("total")
    machines = db.execute(
        select(*machine_columns, machine_total).where(*conditions)
        .group_by(*machine_columns).order_by(machine_total.desc(), v.c.maquina_pk).limit(5)
    ).mappings().all()
    return {"total": sum(r["total"] for r in grouped), "por_estado": state_counts(totals_by_state),
            "por_sede": por_sede,
            "por_mes": [{"periodo": p, "total": counts.get(p, 0), "cotizaciones": quotes.get(p, [])}
                        for p in periods],
            "top_maquinas": [dict(row) for row in machines],
            "solicitudes": requests,
            "total_cotizado": [{"moneda": currency, "monto": amount}
                               for currency, amount in totals_by_currency.items()]}

