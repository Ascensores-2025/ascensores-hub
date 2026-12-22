import os


def connection_settings() -> tuple[str, str]:
    """Construye la conexión ODBC y devuelve el nombre de la base SISMAN."""
    variables = {
        "DRIVER": "SISMAN_ODBC_DRIVER",
        "SERVER": "SISMAN_SERVER",
        "DATABASE": "SISMAN_DATABASE",
        "UID": "SISMAN_USER",
        "PWD": "SISMAN_PASSWORD",
    }
    values = {}
    for attribute, name in variables.items():
        value = os.getenv(name)
        if not value:
            raise KeyError(name)
        values[attribute] = value
    trust_certificate = os.getenv("SISMAN_TRUST_SERVER_CERTIFICATE", "no").strip().lower()
    if trust_certificate not in {"yes", "no"}:
        raise ValueError("SISMAN_TRUST_SERVER_CERTIFICATE debe ser yes o no.")
    attributes = []
    for attribute, value in values.items():
        escaped_value = value.replace("}", "}}")
        attributes.append(f"{attribute}={{{escaped_value}}};")
    attributes.append(f"Encrypt=yes;TrustServerCertificate={trust_certificate};")
    return "".join(attributes), values["DATABASE"]
