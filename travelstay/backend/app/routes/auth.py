import hashlib
import os
import secrets
import uuid
from datetime import datetime, timedelta
from flask import Blueprint, current_app, g, request
from flask_jwt_extended import create_access_token, decode_token
from pymongo.errors import DuplicateKeyError
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

from ..db import get_db
from ..services.activity_service import log_activity, notify
from ..utils.auth import role_required
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import EMAIL_RE

bp = Blueprint("auth", __name__, url_prefix="/api/auth")
ALLOWED_AVATAR_EXT = {"png", "jpg", "jpeg", "webp"}
MAX_AVATAR_BYTES = 2 * 1024 * 1024


def token_for(user):
    return create_access_token(identity=str(user["_id"]), additional_claims={"role": user["role"]})


def _hash_token(raw):
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _record_session(db, user, jwt_token):
    try:
        decoded = decode_token(jwt_token)
        jti = decoded.get("jti")
        if jti:
            now = datetime.utcnow()
            db.user_sessions.insert_one({
                "jti": jti,
                "user_id": user["_id"],
                "role": user["role"],
                "user_agent": (request.headers.get("User-Agent") or "")[:180],
                "ip": request.remote_addr or "",
                "created_at": now,
                "last_seen": now,
                "expires_at": datetime.utcfromtimestamp(decoded["exp"]) if decoded.get("exp") else now + timedelta(hours=8),
            })
    except Exception:
        pass


def _issue_auth_token(db, user_id, kind, minutes=30):
    raw = secrets.token_urlsafe(32)
    now = datetime.utcnow()
    db.auth_tokens.delete_many({"user_id": user_id, "kind": kind})
    db.auth_tokens.insert_one({
        "user_id": user_id,
        "kind": kind,
        "token_hash": _hash_token(raw),
        "created_at": now,
        "expires_at": now + timedelta(minutes=minutes),
        "used": False,
    })
    return raw


@bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    errors = {}
    if len(name) < 2:
        errors["name"] = "Enter your full name"
    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address"
    if not phone.replace("+", "").replace(" ", "").isdigit() or not 7 <= len(phone) <= 15:
        errors["phone"] = "Enter a valid phone number (7-15 digits)"
    if len(password) < 6:
        errors["password"] = "Password must be at least 6 characters"
    if errors:
        raise ApiError("Please fix the highlighted fields", 400, errors)

    now = datetime.utcnow()
    user = {
        "name": name, "email": email, "phone": phone,
        "password_hash": generate_password_hash(password),
        "role": "customer", "is_active": True,
        "email_verified": False, "theme": "light",
        "city": "", "bio": "", "avatar_url": "",
        "created_at": now, "last_login_at": now,
    }
    db = get_db()
    try:
        user["_id"] = db.users.insert_one(user).inserted_id
    except DuplicateKeyError:
        raise ApiError("An account with this email already exists", 409, {"email": "Already registered"})

    jwt_tok = token_for(user)
    _record_session(db, user, jwt_tok)
    verify_tok = _issue_auth_token(db, user["_id"], "verify_email", minutes=60 * 24)
    notify(db, user["_id"], "Welcome to TravelStay", "Your account is ready. Verify your email from your profile page anytime.", "success", "/profile")
    log_activity(db, user["_id"], "register", "user", user["_id"], f"Registered {email}", request.remote_addr or "", "customer", name, email)
    return success({"token": jwt_tok, "user": clean(user), "verification_token": verify_tok}, "Account created", 201)


@bp.post("/login")
def login():
    """Shared by both panels. The optional `role` field lets each login page
    refuse accounts that belong to the other panel."""
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    portal = data.get("role")
    db = get_db()
    user = db.users.find_one({"email": email})
    if not user or not check_password_hash(user["password_hash"], password):
        raise ApiError("Incorrect email or password", 401)
    if not user.get("is_active", True):
        raise ApiError("This account has been deactivated. Contact the hotel desk", 403)
    if portal in ("admin", "customer") and user["role"] != portal:
        where = "the admin login page" if user["role"] == "admin" else "the customer login page"
        raise ApiError(f"This account cannot sign in here. Use {where}", 403)
    now = datetime.utcnow()
    db.users.update_one({"_id": user["_id"]}, {"$set": {"last_login_at": now}})
    user["last_login_at"] = now
    jwt_tok = token_for(user)
    _record_session(db, user, jwt_tok)
    log_activity(db, user["_id"], "login", "user", user["_id"], f"Signed in via {portal or user['role']} portal", request.remote_addr or "", user["role"], user["name"], user["email"])
    return success({"token": jwt_tok, "user": clean(user)}, "Logged in")


