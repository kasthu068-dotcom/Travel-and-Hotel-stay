import os
import uuid
from datetime import datetime
from flask import Blueprint, request, current_app, g
from pymongo.errors import DuplicateKeyError
from werkzeug.utils import secure_filename

from ..db import get_db
from ..services.activity_service import log_activity
from ..services.booking_service import has_upcoming
from ..utils.auth import role_required
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import (oid, to_int, to_price, str_list, ROOM_TYPES, ROOM_STATUSES, CATEGORIES)

ALLOWED_EXT = {"png", "jpg", "jpeg", "webp"}
MAX_BYTES = 2 * 1024 * 1024  # 2 MB

bp = Blueprint("admin_hotels", __name__, url_prefix="/api/admin")


def parse_hotel(data, creating):
    out = {}
    for field in ("name", "city"):
        if creating or field in data:
            value = (data.get(field) or "").strip()
            if not value:
                raise ApiError(f"{field.capitalize()} is required", 400)
            out[field] = value
    for field in ("description", "address", "contact_number"):
        if creating or field in data:
            out[field] = (data.get(field) or "").strip()
    if creating or "category" in data:
        category = data.get("category") or "Standard"
        if category not in CATEGORIES:
            raise ApiError(f"Category must be one of {', '.join(CATEGORIES)}", 400)
        out["category"] = category
    if creating or "facilities" in data:
        out["facilities"] = str_list(data.get("facilities"))
    if creating or "images" in data:
        images = str_list(data.get("images"))
        for img in images:
            il = img.lower()
            if not (il.startswith(("http://", "https://")) or il.startswith("/uploads/")):
                raise ApiError("Images must be full URLs or /uploads/ paths", 400)
        out["images"] = images
    if "is_active" in data:
        out["is_active"] = bool(data["is_active"])
    return out


def parse_room(data, creating):
    out = {}
    if creating or "room_number" in data:
        number = str(data.get("room_number") or "").strip()
        if not number:
            raise ApiError("Room number is required", 400)
        out["room_number"] = number
    if creating or "room_type" in data:
        if data.get("room_type") not in ROOM_TYPES:
            raise ApiError(f"Room type must be one of {', '.join(ROOM_TYPES)}", 400)
        out["room_type"] = data["room_type"]
    if creating or "price_per_night" in data:
        out["price_per_night"] = to_price(data.get("price_per_night"))
    if creating or "max_guests" in data:
        out["max_guests"] = to_int(data.get("max_guests"), "max_guests", minimum=1)
    if creating or "facilities" in data:
        out["facilities"] = str_list(data.get("facilities"))
    if creating or "status" in data:
        status = data.get("status") or "Available"
        if status not in ROOM_STATUSES:
            raise ApiError("Status must be Available or Unavailable", 400)
        out["status"] = status
    return out


@bp.get("/hotels")
@role_required("admin")
def list_hotels():
    db = get_db()
    hotels = list(db.hotels.find().sort("name", 1))
    counts = {r["_id"]: r["n"] for r in db.rooms.aggregate([{"$group": {"_id": "$hotel_id", "n": {"$sum": 1}}}])}
    for h in hotels:
        h["room_count"] = counts.get(h["_id"], 0)
    return success(clean(hotels))


