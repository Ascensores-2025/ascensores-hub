"""Register portal mappings in one shared metadata without opening a connection."""
from .base import Base, AuditoriaMixin
from .identidad_acceso import Rol, Usuario, UsuarioCliente, Vista, AccesoVista, Sesion
from .clientes import Cliente, Local
from .auditoria import AuditLogs


from .maquina import Maquina
from .contrato import Contrato
