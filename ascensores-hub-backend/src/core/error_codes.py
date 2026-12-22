from dataclasses import dataclass

from fastapi import status


@dataclass(frozen=True)
class ErrorCode:
    code: str
    message: str
    status_code: int = status.HTTP_400_BAD_REQUEST


ADMIN_REQUIRED = ErrorCode("ADMIN_REQUIRED", "Se requiere administrador del portal", 403)
ACCESS_DENIED = ErrorCode("ACCESS_DENIED", "Acceso no autorizado", 403)
HTTPS_REQUIRED = ErrorCode("HTTPS_REQUIRED", "Se requiere una conexión HTTPS", 403)
REQUEST_ORIGIN_DENIED = ErrorCode("REQUEST_ORIGIN_DENIED", "Origen de solicitud no autorizado", 403)
FILTER_SCOPE_DENIED = ErrorCode("FILTER_SCOPE_DENIED", "Acceso no autorizado a los filtros solicitados", 403)
FILTER_VIEW_INVALID = ErrorCode("FILTER_VIEW_INVALID", "La vista solicitada no es valida", 422)
ROLE_CODE_IMMUTABLE = ErrorCode("ROLE_CODE_IMMUTABLE", "El codigo de un rol es inmutable", 422)
SELF_ROLE_DEACTIVATION = ErrorCode("SELF_ROLE_DEACTIVATION", "No puede desactivar su propio rol", 422)
VIEW_CODE_IMMUTABLE = ErrorCode("VIEW_CODE_IMMUTABLE", "El codigo de una vista es inmutable", 422)
ADMIN_CLIENT_ASSIGNMENT = ErrorCode("ADMIN_CLIENT_ASSIGNMENT", "Un administrador no puede tener asignaciones de cliente", 422)
ASSIGNMENT_IDENTITY_IMMUTABLE = ErrorCode("ASSIGNMENT_IDENTITY_IMMUTABLE", "La identidad de la asignacion es inmutable", 422)
ASSIGNMENT_INACTIVE_RECORDS = ErrorCode("ASSIGNMENT_INACTIVE_RECORDS", "Usuario, rol y cliente deben estar activos", 422)
LOCAL_CLIENT_MISMATCH = ErrorCode("LOCAL_CLIENT_MISMATCH", "El local no pertenece al cliente de la asignacion", 422)
ACCESS_IDENTITY_IMMUTABLE = ErrorCode("ACCESS_IDENTITY_IMMUTABLE", "La identidad del acceso es inmutable", 422)
ACCESS_INACTIVE_RECORDS = ErrorCode("ACCESS_INACTIVE_RECORDS", "El acceso requiere una asignacion parcial y registros activos", 422)
INVALID_PAGINATION = ErrorCode("INVALID_PAGINATION", "Paginacion invalida", 422)
LOCAL_CLIENT_IMMUTABLE = ErrorCode("LOCAL_CLIENT_IMMUTABLE", "El cliente del local es inmutable", 422)
CLIENT_INACTIVE = ErrorCode("CLIENT_INACTIVE", "El cliente esta inactivo", 422)
ROLE_NOT_FOUND = ErrorCode("ROLE_NOT_FOUND", "Rol no encontrado", 404)
ROLE_ENDPOINT_INVALID = ErrorCode("ROLE_ENDPOINT_INVALID", "El rol no corresponde a este tipo de usuario", 422)
SUPERADMIN_SERVER_ONLY = ErrorCode("SUPERADMIN_SERVER_ONLY", "La cuenta o el rol se gestiona desde el servidor", 403)
ROLE_INACTIVE = ErrorCode("ROLE_INACTIVE", "El rol esta inactivo", 422)
PASSWORD_REQUIRED = ErrorCode("PASSWORD_REQUIRED", "Se requiere contrasena para un usuario nuevo", 422)
EXTERNAL_IDENTITY_PASSWORD = ErrorCode("EXTERNAL_IDENTITY_PASSWORD", "La identidad externa no admite contrasena local", 422)
ACTIVE_USER_PASSWORD_REQUIRED = ErrorCode("ACTIVE_USER_PASSWORD_REQUIRED", "El usuario local activo requiere contrasena", 422)
RECORD_CONFLICT = ErrorCode("RECORD_CONFLICT", "El registro entra en conflicto con datos existentes", 409)
SESSION_INVALID = ErrorCode("SESSION_INVALID", "Sesion invalida o vencida", 401)
INVALID_CREDENTIALS = ErrorCode("INVALID_CREDENTIALS", "Credenciales invalidas", 401)
IDENTIFIER_MISMATCH = ErrorCode("IDENTIFIER_MISMATCH", "El identificador debe coincidir con la URL", 422)
RECORD_NOT_FOUND = ErrorCode("RECORD_NOT_FOUND", "{label} no encontrado", 404)
CERTIFICATE_NOT_FOUND = ErrorCode("CERTIFICATE_NOT_FOUND", "No hay certificado para esta tarea", 404)
CERTIFICATE_UNAVAILABLE = ErrorCode("CERTIFICATE_UNAVAILABLE", "No se pudo consultar el certificado. Intente nuevamente", 503)
VALIDATION_ERROR = ErrorCode("VALIDATION_ERROR", "Revise los campos indicados.", 422)
DATABASE_UNAVAILABLE = ErrorCode("DATABASE_UNAVAILABLE", "Base de datos no disponible; operacion no confirmada", 503)
INTERNAL_ERROR = ErrorCode("INTERNAL_ERROR", "No se pudo completar la operacion. Intente nuevamente.", 500)
