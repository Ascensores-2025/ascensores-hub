import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
archivo_env = os.getenv("ASCENSORES_ENV_FILE")
env_path = ROOT / (archivo_env or ".env")
if archivo_env and not env_path.is_file():
    raise FileNotFoundError(f"No se encontró el archivo de configuración: {env_path}")
load_dotenv(env_path)


def database_url():
    return os.environ["DATABASE_URL"]


def certificados_s3_config():
    return (
        os.getenv("CERTIFICADOS_S3_BUCKET", "").strip(),
        os.getenv("CERTIFICADOS_S3_REGION", "us-east-1"),
        os.getenv("CERTIFICADOS_S3_PREFIX", "").strip("/"),
    )


def database_schema(value=None):
    name = value if value is not None else os.getenv("DB_SCHEMA", "portal")
    if (not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", name)
            or name in {"public", "information_schema"} or name.startswith("pg_")):
        raise ValueError("DB_SCHEMA must be a dedicated lowercase schema name, such as portal")
    return name


def frontend_origin():
    origin = os.getenv("FRONTEND_ORIGIN", "https://localhost:5173")
    parsed = urlsplit(origin)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
            or parsed.path or parsed.query or parsed.fragment or origin != f"https://{parsed.netloc}"):
        raise ValueError("FRONTEND_ORIGIN must be an exact HTTPS origin without a trailing slash")
    return origin


def session_hours():
    hours = int(os.getenv("SESSION_HOURS", "8"))
    if not 1 <= hours <= 24:
        raise ValueError("SESSION_HOURS must be between 1 and 24")
    return hours
