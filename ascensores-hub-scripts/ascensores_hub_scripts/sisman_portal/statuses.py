from sqlalchemy import text

from .source import MACHINE_FIELDS, validate_identities


def apply_statuses(connection, rows):
    """Actualiza los campos recibidos y conserva los valores que SISMAN deja vacíos."""
    if not rows:
        return 0

    validate_identities(rows, "id_maquina")
    incoming = {field: f":{field}" for field in MACHINE_FIELDS}
    for field in ("marca", "estado_maquina"):
        incoming[field] = f"CASE WHEN btrim(:{field}) <> '' THEN :{field} END"
    resolved = {field: f"COALESCE({value}, m.{field})" for field, value in incoming.items()}
    assignments = ", ".join(f"{field} = {resolved[field]}" for field in MACHINE_FIELDS)
    current = ", ".join(f"m.{field}" for field in MACHINE_FIELDS)
    replacement = ", ".join(resolved[field] for field in MACHINE_FIELDS)
    result = connection.execute(text(f"""
        UPDATE maquina AS m SET {assignments}
        WHERE m.id_maquina = :id_maquina AND NOT m.eliminado
          AND ROW({current}) IS DISTINCT FROM ROW({replacement})
    """), sorted(rows, key=lambda row: row["id_maquina"]))
    return result.rowcount
