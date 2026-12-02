from __future__ import annotations

from typing import Dict, Optional

import jwt as pyjwt
from fastapi import HTTPException, Request


def get_jwt_secret() -> str:
    import os

    secret = os.getenv("JWT_SECRET")
    if secret:
        return secret
    if os.getenv("NODE_ENV") == "production" or os.getenv("ENV") == "production":
        raise RuntimeError("JWT_SECRET must be set in production")
    return "pisales-jwt-secret-change-in-production"


def get_bearer_token(request: Request) -> Optional[str]:
    auth = request.headers.get("authorization") or request.headers.get("Authorization")
    if auth and auth.lower().startswith("bearer "):
        return auth.split(" ", 1)[1].strip()
    token_cookie = request.cookies.get("pisales_token")
    if token_cookie:
        return token_cookie
    return None


async def require_auth_user(request: Request) -> Dict[str, Optional[str]]:
    token = get_bearer_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Unauthorized")

    try:
        payload = pyjwt.decode(token, get_jwt_secret(), algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")

    user_id = payload.get("userId")
    email = payload.get("email")
    tenant_id = payload.get("tenantId")
    role = payload.get("role")

    if not isinstance(user_id, str) or not isinstance(email, str):
        raise HTTPException(status_code=401, detail="Invalid token")

    return {
        "user_id": user_id,
        "email": email,
        "tenant_id": tenant_id if isinstance(tenant_id, str) else None,
        "role": role if isinstance(role, str) else None,
    }
