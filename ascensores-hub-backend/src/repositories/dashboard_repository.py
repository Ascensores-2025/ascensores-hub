from sqlalchemy import BigInteger, JSON, Integer, String, cast, column, func, literal, select, table, text
from src.models.maquina import Maquina
from src.repositories.maquina_repository import known_unit_location


emergencies = table("vw_emergencias", *(column(name) for name in (
    "id", "ticket", "id_maquina", "codigo_maquina", "ubicacion_maquina", "id_cliente", "id_local",
    "locacion", "fecha", "tipo", "grupo", "subgrupo", "estado", "minutos", "elemento_utilizado",
    "observacion", "estado_operativo", "reclamo", "mecanico_emergencia", "tipo_reclamo_final",
    "id_estado_mantenimiento", "estado_catalogo", "id_estado_llamada",
)))
overview_view = table("vw_resumen", *(column(name) for name in (
    "id", "ticket", "id_maquina", "id_local", "locacion", "fecha", "tipo", "id_estado_mantenimiento", "estado",
)))


def _known_projection_location(projection):
    c = projection.c
    if projection is emergencies:
        return known_unit_location(c.codigo_maquina, c.id_local)
    machine = select(Maquina.id).where(cast(Maquina.id, String) == c.id_maquina,
                                       Maquina.id_local == c.id_local,
                                       known_unit_location(Maquina.unidad, Maquina.id_local)).correlate(projection)
    return machine.exists()


def emergency_page(db, local_ids, limit, offset, years=None, months=None):
    e = emergencies.c
    lima = e.fecha.op("AT TIME ZONE")("America/Lima")
    conditions = [e.id_local.in_(local_ids), _known_projection_location(emergencies)]
    if years:
        conditions.append(func.extract("year", lima).in_(years))
    if months:
        conditions.append(func.extract("month", lima).in_(months))
    total = db.scalar(select(func.count()).select_from(emergencies).where(*conditions))
    rows = db.execute(select(emergencies).where(*conditions).order_by(e.fecha.desc(), cast(e.id, BigInteger).desc())
                      .limit(limit).offset(offset)).mappings()
    return {"items": [dict(row) for row in rows], "total": total, "limit": limit, "offset": offset}


def dashboard_years(db, view, local_ids):
    projection = emergencies if view == "emergencias" else overview_view
    year = func.extract("year", projection.c.fecha.op("AT TIME ZONE")("America/Lima"))
    return set(db.scalars(select(cast(year, Integer)).where(projection.c.id_local.in_(local_ids),
                                                             _known_projection_location(projection)).distinct()))


def emergency_states(db):
    return list(db.scalars(text("""
        SELECT estado FROM estado_mantenimiento
        WHERE es_llamada AND NOT eliminado ORDER BY id_estado_mantenimiento
    """)))


def json_rows(rows):
    return select(func.coalesce(func.json_agg(rows.table_valued()), cast(literal("[]"), JSON))).scalar_subquery()


def emergency_metrics(db, local_ids, filters):
    e = emergencies.c
    lima = e.fecha.op("AT TIME ZONE")("America/Lima")
    day = func.extract("day", lima)
    status = e.estado_catalogo
    categories = {"tipo": e.tipo, "grupo": e.grupo, "subgrupo": e.subgrupo,
                  "elemento_utilizado": e.elemento_utilizado}
    dimensions = {"anios": func.extract("year", lima), "meses": func.extract("month", lima),
                  "dias": day, "maquina_ids": e.id_maquina, "estados": status, **categories}

    def normalize(value):
        return func.translate(func.lower(value), "áéíóúüñ", "aeiouun")

    search = (filters.get("q") or "").strip()
    search_filter = []
    if search:
        haystack = func.concat_ws(" ", e.ticket, e.reclamo, e.id_maquina, e.locacion, e.tipo,
                                  e.grupo, e.subgrupo, e.elemento_utilizado, e.observacion, e.estado, status)
        search_filter.append(func.strpos(normalize(haystack), normalize(search)) > 0)

    def conditions(exclude=None):
        return [expression.in_(filters[key]) for key, expression in dimensions.items()
                if key != exclude and filters.get(key)] + [e.id_local.in_(local_ids), _known_projection_location(emergencies)] + search_filter

    totals = select(func.json_build_object(
        "received", func.count(),
        "attended", func.count().filter(e.id_estado_mantenimiento.in_((2, 3, 4))),
        "open", func.count().filter(e.id_estado_mantenimiento == 1),
        "inoperative", func.count(func.distinct(e.id_maquina)).filter(status == "Parado"),
    )).where(*conditions()).scalar_subquery()
    daily = select(cast(day, Integer).label("day"), func.count().label("count")).where(
        *conditions("dias")).group_by(day).subquery()
    complaint_types = table("tipo_reclamo", column("codigo"), column("reclamo"), column("eliminado"))
    complaint = select(complaint_types.c.reclamo).where(
        complaint_types.c.codigo == e.tipo, complaint_types.c.eliminado.is_(False)
    ).correlate(emergencies).scalar_subquery()
    groups = []
    for key, value in categories.items():
        fields = [value.label("name"), func.count().label("value")]
        if key == "tipo":
            fields.append(func.concat_ws(" - ", value, complaint).label("label"))
        grouped = select(*fields).where(*conditions(key)).group_by(value).subquery()
        groups.append(json_rows(grouped).label(key))
    return db.execute(select(totals.label("totals"), json_rows(daily).label("daily"), *groups)).mappings().one()


def overview(db, local_ids, start, end, history_start, recent_end):
    v = overview_view.c
    authorized = v.id_local.in_(local_ids) & _known_projection_location(overview_view)
    calls = v.tipo == "Emergencia"
    month = func.to_char(v.fecha.op("AT TIME ZONE")("America/Lima"), "YYYY-MM")
    evolution = select(month.label("periodo"), func.count().label("total")).where(
        authorized, calls, v.fecha >= history_start, v.fecha < end).group_by(month).subquery()
    current = (authorized, v.fecha >= start, v.fecha < end)
    call_totals = select(func.json_build_object(
        "total", func.count(), "pendientes", func.count().filter(v.id_estado_mantenimiento == 1),
        "ultima", func.max(v.fecha),
    )).where(*current, calls).scalar_subquery()

    def progress(kind):
        return select(func.json_build_object(
            "total", func.count(), "completados", func.count().filter(v.id_estado_mantenimiento == 24),
        )).where(*current, v.tipo == kind).scalar_subquery()

    recent = select(v.id, v.id_maquina, v.locacion, v.fecha, v.tipo, v.estado, v.id_estado_mantenimiento,
                    func.row_number().over(partition_by=v.tipo, order_by=(v.fecha.desc(), cast(v.id, BigInteger).desc())).label("position")
                    ).where(*current, v.fecha < recent_end).subquery()
    activity = select(recent).where(recent.c.position <= 6).order_by(recent.c.fecha.desc()).subquery()
    statement = select(call_totals.label("llamadas"), json_rows(evolution).label("evolucion"),
                       progress("Preventivo").label("preventivos"), progress("Correctivo").label("correctivos"),
                       json_rows(activity).label("actividad"))
    return db.execute(statement).mappings().one()
