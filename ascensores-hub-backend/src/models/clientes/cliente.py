from sqlalchemy import CheckConstraint, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from ..base import AuditoriaMixin, Base


class Cliente(AuditoriaMixin, Base):
    __tablename__ = "cliente"
    __table_args__ = (
        CheckConstraint("btrim(numero_documento) <> ''", name="ck_cliente_documento_nonblank"),
        CheckConstraint("btrim(razon_social) <> ''", name="ck_cliente_razon_social_nonblank"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_cliente: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    numero_documento: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    razon_social: Mapped[str] = mapped_column(String, nullable=False)
    clase_cliente: Mapped[str | None] = mapped_column(String)
    documento: Mapped[str | None] = mapped_column(String)
    contacto: Mapped[str | None] = mapped_column(String)
    correo_contacto: Mapped[str | None] = mapped_column(String)
    telefono_contacto: Mapped[str | None] = mapped_column(String)
    edificio: Mapped[str | None] = mapped_column(String)
    direccion: Mapped[str | None] = mapped_column(String)
    distrito: Mapped[str | None] = mapped_column(String)
    provincia: Mapped[str | None] = mapped_column(String)
    departamento: Mapped[str | None] = mapped_column(String)
    estado: Mapped[str | None] = mapped_column(String)
    grupo_especial: Mapped[str | None] = mapped_column(String)
    linea_negocio: Mapped[str | None] = mapped_column(String)
    tipo_contrato: Mapped[str | None] = mapped_column(String)
    vendedor: Mapped[str | None] = mapped_column(String)
