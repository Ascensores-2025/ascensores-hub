"""Vista persistence mapping."""
from __future__ import annotations

from sqlalchemy import Boolean, CheckConstraint, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column
from ..base import Base


class Vista(Base):
    __tablename__ = "vista"
    __table_args__ = (
        CheckConstraint("btrim(nombre) <> ''", name="ck_vista_nombre_nonblank"),
    )

    id_vista: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    codigo: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    nombre: Mapped[str] = mapped_column(String, nullable=False)
    eliminado: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))

