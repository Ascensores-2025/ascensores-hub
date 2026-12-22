from datetime import datetime
from src.schemas.base import SecurityModel, Identifier
from src.schemas.auditoria.campos import Auditoria


class GuardarAccesoVista(SecurityModel):
    id_acceso_vista: Identifier
    id_usuario_cliente: Identifier
    id_local: int
    id_vista: int
    eliminado: bool = False
    permite_exportar: bool = False


class AccesoVista(GuardarAccesoVista, Auditoria):
    fecha_asignacion: datetime
    fecha_deshabilitacion: datetime | None
