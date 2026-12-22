from sqlalchemy import Boolean, DateTime, ForeignKey, String, text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class Contrato(Base):
    __tablename__ = 'contrato'

    id_contrato: Mapped[str] = mapped_column(String, primary_key=True)
    unidad: Mapped[str] = mapped_column(String(10), primary_key=True)
    id_cliente: Mapped[str] = mapped_column(ForeignKey('cliente.id_cliente'), nullable=False, index=True)
    tipo_contrato: Mapped[str] = mapped_column(String, nullable=False)
    estado: Mapped[str] = mapped_column(String, nullable=False)
    contrato_base: Mapped[str] = mapped_column(String, nullable=False)
    fecha_creacion: Mapped[object] = mapped_column(DateTime(timezone=True), nullable=False)
    fecha_actualizacion: Mapped[object] = mapped_column(DateTime(timezone=True), nullable=False)
    eliminado: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'), default=False)
