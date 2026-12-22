"""AuditLogs persistence mapping."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from ..base import Base, _new_id


class AuditLogs(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint("btrim(accion) <> ''", name="ck_audit_logs_accion_nonblank"),
        CheckConstraint("resultado IN ('permitido', 'denegado', 'error')", name="ck_audit_logs_resultado"),
        CheckConstraint("btrim(id_correlacion) <> ''", name="ck_audit_logs_correlacion_nonblank"),
        CheckConstraint("entidad IS NULL OR btrim(entidad) <> ''", name="ck_audit_logs_entidad_nonblank"),
        Index("ix_audit_logs_id_sesion_fecha_evento", "id_sesion", "fecha_evento"),
        Index("ix_audit_logs_fecha_evento", "fecha_evento"),
        Index("ix_audit_logs_entidad_registro", "entidad", "id_registro"),
    )

    id_audit_log: Mapped[str] = mapped_column(String, primary_key=True, default=_new_id)
    id_sesion: Mapped[str | None] = mapped_column(ForeignKey("sesion.id_sesion"))
    fecha_evento: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    accion: Mapped[str] = mapped_column(String, nullable=False)
    resultado: Mapped[str] = mapped_column(String, nullable=False)
    entidad: Mapped[str | None] = mapped_column(String)
    id_registro: Mapped[str | None] = mapped_column(String)
    id_correlacion: Mapped[str] = mapped_column(String, nullable=False)
    detalle: Mapped[dict | None] = mapped_column(JSONB)
    eliminado: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))

