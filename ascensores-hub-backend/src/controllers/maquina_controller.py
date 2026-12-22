from fastapi import APIRouter
from pydantic import BaseModel
from .dependencies import CurrentUser, Database
from src.schemas.maquina import CrearMaquina, DetalleMaquina, Maquina
from src.services import maquina_service as service

router = APIRouter(tags=['maquinas'])


class GuardarMaquina(CrearMaquina):
    id: int


@router.get('/machines', response_model=list[Maquina])
def list_machines(db: Database, user: CurrentUser):
    return service.list_machines(db, user)


@router.get('/machines/{machine_id}', response_model=DetalleMaquina)
def get_machine(machine_id: int, db: Database, user: CurrentUser):
    return service.get_machine(db, user, machine_id)


@router.put('/machines/{machine_id}', response_model=Maquina)
def update_machine(machine_id: int, payload: CrearMaquina, db: Database, user: CurrentUser):
    return service.update_machine(db, user, GuardarMaquina(id=machine_id, **payload.model_dump()))
