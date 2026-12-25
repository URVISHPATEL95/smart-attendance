"""Single admin password, kept in an HttpOnly cookie after login."""
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

load_dotenv(Path(__file__).resolve().parents[2] / ".env")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD")
if not ADMIN_PASSWORD:
    raise RuntimeError("Set ADMIN_PASSWORD in the .env file.")

FRONTEND_ORIGIN = "http://localhost:5173"
COOKIE = "attendance_session"
_sessions = set()  # cleared when the server restarts
router = APIRouter(prefix="/auth", tags=["Auth"])


class Login(BaseModel):
    password: str


def is_logged_in(cookies) -> bool:
    return cookies.get(COOKIE) in _sessions


@router.post("/login")
def login(data: Login, response: Response):
    if not secrets.compare_digest(data.password.encode(), ADMIN_PASSWORD.encode()):
        raise HTTPException(status_code=401, detail="Wrong password")
    token = secrets.token_urlsafe(32)
    _sessions.add(token)
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax")
    return {"ok": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    _sessions.discard(request.cookies.get(COOKIE))
    response.delete_cookie(COOKIE)
    return {"ok": True}


@router.get("/me")
def me():
    return {"ok": True}
