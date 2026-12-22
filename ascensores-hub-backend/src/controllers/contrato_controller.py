from fastapi import APIRouter
from src.schemas.contrato import ContratoDatos, Contrato
from src.services import contrato_service as service
from .dependencies import CurrentUser, Database

router = APIRouter(tags=['contratos'])


@router.get('/contracts', response_model=list[Contrato])
def list_contracts(db: Database, user: CurrentUser):
    return service.list_contracts(db, user)


@router.get('/contracts/{contract_id}/{unit}', response_model=Contrato)
def get_contract(contract_id: str, unit: str, db: Database, user: CurrentUser):
    return service.get_contract(db, user, contract_id, unit)


@router.put('/contracts/{contract_id}/{unit}', response_model=Contrato)
def update_contract(contract_id: str, unit: str, payload: ContratoDatos, db: Database, user: CurrentUser):
    if (payload.id_contrato, payload.unidad) != (contract_id, unit):
        from fastapi import HTTPException
        from src.core.error_codes import IDENTIFIER_MISMATCH
        from src.errors import AppError
        raise AppError(IDENTIFIER_MISMATCH)
    return service.update_contract(db, user, payload)
