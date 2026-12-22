from dataclasses import dataclass


@dataclass(frozen=True)
class UsuarioAutenticado:
    id_usuario: str
    id_sesion: str
    nombre_usuario: str
    nombre_completo: str
    codigo_rol: str
