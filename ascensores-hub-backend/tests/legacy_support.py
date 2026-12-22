"""Test-only DDL for the preserved first-generation portal projections."""

from sqlalchemy import Boolean, Column, ForeignKey, String, Table
from sqlalchemy.dialects.postgresql import ARRAY, JSONB

from src.models.activity import metadata

legacy_usuario_portal = Table(
    "usuario_portal", metadata,
    Column("id", String, primary_key=True),
    Column("nombre", String, nullable=False),
    Column("apellido", String),
    Column("correo", String),
    Column("nombre_usuario", String, nullable=False),
    Column("rol", String, nullable=False),
    Column("rol_cliente", String),
    Column("id_cliente", String, ForeignKey("legacy_cliente.id")),
    Column("locaciones", ARRAY(String), nullable=False),
    Column("vistas_por_locacion", JSONB, nullable=False),
    Column("activo", Boolean, nullable=False),
    Column("contrasena_hash", String, nullable=False),
)


def create_legacy_tables(engine):
    metadata.create_all(engine)
