from datetime import datetime
from src.schemas.base import SecurityModel


class Auditoria(SecurityModel):
    fecha_creacion: datetime
    fecha_actualizacion: datetime | None
    fecha_eliminacion: datetime | None
    id_usuario_creacion: str | None
    id_usuario_actualizacion: str | None
    id_usuario_eliminacion: str | None
    eliminado: bool
