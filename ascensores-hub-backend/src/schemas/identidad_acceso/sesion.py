from pydantic import BaseModel


class Sesion(BaseModel):
    nombre_completo: str
    puede_administrar_portal: bool
    id_cliente: int | None
