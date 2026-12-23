from datetime import datetime
from functools import wraps
from bson import ObjectId
from bson.errors import InvalidId
from flask import g
from flask_jwt_extended import verify_jwt_in_request, get_jwt, get_jwt_identity
from ..db import get_db
from .responses import ApiError


def role_required(*roles):
    """Verifies the JWT, checks revocation, reloads the user (so deactivated
    accounts are blocked immediately) and checks the role. Used on every protected API."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            db = get_db()
            claims = get_jwt()
            jti = claims.get("jti")
            if jti and db.revoked_tokens.find_one({"jti": jti}):
                raise ApiError("Session has been logged out. Please log in again", 401)
            try:
                user_id = ObjectId(get_jwt_identity())
            except (InvalidId, TypeError):
                raise ApiError("Invalid session. Please log in again", 401)
            user = db.users.find_one({"_id": user_id})
            if not user or not user.get("is_active", True):
                raise ApiError("Account not found or deactivated", 401)
            if roles and user["role"] not in roles:
                raise ApiError("You do not have permission to do this", 403)
            if jti:
                db.user_sessions.update_one(
                    {"jti": jti},
                    {"$set": {"last_seen": datetime.utcnow()}},
                )
            g.user = user
            g.jti = jti
            return fn(*args, **kwargs)
        return wrapper
    return decorator