@bp.post("/logout")
@role_required()
def logout():
    db = get_db()
    jti = getattr(g, "jti", None)
    if jti:
        db.revoked_tokens.update_one({"jti": jti}, {"$set": {"jti": jti, "revoked_at": datetime.utcnow()}}, upsert=True)
        db.user_sessions.delete_one({"jti": jti})
    log_activity(db, g.user["_id"], "logout", "user", g.user["_id"], "Signed out", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "Logged out")


@bp.get("/me")
@role_required()
def me():
    return success(clean(g.user))


@bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        raise ApiError("Enter a valid email address", 400, {"email": "Enter a valid email address"})
    db = get_db()
    user = db.users.find_one({"email": email})
    if not user:
        return success({"sent": True}, "If an account exists for that email, reset instructions have been prepared.")
    raw = _issue_auth_token(db, user["_id"], "reset_password", minutes=30)
    log_activity(db, user["_id"], "forgot_password", "user", user["_id"], "Requested password reset", request.remote_addr or "", user["role"], user["name"], user["email"])
    return success({
        "sent": True,
        "reset_token": raw,
        "expires_in_minutes": 30,
    }, "Password reset token generated (valid for 30 minutes).")


@bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    raw = (data.get("token") or "").strip()
    password = data.get("password") or ""
    if not raw:
        raise ApiError("Reset token is required", 400, {"token": "Required"})
    if len(password) < 6:
        raise ApiError("Password must be at least 6 characters", 400, {"password": "At least 6 characters"})
    db = get_db()
    rec = db.auth_tokens.find_one({
        "token_hash": _hash_token(raw),
        "kind": "reset_password",
        "used": False,
        "expires_at": {"$gt": datetime.utcnow()},
    })
    if not rec:
        raise ApiError("Reset token is invalid or expired", 400)
    user = db.users.find_one({"_id": rec["user_id"]})
    if not user:
        raise ApiError("Account not found", 404)
    db.users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": generate_password_hash(password)}})
    db.auth_tokens.update_one({"_id": rec["_id"]}, {"$set": {"used": True}})
    # Revoke active sessions on password reset
    for s in db.user_sessions.find({"user_id": user["_id"]}):
        db.revoked_tokens.update_one({"jti": s["jti"]}, {"$set": {"jti": s["jti"], "revoked_at": datetime.utcnow()}}, upsert=True)
    db.user_sessions.delete_many({"user_id": user["_id"]})
    notify(db, user["_id"], "Password reset", "Your password was changed successfully.", "info", "/login")
    log_activity(db, user["_id"], "reset_password", "user", user["_id"], "Completed password reset", request.remote_addr or "", user["role"], user["name"], user["email"])
    return success(None, "Password has been reset. You can now log in.")


