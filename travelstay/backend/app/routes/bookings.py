from flask import Blueprint, request, g

from ..db import get_db
from ..services import booking_service as svc
from ..services.activity_service import log_activity, notify, notify_admins
from ..utils.auth import role_required
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import oid

bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


def load_booking(booking_id):
    booking = get_db().bookings.find_one({"_id": oid(booking_id, "booking id")})
    if not booking:
        raise ApiError("Booking not found", 404)
    if g.user["role"] != "admin" and booking["customer_id"] != g.user["_id"]:
        raise ApiError("This booking belongs to another customer", 403)
    return booking


@bp.post("")
@role_required("customer")
def create():
    db = get_db()
    booking = svc.create_booking(db, g.user, request.get_json(silent=True) or {})
    notify(db, g.user["_id"], "Booking created", f"Reservation {booking['reference']} at {booking['hotel_name']} is pending confirmation.", "success", f"/bookings/{booking['_id']}")
    notify_admins(db, "New booking", f"{g.user['name']} booked {booking['hotel_name']} ({booking['reference']}).", "info", "/admin/bookings")
    log_activity(db, g.user["_id"], "create_booking", "booking", booking["_id"], f"Booked {booking['reference']} ({booking['hotel_name']})", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(booking), "Booking created", 201)


@bp.get("/mine")
@role_required("customer")
def mine():
    db = get_db()
    query = {"customer_id": g.user["_id"]}
    if request.args.get("status"):
        query["status"] = request.args["status"]
    rows = list(db.bookings.find(query).sort("check_in", -1))
    enriched = svc.enrich(db, rows)
    q = (request.args.get("q") or "").strip().lower()
    if q:
        enriched = [
            b for b in enriched
            if q in (b.get("reference") or "").lower()
            or q in (b.get("hotel_name") or "").lower()
            or q in (b.get("hotel_city") or "").lower()
        ]
    return success(clean(enriched))


@bp.get("/<booking_id>")
@role_required()
def detail(booking_id):
    booking = load_booking(booking_id)
    return success(clean(svc.enrich(get_db(), [booking])[0]))


@bp.patch("/<booking_id>/cancel")
@role_required()
def cancel(booking_id):
    db = get_db()
    booking = load_booking(booking_id)
    svc.cancel_booking(db, booking, g.user["role"] == "admin")
    updated = svc.enrich(db, [db.bookings.find_one({"_id": booking["_id"]})])[0]
    notify(db, booking["customer_id"], "Booking cancelled", f"Reservation {booking['reference']} has been cancelled.", "warning", f"/bookings/{booking['_id']}")
    log_activity(db, g.user["_id"], "cancel_booking", "booking", booking["_id"], f"Cancelled {booking['reference']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(updated), "Booking cancelled")
