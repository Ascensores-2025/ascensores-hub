from fastapi.testclient import TestClient

from src.core.session_cookie import COOKIE_NAME


ORIGIN = "https://portal.test"
PORTAL_HEADERS = {"Origin": ORIGIN, "X-Ascensores-Request": "1"}


def portal_client(app, **options):
    return TestClient(app, base_url=ORIGIN, headers=PORTAL_HEADERS, **options)


def cookie_header(login_response):
    return {"Cookie": f"{COOKIE_NAME}={login_response.cookies[COOKIE_NAME]}"}