@bp.post("/hotels")
@role_required("admin")
def create_hotel():
    hotel = parse_hotel(request.get_json(silent=True) or {}, True)
    hotel.update(is_active=True, created_at=datetime.utcnow())
    db = get_db()
    hotel["_id"] = db.hotels.insert_one(hotel).inserted_id
    log_activity(db, g.user["_id"], "create_hotel", "hotel", hotel["_id"], f"Created hotel {hotel['name']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(hotel), "Hotel added", 201)


@bp.get("/hotels/<hotel_id>")
@role_required("admin")
def get_hotel(hotel_id):
    hotel = get_db().hotels.find_one({"_id": oid(hotel_id, "hotel id")})
    if not hotel:
        raise ApiError("Hotel not found", 404)
    return success(clean(hotel))


@bp.put("/hotels/<hotel_id>")
@role_required("admin")
def update_hotel(hotel_id):
    db, hid = get_db(), oid(hotel_id, "hotel id")
    changes = parse_hotel(request.get_json(silent=True) or {}, False)
    if not changes:
        raise ApiError("No fields to update", 400)
    if changes.get("is_active") is False and has_upcoming(db, "hotel_id", hid):
        raise ApiError("This hotel has upcoming bookings and cannot be deactivated", 409)
    if not db.hotels.find_one_and_update({"_id": hid}, {"$set": changes}):
        raise ApiError("Hotel not found", 404)
    updated = db.hotels.find_one({"_id": hid})
    log_activity(db, g.user["_id"], "update_hotel", "hotel", hid, f"Updated hotel {updated['name']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(updated), "Hotel updated")


@bp.delete("/hotels/<hotel_id>")
@role_required("admin")
def delete_hotel(hotel_id):
    """Deleting a hotel only deactivates it, and is blocked while bookings are upcoming."""
    db, hid = get_db(), oid(hotel_id, "hotel id")
    hotel = db.hotels.find_one({"_id": hid})
    if not hotel:
        raise ApiError("Hotel not found", 404)
    if has_upcoming(db, "hotel_id", hid):
        raise ApiError("This hotel has upcoming bookings and cannot be deleted", 409)
    db.hotels.update_one({"_id": hid}, {"$set": {"is_active": False}})
    log_activity(db, g.user["_id"], "deactivate_hotel", "hotel", hid, f"Deactivated hotel {hotel['name']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "Hotel deactivated")


@bp.get("/hotels/<hotel_id>/rooms")
@role_required("admin")
def list_rooms(hotel_id):
    db, hid = get_db(), oid(hotel_id, "hotel id")
    hotel = db.hotels.find_one({"_id": hid})
    if not hotel:
        raise ApiError("Hotel not found", 404)
    rooms = list(db.rooms.find({"hotel_id": hid}).sort("room_number", 1))
    return success(clean({"hotel": hotel, "rooms": rooms}))


@bp.post("/hotels/<hotel_id>/rooms")
@role_required("admin")
def add_room(hotel_id):
    db, hid = get_db(), oid(hotel_id, "hotel id")
    if not db.hotels.find_one({"_id": hid}):
        raise ApiError("Hotel not found", 404)
    room = parse_room(request.get_json(silent=True) or {}, True)
    room["hotel_id"] = hid
    try:
        room["_id"] = db.rooms.insert_one(room).inserted_id
    except DuplicateKeyError:
        raise ApiError("This hotel already has a room with that number", 409)
    log_activity(db, g.user["_id"], "create_room", "room", room["_id"], f"Added room {room['room_number']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(clean(room), "Room added", 201)


@bp.put("/rooms/<room_id>")
@role_required("admin")
def update_room(room_id):
    db, rid = get_db(), oid(room_id, "room id")
    changes = parse_room(request.get_json(silent=True) or {}, False)
    if not changes:
        raise ApiError("No fields to update", 400)
    try:
        if not db.rooms.find_one_and_update({"_id": rid}, {"$set": changes}):
            raise ApiError("Room not found", 404)
    except DuplicateKeyError:
        raise ApiError("This hotel already has a room with that number", 409)
    return success(clean(db.rooms.find_one({"_id": rid})), "Room updated")


@bp.delete("/rooms/<room_id>")
@role_required("admin")
def delete_room(room_id):
    db, rid = get_db(), oid(room_id, "room id")
    room = db.rooms.find_one({"_id": rid})
    if not room:
        raise ApiError("Room not found", 404)
    if has_upcoming(db, "room_id", rid):
        raise ApiError("This room has upcoming bookings and cannot be removed", 409)
    db.rooms.delete_one({"_id": rid})
    log_activity(db, g.user["_id"], "delete_room", "room", rid, f"Removed room {room['room_number']}", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success(None, "Room removed")


@bp.post("/hotels/<hotel_id>/images")
@role_required("admin")
def upload_image(hotel_id):
    db, hid = get_db(), oid(hotel_id, "hotel id")
    if not db.hotels.find_one({"_id": hid}):
        raise ApiError("Hotel not found", 404)
    file = request.files.get("image")
    if not file or not file.filename:
        raise ApiError("No file provided", 400)
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXT:
        raise ApiError("Only png, jpg, jpeg and webp files are allowed", 400)
    file.seek(0, 2)
    size = file.tell()
    file.seek(0)
    if size > MAX_BYTES:
        raise ApiError("File must be under 2 MB", 400)
    uploads_dir = os.path.join(current_app.root_path, "..", "uploads")
    os.makedirs(uploads_dir, exist_ok=True)
    filename = secure_filename(f"{uuid.uuid4().hex}.{ext}")
    file.save(os.path.join(uploads_dir, filename))
    url = f"/uploads/{filename}"
    db.hotels.update_one({"_id": hid}, {"$push": {"images": url}})
    return success({"url": url}, "Image uploaded", 201)
