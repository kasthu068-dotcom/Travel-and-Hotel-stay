import re
from datetime import datetime
from flask import Blueprint, Response, g, request
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash

from ..db import get_db
from ..services import booking_service as svc
from ..services.activity_service import log_activity, notify
from ..utils.auth import role_required
from ..utils.export import to_csv_bytes, to_pdf_bytes, to_xlsx_bytes
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import EMAIL_RE, oid, parse_date, to_int

bp = Blueprint("admin", __name__, url_prefix="/api/admin")
STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"]


def booking_filters(db, args):
    query = {}
    status = (args.get("status") or "").strip()
    if status:
        if status not in STATUSES:
            raise ApiError("Unknown status filter", 400)
        query["status"] = status
    hotel_id = (args.get("hotel_id") or "").strip()
    if hotel_id:
        query["hotel_id"] = oid(hotel_id, "hotel id")
    date_range = {}
    if args.get("from"):
        date_range["$gte"] = parse_date(args["from"], "from").isoformat()
    if args.get("to"):
        date_range["$lte"] = parse_date(args["to"], "to").isoformat()
    if "$gte" in date_range and "$lte" in date_range and date_range["$gte"] > date_range["$lte"]:
        raise ApiError("'From' date cannot be after 'To' date", 400)
    if date_range:
        query["check_in"] = date_range
    q = (args.get("q") or "").strip()
    if q:
        pat = {"$regex": re.escape(q), "$options": "i"}
        cust_ids = [u["_id"] for u in db.users.find({"role": "customer", "$or": [{"name": pat}, {"email": pat}]}, {"_id": 1})]
        if cust_ids:
            query["$or"] = [{"reference": pat}, {"customer_id": {"$in": cust_ids}}]
        else:
            query["reference"] = pat
    return query


@bp.get("/bookings")
@role_required("admin")
def list_bookings():
    db = get_db()
    rows = list(db.bookings.find(booking_filters(db, request.args)).sort("created_at", -1).limit(500))
    return success(clean(svc.enrich(db, rows)))


@bp.patch("/bookings/<booking_id>/status")
@role_required("admin")
def update_status(booking_id):
    db = get_db()
    booking = db.bookings.find_one({"_id": oid(booking_id, "booking id")})
    if not booking:
        raise ApiError("Booking not found", 404)
    new_status = (request.get_json(silent=True) or {}).get("status")
    svc.change_status(db, booking, new_status)
    updated = svc.enrich(db, [db.bookings.find_one({"_id": booking["_id"]})])[0]
    kind = "success" if new_status in ("Confirmed", "Completed") else "warning"
    notify(db, booking["customer_id"], f"Booking {new_status}", f"Your booking {booking['reference']} at {updated['hotel_name']} is now {new_status.lower()}.", kind, f"/bookings/{booking['_id']}")
    log_activity(db, g.user["_id"], "update_booking_status", "booking", booking["_id"], f"{booking['reference']} -> {new_status}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(updated), "Status updated")


@bp.get("/customers")
@role_required("admin")
def list_customers():
    db = get_db()
    query = {"role": "customer"}
    if request.args.get("q"):
        pattern = {"$regex": re.escape(request.args["q"].strip()), "$options": "i"}
        query["$or"] = [{"name": pattern}, {"email": pattern}]
    users = list(db.users.find(query).sort("created_at", -1))
    counts = {r["_id"]: r["n"] for r in db.bookings.aggregate([{"$group": {"_id": "$customer_id", "n": {"$sum": 1}}}])}
    for u in users:
        u["booking_count"] = counts.get(u["_id"], 0)
    return success(clean(users))


@bp.patch("/customers/<user_id>")
@role_required("admin")
def toggle_customer(user_id):
    db, uid = get_db(), oid(user_id, "customer id")
    data = request.get_json(silent=True) or {}
    if "is_active" not in data:
        raise ApiError("is_active is required", 400)
    active = bool(data["is_active"])
    result = db.users.update_one({"_id": uid, "role": "customer"}, {"$set": {"is_active": active}})
    if not result.matched_count:
        raise ApiError("Customer not found", 404)
    u = db.users.find_one({"_id": uid})
    log_activity(db, g.user["_id"], "toggle_customer", "user", uid, f"{'Activated' if active else 'Deactivated'} {u['email']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(u), "Customer updated")


@bp.get("/customers/<user_id>/bookings")
@role_required("admin")
def customer_bookings(user_id):
    db = get_db()
    uid = oid(user_id, "customer id")
    if not db.users.find_one({"_id": uid, "role": "customer"}):
        raise ApiError("Customer not found", 404)
    rows = list(db.bookings.find({"customer_id": uid}).sort("check_in", -1))
    return success(clean(svc.enrich(db, rows)))


# ── Full User Management ────────────────────────────────────────────────────

@bp.get("/users")
@role_required("admin")
def list_users():
    db = get_db()
    query = {}
    q = (request.args.get("q") or "").strip()
    role = (request.args.get("role") or "").strip()
    status = (request.args.get("status") or "").strip()
    if q:
        pat = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"name": pat}, {"email": pat}, {"phone": pat}]
    if role in ("customer", "admin"):
        query["role"] = role
    if status == "active":
        query["is_active"] = {"$ne": False}
    elif status == "inactive":
        query["is_active"] = False

    page = to_int(request.args.get("page"), "page", minimum=1, default=1)
    limit = min(to_int(request.args.get("limit"), "limit", minimum=1, default=10), 100)
    total = db.users.count_documents(query)
    pages = max(1, (total + limit - 1) // limit)
    users = list(db.users.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit))
    counts = {r["_id"]: r["n"] for r in db.bookings.aggregate([{"$group": {"_id": "$customer_id", "n": {"$sum": 1}}}])}
    for u in users:
        u["booking_count"] = counts.get(u["_id"], 0)
    summary = {
        "total": db.users.count_documents({}),
        "active": db.users.count_documents({"is_active": {"$ne": False}}),
        "inactive": db.users.count_documents({"is_active": False}),
        "admins": db.users.count_documents({"role": "admin"}),
        "customers": db.users.count_documents({"role": "customer"}),
    }
    return success(clean({"items": users, "total": total, "page": page, "limit": limit, "pages": pages, "summary": summary}))


