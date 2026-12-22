from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class Maquina(Base):
    __tablename__ = 'maquina'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_maquina: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    unidad: Mapped[str] = mapped_column(String(10), nullable=False)
    alias: Mapped[str | None] = mapped_column(String(100))
    id_local: Mapped[int] = mapped_column(ForeignKey('local.id_local'), nullable=False, index=True)
    modelo: Mapped[str | None] = mapped_column(String)
    capacidad_carga: Mapped[int | None] = mapped_column(Integer)
    pasajeros: Mapped[int | None] = mapped_column(Integer)
    edad: Mapped[float | None] = mapped_column(Float)
    marca: Mapped[str | None] = mapped_column(String)
    tipo_maquina: Mapped[str | None] = mapped_column(String)
    latitud_instalacion_maquina: Mapped[float | None] = mapped_column(Float)
    longitud_instalacion_maquina: Mapped[float | None] = mapped_column(Float)
    anio_instalacion: Mapped[int | None] = mapped_column(Integer)
    estado_maquina: Mapped[str | None] = mapped_column(String)
    eliminado: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'), default=False)
