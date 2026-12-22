from contextlib import closing


MACHINE_PROCEDURE = "ASC_SMAN_P_GET_MAQUINA"
DEFAULT_YEAR = 2025
MACHINE_FIELDS = (
    "capacidad_carga", "pasajeros", "edad", "marca",
    "latitud_instalacion_maquina", "longitud_instalacion_maquina",
    "anio_instalacion", "estado_maquina",
)
MACHINE_COLUMNS = ("id_maquina", *MACHINE_FIELDS)


class SyncDataError(ValueError):
    """Datos que impiden aplicar un lote de SISMAN."""


class SourceResultError(SyncDataError):
    """El resultado de SISMAN no tiene las columnas esperadas."""


def validate_identities(rows, *fields):
    """Rechaza identificadores nulos o duplicados antes de guardar el lote."""
    seen = set()
    for row in rows:
        identity = tuple(row[field] for field in fields)
        if None in identity:
            raise SyncDataError(f"El origen devolvió una identidad incompleta ({', '.join(fields)}).")
        if identity in seen:
            raise SyncDataError(f"El origen devolvió una identidad duplicada ({', '.join(fields)}): {identity}.")
        seen.add(identity)


def extract_statuses(pyodbc, source_connection, contract, anio=DEFAULT_YEAR):
    """Lee los datos técnicos y el estado de las máquinas activas del contrato."""
    return fetch_procedure_rows(
        pyodbc, source_connection, MACHINE_PROCEDURE, contract,
        {field: field for field in MACHINE_COLUMNS},
    )


def fetch_procedure_rows(pyodbc, source_connection, procedure, contract, fields, *, anio=None):
    """Ejecuta el procedimiento y mapea las columnas devueltas a los campos del portal."""
    if anio is None:
        command = f"EXEC {procedure} @id_contrato = ?"
        parameters = (contract,)
    else:
        command = f"EXEC {procedure} @anio = ?, @id_contrato = ?"
        parameters = (anio, contract)

    with closing(pyodbc.connect(source_connection, timeout=15)) as source:
        source.timeout = 120
        with closing(source.cursor()) as cursor:
            cursor.execute(command, *parameters)
            while cursor.description is None:
                if not cursor.nextset():
                    raise SourceResultError(f"{procedure} no devolvió un conjunto de resultados.")

            columns = [column[0].casefold() for column in cursor.description]
            positions = {}
            for field, column in fields.items():
                name = column.casefold()
                if columns.count(name) != 1:
                    raise SourceResultError(f"{procedure} debe devolver una columna llamada {column}.")
                positions[field] = columns.index(name)
            return [{field: row[index] for field, index in positions.items()} for row in cursor]
