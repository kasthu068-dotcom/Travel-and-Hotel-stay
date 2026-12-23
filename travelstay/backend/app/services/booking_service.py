from datetime import date, datetime, timedelta
from pymongo import ReturnDocument
from pymongo.errors import BulkWriteError

from ..utils.responses import ApiError
from ..utils.validators import oid, parse_date, to_int

BLOCKING = ["Pending", "Confirmed", "Completed"]  # statuses that occupy a room
PAYMENT_METHODS = ["cash_at_hotel", "mock_online"]
TRANSITIONS = {"Pending": ["Confirmed", "Cancelled"], "Confirmed": ["Completed", "Cancelled"]}


def validate_dates(check_in, check_out):
    ci = parse_date(check_in, "check_in")
    co = parse_date(check_out, "check_out")
    if ci < date.today():
        raise ApiError("Check-in date cannot be in the past", 400)
    if co <= ci:
        raise ApiError("Check-out must be after check-in", 400)
    return ci, co


def overlap_filter(check_in, check_out):
    """existing.check_in < new.check_out AND existing.check_out > new.check_in.
    Same-day turnover is allowed (Dec 20-22 then Dec 22-24)."""
    return {"status": {"$in": BLOCKING}, "check_in": {"$lt": check_out}, "check_out": {"$gt": check_in}}


def booked_room_ids(db, check_in, check_out, room_ids):
    return set(db.bookings.distinct("room_id", {"room_id": {"$in": room_ids},
                                                **overlap_filter(check_in, check_out)}))


def has_upcoming(db, field, value):
    today = date.today().isoformat()
    return db.bookings.count_documents({field: value, "status": {"$in": ["Pending", "Confirmed"]},
                                        "check_out": {"$gt": today}}) > 0


def next_reference(db):
    day = datetime.utcnow().strftime("%Y%m%d")
    counter = db.counters.find_one_and_update({"_id": f"booking-{day}"}, {"$inc": {"seq": 1}},
                                              upsert=True, return_document=ReturnDocument.AFTER)
    return f"TS-{day}-{counter['seq']:04d}"


def enrich(db, bookings):
    """Attach hotel / room / customer names so the UI needs no extra calls."""
    hotels = {h["_id"]: h for h in db.hotels.find({"_id": {"$in": list({b["hotel_id"] for b in bookings})}})}
    rooms = {r["_id"]: r for r in db.rooms.find({"_id": {"$in": list({b["room_id"] for b in bookings})}})}
    users = {u["_id"]: u for u in db.users.find({"_id": {"$in": list({b["customer_id"] for b in bookings})}})}
    for b in bookings:
        h, r, u = hotels.get(b["hotel_id"], {}), rooms.get(b["room_id"], {}), users.get(b["customer_id"], {})
        b.update(hotel_name=h.get("name", "(removed hotel)"), hotel_city=h.get("city", ""),
                 room_number=r.get("room_number", "-"), room_type=r.get("room_type", "-"),
                 customer_name=u.get("name", "(unknown)"), customer_email=u.get("email", ""))
    return bookings


def create_booking(db, user, data):
    room_id = oid(data.get("room_id"), "room_id")
    ci, co = validate_dates(data.get("check_in"), data.get("check_out"))
    check_in, check_out = ci.isoformat(), co.isoformat()
    guests = to_int(data.get("guests"), "guests", minimum=1)
    method = data.get("payment_method") or "cash_at_hotel"
    if method not in PAYMENT_METHODS:
        raise ApiError("payment_method must be cash_at_hotel or mock_online", 400)

    room = db.rooms.find_one({"_id": room_id})
    if not room:
        raise ApiError("Room not found", 404)
    hotel = db.hotels.find_one({"_id": room["hotel_id"]})
    if not hotel or not hotel.get("is_active", True):
        raise ApiError("This hotel is not accepting bookings", 409)
    if guests > room["max_guests"]:
        raise ApiError(f"This room sleeps at most {room['max_guests']} guests", 400)
    if room["status"] != "Available":
        raise ApiError("Room is not available for these dates", 409)
    if db.bookings.find_one({"room_id": room_id, **overlap_filter(check_in, check_out)}):
        raise ApiError("Room is not available for these dates", 409)

    nights = (co - ci).days
    price = float(room["price_per_night"])
    total_amount = round(price * nights, 2)
    tax_amount = round(total_amount * 0.12, 2)
    grand_total = round(total_amount + tax_amount, 2)
    now = datetime.utcnow()
    booking = {
        "reference": next_reference(db), "customer_id": user["_id"], "hotel_id": hotel["_id"], "room_id": room_id,
        "check_in": check_in, "check_out": check_out, "guests": guests, "nights": nights,
        "price_per_night": price, "total_amount": total_amount,  # nights × price, used for revenue
        "tax_amount": tax_amount, "grand_total": grand_total,    # 12% GST
        "status": "Pending", "payment_method": method,
        "payment_status": "mock_paid" if method == "mock_online" else "unpaid",
        "created_at": now, "updated_at": now,
    }
    inserted = db.bookings.insert_one(booking)

    # Race-condition guard: the unique (room_id, date) index rejects a second writer.
    locks = [{"room_id": room_id, "date": (ci + timedelta(days=i)).isoformat(), "booking_id": inserted.inserted_id}
             for i in range(nights)]
    try:
        db.room_nights.insert_many(locks)
    except BulkWriteError:
        db.room_nights.delete_many({"booking_id": inserted.inserted_id})
        db.bookings.delete_one({"_id": inserted.inserted_id})
        raise ApiError("Room is not available for these dates", 409)
    return enrich(db, [booking])[0]


def set_status(db, booking, new_status):
    db.bookings.update_one({"_id": booking["_id"]}, {"$set": {"status": new_status, "updated_at": datetime.utcnow()}})
    if new_status == "Cancelled":
        db.room_nights.delete_many({"booking_id": booking["_id"]})  # free the nights again


def cancel_booking(db, booking, is_admin):
    if booking["status"] not in ("Pending", "Confirmed"):
        raise ApiError(f"A {booking['status'].lower()} booking cannot be cancelled", 409)
    if not is_admin and date.today().isoformat() >= booking["check_in"]:
        raise ApiError("Bookings cannot be cancelled on or after the check-in date", 409)
    set_status(db, booking, "Cancelled")


def change_status(db, booking, new_status):
    if new_status not in TRANSITIONS.get(booking["status"], []):
        raise ApiError(f"Cannot change a {booking['status']} booking to {new_status}", 409)
    set_status(db, booking, new_status)
