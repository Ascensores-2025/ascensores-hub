from datetime import datetime
from src.schemas.base import SecurityModel


class AuditLog(SecurityModel):
    id_audit_log: str
    fecha_evento: datetime
    accion: str
    resultado: str
    entidad: str | None
    id_registro: str | None
    id_correlacion: str
    detalle: dict | None


class AuditPage(SecurityModel):
    items: list[AuditLog]
    total: int
    limit: int
    offset: int
