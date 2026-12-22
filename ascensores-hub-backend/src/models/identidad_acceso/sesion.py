"""Sesion persistence mapping."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column
from ..base import AuditoriaMixin, Base, _new_id


class Sesion(AuditoriaMixin, Base):
    __tablename__ = "sesion"
    __table_args__ = (
        CheckConstraint("btrim(huella_token_sesion) <> ''", name="ck_sesion_fingerprint_nonblank"),
        CheckConstraint("fecha_ultima_actividad >= fecha_inicio", name="ck_sesion_activity_after_start"),
        CheckConstraint("fecha_expiracion > fecha_inicio", name="ck_sesion_expiry_after_start"),
        CheckConstraint("fecha_revocacion IS NULL OR fecha_revocacion >= fecha_inicio", name="ck_sesion_revocation_after_start"),
        CheckConstraint("motivo_revocacion IS NULL OR btrim(motivo_revocacion) <> ''", name="ck_sesion_revocation_reason_nonblank"),
        Index("ix_sesion_id_usuario", "id_usuario"),
        Index("ix_sesion_fecha_expiracion", "fecha_expiracion"),
        Index("ix_sesion_fecha_revocacion", "fecha_revocacion"),
    )

    id_sesion: Mapped[str] = mapped_column(String, primary_key=True, default=_new_id)
    id_usuario: Mapped[str] = mapped_column(ForeignKey("usuario.id_usuario"), nullable=False)
    huella_token_sesion: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    fecha_inicio: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    fecha_ultima_actividad: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    fecha_expiracion: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    fecha_revocacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    motivo_revocacion: Mapped[str | None] = mapped_column(String)

