from fastapi import APIRouter, Query
from .dependencies import CurrentUser, Database
from src.schemas import auditoria as schema
from src.services import auditoria_service as service

router = APIRouter(tags=["auditoria"])


@router.get("/audit-logs", response_model=schema.AuditPage)
def list_audit_logs(connection: Database, user: CurrentUser, limit: int = Query(100, ge=1, le=200), offset: int = Query(0, ge=0)):
    return service.list_audit_logs(connection, user, limit, offset)
