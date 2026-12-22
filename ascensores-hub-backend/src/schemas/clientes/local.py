from src.schemas.base import SecurityModel, Name


class CrearLocal(SecurityModel):
    id_cliente: Name
    nombre: Name
    tipo_local: Name
    edificio: str | None = None
    direccion: str | None = None
    distrito: str | None = None
    provincia: str | None = None
    departamento: str | None = None
    vendedor: str | None = None
    supervisor: str | None = None
    pisos: int | None = None
    eliminado: bool = False


class GuardarLocal(CrearLocal):
    id_local: int


class Local(GuardarLocal):
    pass
