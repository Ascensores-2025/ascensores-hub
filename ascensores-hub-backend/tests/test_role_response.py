from fastapi import FastAPI
from fastapi.testclient import TestClient

from src.models.identidad_acceso.rol import Rol
from src.schemas.identidad_acceso.rol import Rol as RolResponse


def test_role_response_serializes_orm_rows_without_audit_columns():
    app = FastAPI()

    @app.get("/roles", response_model=list[RolResponse])
    def roles():
        return [
            Rol(id_rol=2, codigo="admin", nombre="ADMINISTRADOR", eliminado=False),
            Rol(id_rol=3, codigo="cliente", nombre="RESPONSABLE DE SEDE", eliminado=False),
        ]

    with TestClient(app) as client:
        response = client.get("/roles")
    assert response.status_code == 200
    assert response.json() == [
        {"id_rol": 2, "codigo": "admin", "nombre": "ADMINISTRADOR", "eliminado": False},
        {"id_rol": 3, "codigo": "cliente", "nombre": "RESPONSABLE DE SEDE", "eliminado": False},
    ]
