"""Sube a S3 los certificados PDF de los contratos configurados en SISMAN."""

import argparse
from pathlib import Path
import re
import sys

import boto3
from botocore.exceptions import BotoCoreError, ClientError
import pyodbc

from sisman import PREFIJO_ENV, consultar_tareas_sisman, leer_configuracion, normalizar_tarea


def mostrar_resumen(subidos: int, omitidos: int, fallidos: int, simulados: int = 0) -> None:
    print(f"Resumen: subidos={subidos}, omitidos={omitidos}, fallidos={fallidos}, simulados={simulados}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help=f"Carpeta con los PDFs ({PREFIJO_ENV}SOURCE_DIR)")
    parser.add_argument("--dry-run", action="store_true", help="Muestra las claves sin conectarse a S3")
    parser.add_argument("--offline", action="store_true", help="Prueba local de nombres sin consultar SISMAN")
    parser.add_argument("--anio", type=int, help=f"Año inicial para SISMAN ({PREFIJO_ENV}ANIO)")
    parser.add_argument("--contratos", help=f"Contratos SISMAN separados por coma ({PREFIJO_ENV}CONTRATOS)")
    parser.add_argument("--tasks-file", type=Path, help="Guarda las tareas SISMAN validadas, una por línea")
    programa = Path(sys.executable if getattr(sys, "frozen", False) else __file__).resolve()
    parser.add_argument("--env-file", default=programa.with_name(".env"), type=Path, help="Archivo de configuración SISMAN")
    parser.add_argument("--bucket", help=f"Bucket S3 ({PREFIJO_ENV}S3_BUCKET)")
    parser.add_argument("--region", help=f"Región AWS ({PREFIJO_ENV}S3_REGION)")
    parser.add_argument("--prefix", help=f"Prefijo S3 ({PREFIJO_ENV}S3_PREFIX). Usa --prefix= para escribir en la raíz.")
    args = parser.parse_args(argv)

    if args.offline and not args.dry_run:
        parser.error("--offline solo se admite con --dry-run")
    if args.offline and args.tasks_file:
        parser.error("--tasks-file requiere consultar SISMAN")

    try:
        config = leer_configuracion(args.env_file)
    except (OSError, UnicodeError):
        parser.error(f"no se pudo leer el archivo de configuración {str(args.env_file)!r}")

    origen = args.source_dir
    if origen is None:
        ruta = config.get("SOURCE_DIR")
        if not ruta or not ruta.strip():
            parser.error(f"{PREFIJO_ENV}SOURCE_DIR debe indicar una carpeta")
        origen = Path(ruta)
    bucket = args.bucket if args.bucket is not None else config.get("S3_BUCKET")
    region = args.region if args.region is not None else config.get("S3_REGION")
    prefix = args.prefix if args.prefix is not None else config.get("S3_PREFIX")
    if not args.dry_run and (
        not all(value and value.strip() for value in (bucket, region))
        or prefix is None
        or (prefix and not prefix.strip())
    ):
        parser.error("la subida requiere bucket, región y prefijo explícitos (usa --prefix= para la raíz)")
    prefix = "pruebas-bcp/" if prefix is None else prefix
    if prefix and not prefix.endswith("/"):
        prefix += "/"

    if not args.offline:
        valor_anio = args.anio if args.anio is not None else config.get("ANIO", "2025")
        try:
            anio = int(valor_anio)
        except (TypeError, ValueError):
            parser.error(f"{PREFIJO_ENV}ANIO debe ser un año entero")
        lista = args.contratos if args.contratos is not None else config.get("CONTRATOS", "BCP-POG")
        contratos = tuple(dict.fromkeys(contrato.strip().upper() for contrato in (lista or "").split(",")))
        if "" in contratos:
            parser.error("indica uno o más contratos SISMAN separados por comas, sin elementos vacíos")

    try:
        archivos = sorted(path for path in origen.iterdir() if path.is_file())
    except OSError as exc:
        print(f"Error al leer la carpeta {str(origen)!r}: {exc}", file=sys.stderr)
        mostrar_resumen(subidos=0, omitidos=0, fallidos=0)
        return 1

    tareas = None
    if not args.offline:
        try:
            tareas = consultar_tareas_sisman(config, anio, contratos)
            if args.tasks_file:
                with args.tasks_file.open("x", encoding="utf-8") as archivo:
                    unicas = (tarea for tarea, titulares in tareas.items() if len(titulares) == 1)
                    for tarea in sorted(unicas, key=lambda numero: (len(numero), numero)):
                        archivo.write(f"{tarea}\n")
        except (OSError, ValueError) as exc:
            print(f"Error al validar certificados en SISMAN: {exc}", file=sys.stderr)
            return 1
        except pyodbc.Error as exc:
            estado = exc.args[0] if exc.args and re.fullmatch(r"[A-Z0-9]{5}", str(exc.args[0])) else "desconocido"
            print(f"Error ODBC al validar certificados en SISMAN (SQLSTATE {estado}).", file=sys.stderr)
            return 1
        print(f"SISMAN: {len(tareas)} números de tarea para {', '.join(contratos)}.")

    pendientes = []
    encontradas = set()
    omitidos = fallidos = 0
    for archivo in archivos:
        if archivo.suffix.lower() != ".pdf" or not re.fullmatch(r"[0-9]+", archivo.stem):
            print(f"Ignorado {archivo.name!r}: se espera un nombre con solo dígitos y extensión .pdf")
            omitidos += 1
            continue
        tarea = normalizar_tarea(archivo.stem)
        if tareas is not None and tarea not in tareas:
            print(f"Ignorado {archivo.name!r}: sin tarea de los contratos configurados en SISMAN")
            omitidos += 1
            continue
        encontradas.add(tarea)
        if tareas is not None and len(tareas[tarea]) > 1:
            print(f"Fallido {archivo.name!r}: tarea compartida por {', '.join(sorted(tareas[tarea]))}", file=sys.stderr)
            fallidos += 1
            continue
        pendientes.append((archivo, f"{prefix}{archivo.stem}.pdf"))
    if tareas is not None:
        print(f"SISMAN: {len(tareas.keys() - encontradas)} tareas sin PDF en la carpeta.")

    if args.dry_run:
        for archivo, clave in pendientes:
            print(f"Simulado {archivo.name!r} -> {clave!r}")
        mostrar_resumen(subidos=0, omitidos=omitidos, fallidos=fallidos, simulados=len(pendientes))
        return int(fallidos > 0)

    if not pendientes:
        mostrar_resumen(subidos=0, omitidos=omitidos, fallidos=fallidos)
        return int(fallidos > 0)

    try:
        s3 = boto3.client("s3", region_name=region)
    except (BotoCoreError, ClientError, ValueError) as exc:
        print(f"Error al preparar el cliente S3: {exc}", file=sys.stderr)
        mostrar_resumen(subidos=0, omitidos=omitidos, fallidos=fallidos + len(pendientes))
        return 1

    claves_pendientes = {clave for _, clave in pendientes}
    existentes = set()
    try:
        paginas = s3.get_paginator("list_objects_v2").paginate(
            Bucket=bucket, Prefix=prefix, Delimiter="/",
        )
        for pagina in paginas:
            existentes.update(
                objeto["Key"] for objeto in pagina.get("Contents", ()) if objeto["Key"] in claves_pendientes
            )
    except (BotoCoreError, ClientError) as exc:
        print(f"Error al listar certificados en S3: {exc}", file=sys.stderr)
        mostrar_resumen(subidos=0, omitidos=omitidos, fallidos=fallidos + len(pendientes))
        return 1

    subidos = 0
    for archivo, clave in pendientes:
        destino = f"{archivo.name!r} -> {clave!r}"
        if clave in existentes:
            print(f"Omitido {destino}: la clave ya existe")
            omitidos += 1
            continue
        try:
            with archivo.open("rb") as pdf:
                s3.put_object(
                    Bucket=bucket,
                    Key=clave,
                    Body=pdf,
                    ContentType="application/pdf",
                    IfNoneMatch="*",
                )
        except ClientError as exc:
            status = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
            code = exc.response.get("Error", {}).get("Code")
            if status == 412 or code in {"PreconditionFailed", "412"}:
                existentes.add(clave)
                print(f"Omitido {destino}: la clave ya existe")
                omitidos += 1
            else:
                print(f"Fallido {destino}: {exc}", file=sys.stderr)
                fallidos += 1
        except (BotoCoreError, OSError) as exc:
            print(f"Fallido {destino}: {exc}", file=sys.stderr)
            fallidos += 1
        else:
            existentes.add(clave)
            print(f"Subido {destino}")
            subidos += 1

    mostrar_resumen(subidos, omitidos, fallidos)
    return int(fallidos > 0)


if __name__ == "__main__":
    raise SystemExit(main())
