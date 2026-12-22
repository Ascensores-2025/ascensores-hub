"""Shared SQLAlchemy registry and server-owned row auditing."""
from __future__ import annotations

from datetime import datetime
from uuid import uuid4
from sqlalchemy import Boolean, DateTime, String, func, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def _new_id() -> str:
    return str(uuid4())


class Base(DeclarativeBase):
    """Declarative base shared by the normalized security models."""

class AuditoriaMixin:
    """Common audit fields; actor foreign keys are enforced by the SQL migrations."""

    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), sort_order=100,
    )
    fecha_actualizacion: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, onupdate=func.now(), sort_order=101,
    )
    fecha_eliminacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), sort_order=102)
    # DDL installs deferred actor FKs after all tables exist; no ORM relationships needed.
    id_usuario_creacion: Mapped[str | None] = mapped_column(String, sort_order=103)
    id_usuario_actualizacion: Mapped[str | None] = mapped_column(String, sort_order=104)
    id_usuario_eliminacion: Mapped[str | None] = mapped_column(String, sort_order=105)
    eliminado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false"), sort_order=106,
    )

