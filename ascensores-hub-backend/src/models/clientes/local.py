"""Local persistence mapping."""
from __future__ import annotations

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column
from ..base import Base


class Local(Base):
    __tablename__ = "local"
    __table_args__ = (
        CheckConstraint("btrim(nombre) <> ''", name="ck_local_nombre_nonblank"),
        UniqueConstraint("id_local", "id_cliente", name="uq_local_id_cliente"),
        Index("ix_local_id_cliente", "id_cliente"),
    )

    id_local: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_cliente: Mapped[str] = mapped_column(ForeignKey("cliente.id_cliente"), nullable=False)
    nombre: Mapped[str] = mapped_column(String, nullable=False)
    tipo_local: Mapped[str] = mapped_column(String, nullable=False)
    edificio: Mapped[str | None] = mapped_column(String)
    direccion: Mapped[str | None] = mapped_column(String)
    distrito: Mapped[str | None] = mapped_column(String)
    provincia: Mapped[str | None] = mapped_column(String)
    departamento: Mapped[str | None] = mapped_column(String)
    vendedor: Mapped[str | None] = mapped_column(String)
    supervisor: Mapped[str | None] = mapped_column(String)
    pisos: Mapped[int | None] = mapped_column(Integer)
    eliminado: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))

