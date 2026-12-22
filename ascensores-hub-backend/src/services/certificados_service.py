from contextlib import closing
from functools import cache

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from src.config.settings import certificados_s3_config
from src.core import error_codes as errors
from src.errors import AppError


@cache
def cliente_s3(region: str):
    return boto3.client("s3", region_name=region)


def leer_certificado(numero_tarea: str) -> bytes:
    bucket, region, prefijo = certificados_s3_config()
    if not bucket:
        raise AppError(errors.CERTIFICATE_UNAVAILABLE)
    clave = f"{prefijo}/{numero_tarea}.pdf" if prefijo else f"{numero_tarea}.pdf"
    try:
        objeto = cliente_s3(region).get_object(Bucket=bucket, Key=clave)
        with closing(objeto["Body"]) as contenido:
            return contenido.read()
    except ClientError as exc:
        if exc.response["Error"]["Code"] in {"NoSuchKey", "404"}:
            raise AppError(errors.CERTIFICATE_NOT_FOUND) from exc
        raise AppError(errors.CERTIFICATE_UNAVAILABLE) from exc
    except BotoCoreError as exc:
        raise AppError(errors.CERTIFICATE_UNAVAILABLE) from exc
