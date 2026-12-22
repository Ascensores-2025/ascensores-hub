"""Usuario persistence mapping."""
from __future__ import annotations

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column
from ..base import AuditoriaMixin, Base, _new_id


class Usuario(AuditoriaMixin, Base):
    __tablename__ = "usuario"
    __table_args__ = (
        CheckConstraint("btrim(emisor_identidad) <> ''", name="ck_usuario_emisor_nonblank"),
        CheckConstraint("sujeto_identidad IS NULL OR btrim(sujeto_identidad) <> ''", name="ck_usuario_sujeto_nonblank"),
        CheckConstraint("btrim(nombre_usuario) <> ''", name="ck_usuario_nombre_usuario_nonblank"),
        CheckConstraint("btrim(nombre_completo) <> ''", name="ck_usuario_nombre_completo_nonblank"),
        CheckConstraint("correo IS NULL OR btrim(correo) <> ''", name="ck_usuario_correo_nonblank"),
        CheckConstraint("estado IN ('activo', 'bloqueado', 'inactivo')", name="ck_usuario_estado"),
        CheckConstraint("estado <> 'activo' OR (emisor_identidad IS NOT NULL AND sujeto_identidad IS NOT NULL)", name="ck_usuario_active_identity"),
        CheckConstraint("emisor_identidad IS DISTINCT FROM 'local' OR estado <> 'activo' OR (contrasena_hash IS NOT NULL AND btrim(contrasena_hash) <> '')", name="ck_usuario_active_local_password"),
        Index("uq_usuario_identidad", "emisor_identidad", "sujeto_identidad", unique=True),
        Index("uq_usuario_nombre_usuario_lower", func.lower(text("nombre_usuario")), unique=True),
    )

    id_usuario: Mapped[str] = mapped_column(String, primary_key=True, default=_new_id)
    id_rol: Mapped[int] = mapped_column(ForeignKey("rol.id_rol"), nullable=False, index=True)
    emisor_identidad: Mapped[str] = mapped_column(String, nullable=False)
    sujeto_identidad: Mapped[str | None] = mapped_column(String)
    nombre_usuario: Mapped[str] = mapped_column(String, nullable=False)
    nombre_completo: Mapped[str] = mapped_column(String, nullable=False)
    correo: Mapped[str | None] = mapped_column(String)
    estado: Mapped[str] = mapped_column(String, nullable=False, default="inactivo", server_default=text("'inactivo'"))
    contrasena_hash: Mapped[str | None] = mapped_column(String)
