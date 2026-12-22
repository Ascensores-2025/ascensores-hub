from contextlib import closing
import os
from pathlib import Path
import re

from dotenv import dotenv_values
import pyodbc


PREFIJO_ENV = "SYNC_CERTIFICADOS_SISMAN_ASCENSORES_"
PROCEDIMIENTOS = (
    "ASC_SMAN_P_GET_LLAMADA",
    "ASC_SMAN_P_GET_CORRECTIVO",
    "ASC_SMAN_P_GET_PREVENTIVO",
)

VARIABLES_ANTERIORES = {
    "S3_BUCKET": "BCP_S3_BUCKET",
    "S3_REGION": "BCP_S3_REGION",
    "S3_PREFIX": "BCP_S3_PREFIX",
    "SQL_ODBC_DRIVER": "SISMAN_ODBC_DRIVER",
    "SQL_SERVER": "SISMAN_SERVER",
    "SQL_DATABASE": "SISMAN_DATABASE",
    "SQL_USER": "SISMAN_USER",
    "SQL_PASSWORD": "SISMAN_PASSWORD",
    "SQL_TRUST_SERVER_CERTIFICATE": "SISMAN_TRUST_SERVER_CERTIFICATE",
}


def leer_configuracion(env_file: Path) -> dict[str, str | None]:
    config = {}
    for origen in (dotenv_values(env_file, encoding="utf-8-sig", interpolate=False), os.environ):
        config.update({nombre: origen[anterior] for nombre, anterior in VARIABLES_ANTERIORES.items() if anterior in origen})
        config.update({
            nombre: origen[PREFIJO_ENV + anterior]
            for nombre, anterior in VARIABLES_ANTERIORES.items()
            if anterior.startswith("SISMAN_") and PREFIJO_ENV + anterior in origen
        })
        config.update({clave[len(PREFIJO_ENV):]: valor for clave, valor in origen.items() if clave.startswith(PREFIJO_ENV)})
    return config


def cadena_odbc(config: dict[str, str | None]) -> str:
    variables = {
        "DRIVER": "SQL_ODBC_DRIVER",
        "SERVER": "SQL_SERVER",
        "DATABASE": "SQL_DATABASE",
        "UID": "SQL_USER",
        "PWD": "SQL_PASSWORD",
    }
    atributos = []
    for atributo, variable in variables.items():
        valor = config.get(variable)
        if not valor:
            raise ValueError(f"Falta {PREFIJO_ENV}{variable} en .env o en el entorno.")
        atributos.append(atributo + "={" + valor.replace("}", "}}") + "};")
    confianza = (config.get("SQL_TRUST_SERVER_CERTIFICATE") or "no").strip().lower()
    if confianza not in {"yes", "no"}:
        raise ValueError(f"{PREFIJO_ENV}SQL_TRUST_SERVER_CERTIFICATE debe ser yes o no.")
    return "".join(atributos) + f"Encrypt=yes;TrustServerCertificate={confianza};"


def consultar_tareas_sisman(
    config: dict[str, str | None], anio: int, contratos: tuple[str, ...]
) -> dict[str, set[str]]:
    tareas: dict[str, set[str]] = {}
    with closing(pyodbc.connect(cadena_odbc(config), timeout=15, readonly=True)) as conexion:
        conexion.timeout = 120
        for contrato in contratos:
            for procedimiento in PROCEDIMIENTOS:
                with closing(conexion.cursor()) as cursor:
                    cursor.execute(f"EXEC {procedimiento} @anio = ?, @id_contrato = ?", anio, contrato)
                    while cursor.description is None:
                        if not cursor.nextset():
                            raise ValueError(f"{procedimiento} no devolvió un conjunto de resultados.")
                    columnas = [columna[0].casefold() for columna in cursor.description]
                    if any(columnas.count(campo) != 1 for campo in ("nro_tarea_of", "id_contrato")):
                        raise ValueError(f"{procedimiento} debe devolver nro_tarea_of e id_contrato.")
                    tarea_idx = columnas.index("nro_tarea_of")
                    contrato_idx = columnas.index("id_contrato")
                    for fila in cursor:
                        if str(fila[contrato_idx]).strip().upper() != contrato:
                            continue
                        tarea = str(fila[tarea_idx]).strip()
                        if re.fullmatch(r"[0-9]+", tarea):
                            tareas.setdefault(normalizar_tarea(tarea), set()).add(contrato)
    return tareas


def normalizar_tarea(tarea: str) -> str:
    return tarea.lstrip("0") or "0"
