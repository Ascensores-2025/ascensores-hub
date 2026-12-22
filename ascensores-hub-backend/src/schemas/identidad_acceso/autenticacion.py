from pydantic import BaseModel, ConfigDict, Field, SecretStr


class Credenciales(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre_usuario: str = Field(min_length=1, max_length=254)
    contrasena: SecretStr = Field(min_length=1, max_length=128)
    codigo_cliente: str = Field(default="", max_length=128)


