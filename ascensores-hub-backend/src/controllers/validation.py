from src.errors import AppError
from src.core import error_codes as errors


def matching(identifier, payload_identifier):
    if identifier != payload_identifier:
        raise AppError(errors.IDENTIFIER_MISMATCH)


def validation_message(code):
    return {
        "missing": "Este campo es obligatorio.",
        "string_too_short": "El valor es demasiado corto.",
        "string_too_long": "El valor es demasiado largo.",
        "extra_forbidden": "Este campo no esta permitido.",
        "json_invalid": "El cuerpo debe contener un JSON valido.",
        "literal_error": "Seleccione un valor permitido.",
    }.get(code, "El valor ingresado no es valido.")
