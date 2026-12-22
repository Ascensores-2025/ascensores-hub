"""SQLAlchemy Core mappings for preserved, legacy activity projections."""

from sqlalchemy import ARRAY, Boolean, Column, Date, DateTime, Float, Integer, MetaData, String, Table

metadata = MetaData()

# Security migrations rename the original client table to preserve its rows.
legacy_cliente = Table(
    "legacy_cliente", metadata,
    Column("id", String, primary_key=True), Column("nombre", String, nullable=False),
    Column("ruc", String, nullable=False), Column("locaciones", ARRAY(String), nullable=False),
    Column("activo", Boolean, nullable=False),
)

maquina = Table(
    "legacy_maquina", metadata,
    Column("id", String, primary_key=True), Column("codigo", String, nullable=False),
    Column("nombre", String, nullable=False), Column("marca", String, nullable=False),
    Column("modelo", String, nullable=False), Column("tecnico", String), Column("supervisor", String),
    Column("fecha_instalacion", Date), Column("capacidad_kg", Integer),
    Column("capacidad_personas", Integer), Column("categoria", String), Column("locacion", String, nullable=False),
    Column("id_cliente", String, nullable=False), Column("estado", String, nullable=False),
    Column("fecha_inicio_inoperatividad", Date), Column("ultimo_mantenimiento", Date, nullable=False),
)

llamada = Table(
    "llamada", metadata,
    Column("id", String, primary_key=True), Column("id_maquina", String, nullable=False),
    Column("codigo_maquina", String), Column("ubicacion_maquina", String),
    Column("id_cliente", String, nullable=False), Column("locacion", String, nullable=False),
    Column("fecha", DateTime(timezone=True), nullable=False), Column("tipo", String, nullable=False),
    Column("grupo", String, nullable=False), Column("subgrupo", String, nullable=False),
    Column("estado", String, nullable=False), Column("minutos", Integer, nullable=False),
    Column("elemento_utilizado", String, nullable=False), Column("observacion", String, nullable=False),
    Column("estado_operativo", String, nullable=False), Column("reclamo", String),
    Column("mecanico_emergencia", String), Column("tipo_reclamo_final", String),
)

mantenimiento_preventivo = Table(
    "mantenimiento_preventivo", metadata,
    Column("id", String, primary_key=True), Column("id_maquina", String, nullable=False),
    Column("id_cliente", String, nullable=False), Column("locacion", String, nullable=False),
    Column("fecha", DateTime(timezone=True), nullable=False), Column("estado", String, nullable=False),
    Column("motivo_pendiente", String), Column("tecnico", String, nullable=False),
    Column("supervisor", String), Column("servicio", String), Column("fecha_fin", DateTime(timezone=True)),
    Column("codigo_maquina", String), Column("ubicacion_maquina", String),
)

mantenimiento_correctivo = Table(
    "mantenimiento_correctivo", metadata,
    Column("id", String, primary_key=True), Column("id_maquina", String, nullable=False),
    Column("id_cliente", String, nullable=False), Column("locacion", String, nullable=False),
    Column("distrito", String, nullable=False), Column("fecha", DateTime(timezone=True), nullable=False),
    Column("fecha_fin", DateTime(timezone=True)), Column("descripcion", String, nullable=False),
    Column("estado", String, nullable=False), Column("monto", Float, nullable=False),
    Column("duracion_minutos", Integer), Column("tecnico", String, nullable=False), Column("supervisor", String),
)

ACTIVITY_TABLES = {
    "elevators": maquina,
    "emergencies": llamada,
    "preventive_maintenance": mantenimiento_preventivo,
    "corrective_maintenance": mantenimiento_correctivo,
}

ACTIVITY_COLUMNS = {
    "elevators": tuple(maquina.c.keys()),
    "emergencies": tuple(llamada.c.keys()),
    "preventive_maintenance": tuple(mantenimiento_preventivo.c.keys()),
    "corrective_maintenance": tuple(mantenimiento_correctivo.c.keys()),
}
