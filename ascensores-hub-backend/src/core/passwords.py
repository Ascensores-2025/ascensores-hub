from secrets import token_urlsafe

from pwdlib import PasswordHash
from pwdlib.exceptions import PwdlibError

passwords = PasswordHash.recommended()
dummy_hash = passwords.hash(token_urlsafe(32))


def hash_password(password):
    return passwords.hash(password.get_secret_value())


def verify_password(password, hashed):
    try:
        return passwords.verify(password.get_secret_value(), hashed or dummy_hash)
    except (PwdlibError, ValueError):
        return False
