from datetime import date, datetime, timedelta
from flask import Blueprint, g

from ..db import get_db
from ..services import booking_service as svc
from ..utils.auth import role_required
from ..utils.responses import success
from ..utils.serialize import clean

bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")
STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"]


def status_counts(db, match):
    counts = {s: 0 for s in STATUSES}
    for row in db.bookings.aggregate([{"$match": match}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        counts[row["_id"]] = row["n"]
    return counts


@bp.get("/admin")
@role_required("admin")
def admin_dashboard():
    db = get_db()
    revenue = list(db.bookings.aggregate([{"$match": {"status": {"$in": ["Confirmed", "Completed"]}}},
                                          {"$group": {"_id": None, "total": {"$sum": "$total_amount"}}}]))
    recent = list(db.bookings.find().sort("created_at", -1).limit(6))
    counts = status_counts(db, {})

    users_total = db.users.count_documents({})
    active_users = db.users.count_documents({"is_active": {"$ne": False}})
    inactive_users = db.users.count_documents({"is_active": False})
    admin_count = db.users.count_documents({"role": "admin"})

    # Monthly revenue (last 6 months by check_in month)
    now = datetime.utcnow()
    months = []
    y, m = now.year, now.month
    for _ in range(6):
        months.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    months.reverse()
    rev_by_month = {mo: {"month": mo, "revenue": 0.0, "bookings": 0} for mo in months}
    for b in db.bookings.find({"status": {"$in": ["Confirmed", "Completed"]}}):
        mo = (b.get("check_in") or "")[:7]
        if mo in rev_by_month:
            rev_by_month[mo]["revenue"] = round(rev_by_month[mo]["revenue"] + float(b.get("total_amount") or 0), 2)
            rev_by_month[mo]["bookings"] += 1

    # Bookings & revenue by hotel (top 6)
    hotel_map = {h["_id"]: h["name"] for h in db.hotels.find({}, {"name": 1})}
    by_hotel_raw = list(db.bookings.aggregate([
        {"$group": {
            "_id": "$hotel_id",
            "bookings": {"$sum": 1},
            "revenue": {"$sum": {"$cond": [{"$in": ["$status", ["Confirmed", "Completed"]]}, "$total_amount", 0]}},
        }},
        {"$sort": {"bookings": -1}},
        {"$limit": 6},
    ]))
    bookings_by_hotel = [
        {"hotel": hotel_map.get(r["_id"], "Removed hotel"), "bookings": r["bookings"], "revenue": round(float(r["revenue"]), 2)}
        for r in by_hotel_raw
    ]

    recent_activities = list(db.activity_logs.find().sort("created_at", -1).limit(8))
    unread_notifications = db.notifications.count_documents({"user_id": g.user["_id"], "is_read": False})

    return success(clean({
        "hotels": db.hotels.count_documents({"is_active": {"$ne": False}}),
        "rooms": db.rooms.count_documents({}),
        "customers": db.users.count_documents({"role": "customer"}),
        "users_total": users_total,
        "active_users": active_users,
        "inactive_users": inactive_users,
        "admin_count": admin_count,
        "bookings_total": sum(counts.values()),
        "bookings_by_status": counts,
        "revenue": round(revenue[0]["total"], 2) if revenue else 0,
        "recent_bookings": svc.enrich(db, recent),
        "monthly_revenue": [rev_by_month[mo] for mo in months],
        "bookings_by_hotel": bookings_by_hotel,
        "recent_activities": recent_activities,
        "unread_notifications": unread_notifications,
    }))


@bp.get("/customer")
@role_required("customer")
def customer_dashboard():
    db = get_db()
    mine = {"customer_id": g.user["_id"]}
    counts = status_counts(db, mine)
    upcoming = db.bookings.find_one({**mine, "status": {"$in": ["Pending", "Confirmed"]},
                                     "check_out": {"$gt": date.today().isoformat()}}, sort=[("check_in", 1)])
    spent = list(db.bookings.aggregate([
        {"$match": {**mine, "status": {"$in": ["Confirmed", "Completed"]}}},
        {"$group": {"_id": None, "total": {"$sum": {"$ifNull": ["$grand_total", "$total_amount"]}}}},
    ]))
    recent_activity = list(db.activity_logs.find({"user_id": g.user["_id"]}).sort("created_at", -1).limit(6))
    unread_notifications = db.notifications.count_documents({"user_id": g.user["_id"], "is_read": False})
    wishlist_count = db.wishlists.count_documents({"user_id": g.user["_id"]})
    return success(clean({
        "name": g.user["name"], "total": sum(counts.values()), "by_status": counts,
        "upcoming_stay": svc.enrich(db, [upcoming])[0] if upcoming else None,
        "total_spent": round(float(spent[0]["total"]), 2) if spent else 0,
        "recent_activity": recent_activity,
        "unread_notifications": unread_notifications,
        "wishlist_count": wishlist_count,
        "email_verified": bool(g.user.get("email_verified", False)),
        "avatar_url": g.user.get("avatar_url", ""),
    }))
