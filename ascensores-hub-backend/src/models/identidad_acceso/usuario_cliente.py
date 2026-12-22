"""UsuarioCliente persistence mapping."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from ..base import AuditoriaMixin, Base, _new_id


class UsuarioCliente(AuditoriaMixin, Base):
    __tablename__ = "usuario_cliente"
    __table_args__ = (
        UniqueConstraint("id_usuario", "id_cliente", name="uq_usuario_cliente_usuario_cliente"),
        UniqueConstraint("id_usuario_cliente", "id_cliente", name="uq_usuario_cliente_id_cliente"),
        CheckConstraint("tipo_acceso IN ('completo', 'parcial')", name="ck_usuario_cliente_tipo_acceso"),
        CheckConstraint("fecha_deshabilitacion IS NULL OR fecha_deshabilitacion >= fecha_asignacion", name="ck_usuario_cliente_fechas"),
        Index("ix_usuario_cliente_id_cliente", "id_cliente"),
    )

    id_usuario_cliente: Mapped[str] = mapped_column(String, primary_key=True, default=_new_id)
    id_usuario: Mapped[str] = mapped_column(ForeignKey("usuario.id_usuario"), nullable=False)
    usuario = relationship("Usuario")
    id_cliente: Mapped[int] = mapped_column(ForeignKey("cliente.id"), nullable=False)
    tipo_acceso: Mapped[str] = mapped_column(String, nullable=False)
    permite_exportar: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_asignacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    fecha_deshabilitacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

