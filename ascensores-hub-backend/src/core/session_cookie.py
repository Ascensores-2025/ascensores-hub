from fastapi import Response


COOKIE_NAME = "__Host-ascensores_session"
COOKIE_ATTRIBUTES = {"path": "/", "secure": True, "httponly": True, "samesite": "strict"}


def issue_session_cookie(response: Response, identifier: str, max_age: int) -> None:
    response.set_cookie(COOKIE_NAME, identifier, max_age=max_age, **COOKIE_ATTRIBUTES)


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, **COOKIE_ATTRIBUTES)