@bp.post("/users")
@role_required("admin")
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    role = data.get("role") or "customer"
    errors = {}
    if len(name) < 2:
        errors["name"] = "Enter full name"
    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email"
    if not phone.replace("+", "").replace(" ", "").isdigit() or not 7 <= len(phone) <= 15:
        errors["phone"] = "Enter a valid phone (7-15 digits)"
    if len(password) < 6:
        errors["password"] = "Password must be at least 6 characters"
    if role not in ("customer", "admin"):
        errors["role"] = "Role must be customer or admin"
    if errors:
        raise ApiError("Please fix the highlighted fields", 400, errors)

    db = get_db()
    now = datetime.utcnow()
    user = {
        "name": name, "email": email, "phone": phone,
        "password_hash": generate_password_hash(password),
        "role": role, "is_active": bool(data.get("is_active", True)),
        "email_verified": bool(data.get("email_verified", False)),
        "theme": "light", "city": (data.get("city") or "").strip(), "bio": "", "avatar_url": "",
        "created_at": now,
    }
    try:
        user["_id"] = db.users.insert_one(user).inserted_id
    except DuplicateKeyError:
        raise ApiError("An account with this email already exists", 409, {"email": "Already exists"})
    log_activity(db, g.user["_id"], "create_user", "user", user["_id"], f"Created {role} {email}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(user), "User created", 201)


@bp.get("/users/<user_id>")
@role_required("admin")
def get_user_detail(user_id):
    db = get_db()
    uid = oid(user_id, "user id")
    user = db.users.find_one({"_id": uid})
    if not user:
        raise ApiError("User not found", 404)
    bookings = svc.enrich(db, list(db.bookings.find({"customer_id": uid}).sort("check_in", -1).limit(50)))
    activities = list(db.activity_logs.find({"user_id": uid}).sort("created_at", -1).limit(20))
    return success(clean({"user": user, "bookings": bookings, "activities": activities}))


@bp.put("/users/<user_id>")
@role_required("admin")
def update_user(user_id):
    db, uid = get_db(), oid(user_id, "user id")
    target = db.users.find_one({"_id": uid})
    if not target:
        raise ApiError("User not found", 404)
    data = request.get_json(silent=True) or {}
    updates = {}
    errors = {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            errors["name"] = "Name must be at least 2 characters"
        else:
            updates["name"] = name
    if "email" in data:
        email = (data.get("email") or "").strip().lower()
        if not EMAIL_RE.match(email):
            errors["email"] = "Enter a valid email"
        else:
            updates["email"] = email
    if "phone" in data:
        phone = (data.get("phone") or "").strip()
        if not phone.replace("+", "").replace(" ", "").isdigit() or not 7 <= len(phone) <= 15:
            errors["phone"] = "Enter a valid phone (7-15 digits)"
        else:
            updates["phone"] = phone
    if "role" in data:
        if data["role"] not in ("customer", "admin"):
            errors["role"] = "Role must be customer or admin"
        elif uid == g.user["_id"] and data["role"] != "admin":
            raise ApiError("You cannot remove your own admin role", 409)
        else:
            updates["role"] = data["role"]
    if "is_active" in data:
        if uid == g.user["_id"] and not bool(data["is_active"]):
            raise ApiError("You cannot deactivate your own account", 409)
        updates["is_active"] = bool(data["is_active"])
    if "email_verified" in data:
        updates["email_verified"] = bool(data["email_verified"])
    if "city" in data:
        updates["city"] = (data.get("city") or "").strip()[:80]
    if data.get("password"):
        if len(data["password"]) < 6:
            errors["password"] = "Password must be at least 6 characters"
        else:
            updates["password_hash"] = generate_password_hash(data["password"])
    if errors:
        raise ApiError("Please fix the highlighted fields", 400, errors)
    if not updates:
        raise ApiError("No fields to update", 400)
    try:
        db.users.update_one({"_id": uid}, {"$set": updates})
    except DuplicateKeyError:
        raise ApiError("Another user already uses that email", 409, {"email": "Already in use"})
    updated = db.users.find_one({"_id": uid})
    log_activity(db, g.user["_id"], "update_user", "user", uid, f"Updated user {updated['email']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(updated), "User updated")


@bp.delete("/users/<user_id>")
@role_required("admin")
def delete_user(user_id):
    db, uid = get_db(), oid(user_id, "user id")
    if uid == g.user["_id"]:
        raise ApiError("You cannot delete your own account", 409)
    target = db.users.find_one({"_id": uid})
    if not target:
        raise ApiError("User not found", 404)
    if svc.has_upcoming(db, "customer_id", uid):
        raise ApiError("User has upcoming bookings and cannot be deleted", 409)
    db.users.delete_one({"_id": uid})
    db.user_sessions.delete_many({"user_id": uid})
    db.notifications.delete_many({"user_id": uid})
    log_activity(db, g.user["_id"], "delete_user", "user", uid, f"Deleted user {target['email']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "User deleted")


# ── Notification Management ─────────────────────────────────────────────────

@bp.get("/notifications")
@role_required("admin")
def admin_list_notifications():
    db = get_db()
    rows = list(db.notifications.find().sort("created_at", -1).limit(100))
    umap = {u["_id"]: u for u in db.users.find({"_id": {"$in": list({r["user_id"] for r in rows})}}, {"name": 1, "email": 1})}
    for r in rows:
        u = umap.get(r["user_id"], {})
        r["user_name"] = u.get("name", "User")
        r["user_email"] = u.get("email", "")
    return success(clean(rows))


@bp.post("/notifications/broadcast")
@role_required("admin")
def admin_broadcast_notification():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    message = (data.get("message") or "").strip()
    kind = data.get("kind") or "info"
    target = data.get("target") or "customers"
    link = (data.get("link") or "").strip()
    if not title or not message:
        raise ApiError("Title and message are required", 400)
    if kind not in ("info", "success", "warning", "error"):
        kind = "info"
    db = get_db()
    if target == "all":
        users = list(db.users.find({"is_active": {"$ne": False}}, {"_id": 1}))
    elif target == "customers":
        users = list(db.users.find({"role": "customer", "is_active": {"$ne": False}}, {"_id": 1}))
    else:
        uid = oid(target, "user id")
        u = db.users.find_one({"_id": uid})
        if not u:
            raise ApiError("Target user not found", 404)
        users = [u]
    now = datetime.utcnow()
    if users:
        db.notifications.insert_many([
            {"user_id": u["_id"], "title": title, "message": message, "kind": kind, "link": link, "is_read": False, "created_at": now}
            for u in users
        ])
    log_activity(db, g.user["_id"], "send_notification", "notification", "", f"Sent '{title}' to {len(users)} user(s)", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success({"sent_count": len(users)}, f"Notification sent to {len(users)} user(s)", 201)


# ── Audit Logs & Settings ───────────────────────────────────────────────────

@bp.get("/logs")
@role_required("admin")
def audit_logs():
    db = get_db()
    query = {}
    q = (request.args.get("q") or "").strip()
    role = (request.args.get("role") or "").strip()
    if q:
        pat = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"action": pat}, {"details": pat}, {"user_name": pat}, {"user_email": pat}]
    if role in ("customer", "admin"):
        query["role"] = role
    page = to_int(request.args.get("page"), "page", minimum=1, default=1)
    limit = min(to_int(request.args.get("limit"), "limit", minimum=1, default=20), 100)
    total = db.activity_logs.count_documents(query)
    pages = max(1, (total + limit - 1) // limit)
    items = list(db.activity_logs.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit))
    return success(clean({"items": items, "total": total, "page": page, "limit": limit, "pages": pages}))


@bp.get("/settings")
@role_required("admin")
def get_settings():
    db = get_db()
    doc = db.settings.find_one({"_id": "platform"}) or {
        "_id": "platform",
        "site_name": "TravelStay",
        "support_email": "support@travelstay.test",
        "support_phone": "+91 90000 00000",
        "tax_rate_percent": 12,
        "cancellation_policy": "Customers may cancel Pending or Confirmed bookings before the check-in date.",
        "inactivity_timeout_minutes": 15,
    }
    return success(clean(doc))


@bp.put("/settings")
@role_required("admin")
def update_settings():
    data = request.get_json(silent=True) or {}
    updates = {
        "site_name": (data.get("site_name") or "TravelStay").strip()[:60],
        "support_email": (data.get("support_email") or "support@travelstay.test").strip()[:100],
        "support_phone": (data.get("support_phone") or "+91 90000 00000").strip()[:40],
        "cancellation_policy": (data.get("cancellation_policy") or "").strip()[:400],
        "inactivity_timeout_minutes": to_int(data.get("inactivity_timeout_minutes"), "inactivity_timeout_minutes", minimum=5, default=15),
        "updated_at": datetime.utcnow(),
    }
    db = get_db()
    db.settings.update_one({"_id": "platform"}, {"$set": updates}, upsert=True)
    log_activity(db, g.user["_id"], "update_settings", "settings", "platform", "Updated platform settings", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(db.settings.find_one({"_id": "platform"})), "Settings saved")


# ── Reports & Exports (CSV, Excel, PDF) ─────────────────────────────────────

@bp.get("/reports/bookings")
@role_required("admin")
def report():
    db = get_db()
    rows = list(db.bookings.find(booking_filters(db, {**request.args.to_dict(), "from": request.args.get("from"),
                                                      "to": request.args.get("to")})).sort("check_in", 1))
    rows = svc.enrich(db, rows)
    earning = [r for r in rows if r["status"] in ("Confirmed", "Completed")]
    summary = {"total_bookings": len(rows), "earning_bookings": len(earning),
               "revenue": round(sum(r["total_amount"] for r in earning), 2)}
    return success(clean({"summary": summary, "bookings": rows}))


@bp.get("/reports/export")
@role_required("admin")
def export_report():
    db = get_db()
    fmt = (request.args.get("format") or "csv").lower()
    if fmt not in ("csv", "xlsx", "pdf"):
        raise ApiError("Export format must be csv, xlsx or pdf", 400)
    rows = list(db.bookings.find(booking_filters(db, request.args)).sort("check_in", 1))
    rows = svc.enrich(db, rows)
    earning = [r for r in rows if r["status"] in ("Confirmed", "Completed")]
    revenue = round(sum(r["total_amount"] for r in earning), 2)

    headers = ["Reference", "Customer", "Email", "Hotel", "Room", "Check-in", "Check-out", "Nights", "Amount", "Tax", "Grand Total", "Status"]
    data_rows = [
        [
            b.get("reference", ""),
            b.get("customer_name", ""),
            b.get("customer_email", ""),
            b.get("hotel_name", ""),
            f"{b.get('room_type', '')} {b.get('room_number', '')}".strip(),
            b.get("check_in", ""),
            b.get("check_out", ""),
            b.get("nights", 0),
            b.get("total_amount", 0),
            b.get("tax_amount", 0),
            b.get("grand_total", b.get("total_amount", 0)),
            b.get("status", ""),
        ]
        for b in rows
    ]

    log_activity(db, g.user["_id"], "export_report", "report", fmt, f"Exported {len(rows)} booking(s) as {fmt.upper()}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])

    if fmt == "csv":
        payload = to_csv_bytes(headers, data_rows)
        return Response(payload, mimetype="text/csv", headers={"Content-Disposition": "attachment; filename=travelstay-report.csv"})
    if fmt == "xlsx":
        payload = to_xlsx_bytes("Bookings Report", headers, data_rows)
        return Response(
            payload,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=travelstay-report.xlsx"},
        )
    lines = [
        f"Total bookings: {len(rows)}   Earning bookings: {len(earning)}   Revenue: INR {revenue:,.2f}",
        "-" * 96,
        f"{'Reference':<18} {'Customer':<18} {'Hotel':<20} {'Check-in':<11} {'Amount':>10} {'Status':<10}",
        "-" * 96,
    ]
    for b in rows:
        lines.append(
            f"{str(b.get('reference', ''))[:17]:<18} "
            f"{str(b.get('customer_name', ''))[:17]:<18} "
            f"{str(b.get('hotel_name', ''))[:19]:<20} "
            f"{str(b.get('check_in', '')):<11} "
            f"{b.get('total_amount', 0):>10.2f} "
            f"{str(b.get('status', '')):<10}"
        )
    payload = to_pdf_bytes("TravelStay Bookings Report", f"Generated {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", lines)
    return Response(payload, mimetype="application/pdf", headers={"Content-Disposition": "attachment; filename=travelstay-report.pdf"})
