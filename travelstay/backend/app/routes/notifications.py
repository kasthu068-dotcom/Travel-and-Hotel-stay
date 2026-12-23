from flask import Blueprint, g, request

from ..db import get_db
from ..utils.auth import role_required
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import oid, to_int

bp = Blueprint("notifications", __name__, url_prefix="/api")


@bp.get("/notifications")
@role_required()
def list_notifications():
    db = get_db()
    limit = min(to_int(request.args.get("limit"), "limit", minimum=1, default=20), 100)
    page = to_int(request.args.get("page"), "page", minimum=1, default=1)
    query = {"user_id": g.user["_id"]}
    total = db.notifications.count_documents(query)
    unread = db.notifications.count_documents({**query, "is_read": False})
    items = list(
        db.notifications.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return success(clean({"items": items, "unread_count": unread, "total": total, "page": page}))


@bp.patch("/notifications/<notification_id>/read")
@role_required()
def mark_read(notification_id):
    db = get_db()
    nid = oid(notification_id, "notification id")
    res = db.notifications.update_one(
        {"_id": nid, "user_id": g.user["_id"]},
        {"$set": {"is_read": True}},
    )
    if not res.matched_count:
        raise ApiError("Notification not found", 404)
    return success(None, "Marked as read")


@bp.patch("/notifications/read-all")
@role_required()
def mark_all_read():
    get_db().notifications.update_many(
        {"user_id": g.user["_id"], "is_read": False},
        {"$set": {"is_read": True}},
    )
    return success(None, "All notifications marked as read")


@bp.get("/activity/mine")
@role_required()
def my_activity():
    db = get_db()
    limit = min(to_int(request.args.get("limit"), "limit", minimum=1, default=15), 100)
    page = to_int(request.args.get("page"), "page", minimum=1, default=1)
    query = {"user_id": g.user["_id"]}
    total = db.activity_logs.count_documents(query)
    items = list(
        db.activity_logs.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return success(clean({"items": items, "total": total, "page": page}))