@bp.post("/request-verification")
@role_required()
def request_verification():
    db = get_db()
    if g.user.get("email_verified"):
        return success({"already_verified": True}, "Your email is already verified")
    raw = _issue_auth_token(db, g.user["_id"], "verify_email", minutes=60 * 24)
    log_activity(db, g.user["_id"], "request_verification", "user", g.user["_id"], "Requested email verification", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success({"verification_token": raw}, "Verification token generated")


@bp.post("/verify-email")
def verify_email():
    data = request.get_json(silent=True) or {}
    raw = (data.get("token") or "").strip()
    if not raw:
        raise ApiError("Verification token is required", 400)
    db = get_db()
    rec = db.auth_tokens.find_one({
        "token_hash": _hash_token(raw),
        "kind": "verify_email",
        "used": False,
        "expires_at": {"$gt": datetime.utcnow()},
    })
    if not rec:
        raise ApiError("Verification token is invalid or expired", 400)
    db.users.update_one({"_id": rec["user_id"]}, {"$set": {"email_verified": True}})
    db.auth_tokens.update_one({"_id": rec["_id"]}, {"$set": {"used": True}})
    user = db.users.find_one({"_id": rec["user_id"]})
    if user:
        notify(db, user["_id"], "Email verified", "Your email address is now verified.", "success", "/profile")
        log_activity(db, user["_id"], "verify_email", "user", user["_id"], "Verified email address", request.remote_addr or "", user["role"], user["name"], user["email"])
    return success(clean(user) if user else None, "Email verified successfully")


@bp.put("/profile")
@role_required()
def update_profile():
    data = request.get_json(silent=True) or {}
    updates = {}
    errors = {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            errors["name"] = "Name must be at least 2 characters"
        else:
            updates["name"] = name
    if "phone" in data:
        phone = (data.get("phone") or "").strip()
        if not phone.replace("+", "").replace(" ", "").isdigit() or not 7 <= len(phone) <= 15:
            errors["phone"] = "Enter a valid phone number (7-15 digits)"
        else:
            updates["phone"] = phone
    if "city" in data:
        updates["city"] = (data.get("city") or "").strip()[:80]
    if "bio" in data:
        updates["bio"] = (data.get("bio") or "").strip()[:300]
    if "theme" in data:
        theme = data.get("theme")
        if theme in ("light", "dark"):
            updates["theme"] = theme
    if errors:
        raise ApiError("Please fix the highlighted fields", 400, errors)
    if not updates:
        raise ApiError("No profile changes provided", 400)
    db = get_db()
    db.users.update_one({"_id": g.user["_id"]}, {"$set": updates})
    updated = db.users.find_one({"_id": g.user["_id"]})
    log_activity(db, g.user["_id"], "update_profile", "user", g.user["_id"], "Updated profile details", request.remote_addr or "", g.user["role"], updated["name"], updated["email"])
    return success(clean(updated), "Profile updated")


@bp.post("/change-password")
@role_required()
def change_password():
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not check_password_hash(g.user["password_hash"], current_pw):
        raise ApiError("Current password is incorrect", 400, {"current_password": "Incorrect password"})
    if len(new_pw) < 6:
        raise ApiError("New password must be at least 6 characters", 400, {"new_password": "At least 6 characters"})
    db = get_db()
    db.users.update_one({"_id": g.user["_id"]}, {"$set": {"password_hash": generate_password_hash(new_pw)}})
    notify(db, g.user["_id"], "Password changed", "Your account password was updated.", "info", "/profile")
    log_activity(db, g.user["_id"], "change_password", "user", g.user["_id"], "Changed password", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "Password updated")


@bp.post("/avatar")
@role_required()
def upload_avatar():
    file = request.files.get("avatar") or request.files.get("image")
    if not file or not file.filename:
        raise ApiError("No image file provided", 400)
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_AVATAR_EXT:
        raise ApiError("Only png, jpg, jpeg and webp files are allowed", 400)
    file.seek(0, 2)
    size = file.tell()
    file.seek(0)
    if size > MAX_AVATAR_BYTES:
        raise ApiError("Profile image must be under 2 MB", 400)
    avatars_dir = os.path.join(current_app.root_path, "..", "uploads", "avatars")
    os.makedirs(avatars_dir, exist_ok=True)
    filename = secure_filename(f"{uuid.uuid4().hex}.{ext}")
    file.save(os.path.join(avatars_dir, filename))
    url = f"/uploads/avatars/{filename}"
    db = get_db()
    db.users.update_one({"_id": g.user["_id"]}, {"$set": {"avatar_url": url}})
    updated = db.users.find_one({"_id": g.user["_id"]})
    log_activity(db, g.user["_id"], "upload_avatar", "user", g.user["_id"], "Updated profile picture", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success({"avatar_url": url, "user": clean(updated)}, "Profile picture updated")


@bp.get("/sessions")
@role_required()
def list_sessions():
    db = get_db()
    cur_jti = getattr(g, "jti", None)
    sessions = list(db.user_sessions.find({"user_id": g.user["_id"]}).sort("last_seen", -1).limit(20))
    for s in sessions:
        s["current"] = (s.get("jti") == cur_jti)
    return success(clean(sessions))


@bp.delete("/sessions/<jti>")
@role_required()
def revoke_session(jti):
    db = get_db()
    session = db.user_sessions.find_one({"jti": jti, "user_id": g.user["_id"]})
    if not session:
        raise ApiError("Session not found", 404)
    db.revoked_tokens.update_one({"jti": jti}, {"$set": {"jti": jti, "revoked_at": datetime.utcnow()}}, upsert=True)
    db.user_sessions.delete_one({"jti": jti})
    log_activity(db, g.user["_id"], "revoke_session", "session", jti, "Revoked login session", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "Session revoked")
