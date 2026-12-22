from sqlalchemy import select
from src.models.clientes import Local
from src.models.contrato import Contrato
from src.models.maquina import Maquina


def list_contracts(db, local_ids=None):
    query = select(Contrato).where(Contrato.eliminado.is_(False)).order_by(Contrato.id_contrato, Contrato.unidad)
    if local_ids is not None:
        authorized_equipment = (select(Maquina.id).join(Local, Local.id_local == Maquina.id_local)
                                .where(Maquina.unidad == Contrato.unidad, Maquina.id_local.in_(local_ids),
                                       Maquina.eliminado.is_(False), Local.id_cliente == Contrato.id_cliente)
                                .correlate(Contrato))
        query = query.where(authorized_equipment.exists())
    return list(db.scalars(query))


def get_contract(db, contract_id, unit):
    return db.get(Contrato, (contract_id, unit))
