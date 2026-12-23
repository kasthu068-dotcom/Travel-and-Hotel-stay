"""Helpers for user activity tracking, admin audit logs, and in-app notifications."""
from datetime import datetime


def log_activity(db, user_id, action, target_type="", target_id="", details="", ip="", role="", user_name="", user_email=""):
    """Record a user or admin action in activity_logs."""
    try:
        db.activity_logs.insert_one({
            "user_id": user_id,
            "user_name": user_name,
            "user_email": user_email,
            "role": role,
            "action": action,
            "target_type": target_type,
            "target_id": str(target_id) if target_id else "",
            "details": details,
            "ip": ip,
            "created_at": datetime.utcnow(),
        })
    except Exception:
        pass


def notify(db, user_id, title, message, kind="info", link=""):
    """Create a notification for a single user."""
    try:
        db.notifications.insert_one({
            "user_id": user_id,
            "title": title,
            "message": message,
            "kind": kind,
            "link": link,
            "is_read": False,
            "created_at": datetime.utcnow(),
        })
    except Exception:
        pass


def notify_admins(db, title, message, kind="info", link=""):
    """Send a notification to every active admin."""
    try:
        admins = list(db.users.find({"role": "admin", "is_active": {"$ne": False}}, {"_id": 1}))
        if not admins:
            return
        now = datetime.utcnow()
        db.notifications.insert_many([
            {
                "user_id": a["_id"],
                "title": title,
                "message": message,
                "kind": kind,
                "link": link,
                "is_read": False,
                "created_at": now,
            }
            for a in admins
        ])
    except Exception:
        pass
