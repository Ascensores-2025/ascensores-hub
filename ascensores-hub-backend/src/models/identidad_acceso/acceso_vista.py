"""AccesoVista persistence mapping."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from ..base import AuditoriaMixin, Base, _new_id


class AccesoVista(AuditoriaMixin, Base):
    __tablename__ = "acceso_vista"
    __table_args__ = (
        UniqueConstraint("id_usuario_cliente", "id_local", "id_vista", name="uq_acceso_vista_assignment_local_view"),
        CheckConstraint("fecha_deshabilitacion IS NULL OR fecha_deshabilitacion >= fecha_asignacion", name="ck_acceso_vista_fechas"),
        Index("ix_acceso_vista_id_local", "id_local"),
        Index("ix_acceso_vista_id_vista", "id_vista"),
    )

    id_acceso_vista: Mapped[str] = mapped_column(String, primary_key=True, default=_new_id)
    id_usuario_cliente: Mapped[str] = mapped_column(ForeignKey("usuario_cliente.id_usuario_cliente"), nullable=False)
    asignacion = relationship("UsuarioCliente")
    id_local: Mapped[int] = mapped_column(ForeignKey("local.id_local"), nullable=False)
    id_vista: Mapped[int] = mapped_column(ForeignKey("vista.id_vista"), nullable=False)
    permite_exportar: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_asignacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    fecha_deshabilitacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

