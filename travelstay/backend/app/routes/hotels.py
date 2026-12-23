import re
from collections import defaultdict
from datetime import datetime
from flask import Blueprint, request, g

from ..db import get_db
from ..services.activity_service import log_activity, notify_admins
from ..services.booking_service import validate_dates, booked_room_ids
from ..utils.auth import role_required
from ..utils.responses import ApiError, success
from ..utils.serialize import clean
from ..utils.validators import oid, to_int

bp = Blueprint("hotels", __name__, url_prefix="/api")


def free_rooms(db, hotel_id, check_in, check_out, guests):
    rooms = list(db.rooms.find({"hotel_id": hotel_id, "status": "Available", "max_guests": {"$gte": guests}})
                 .sort("price_per_night", 1))
    if check_in:
        busy = booked_room_ids(db, check_in, check_out, [r["_id"] for r in rooms])
        rooms = [r for r in rooms if r["_id"] not in busy]
    return rooms


@bp.get("/hotels/search")
def search():
    db = get_db()
    city = (request.args.get("city") or "").strip()
    guests = to_int(request.args.get("guests"), "guests", minimum=1, default=1)
    category = (request.args.get("category") or "").strip()
    facility = (request.args.get("facility") or "").strip()
    sort_by = (request.args.get("sort") or "name_asc").strip()
    min_price = request.args.get("min_price")
    max_price = request.args.get("max_price")
    check_in = check_out = None
    if request.args.get("check_in") or request.args.get("check_out"):
        ci, co = validate_dates(request.args.get("check_in"), request.args.get("check_out"))
        check_in, check_out = ci.isoformat(), co.isoformat()

    query = {"is_active": {"$ne": False}}
    if city:
        query["city"] = {"$regex": re.escape(city), "$options": "i"}
    if category:
        query["category"] = category
    if facility:
        query["facilities"] = {"$regex": re.escape(facility), "$options": "i"}

    hotels = list(db.hotels.find(query).sort("name", 1))
    room_query = {"hotel_id": {"$in": [h["_id"] for h in hotels]}, "status": "Available",
                  "max_guests": {"$gte": guests}}
    if min_price:
        try:
            room_query.setdefault("price_per_night", {})["$gte"] = float(min_price)
        except ValueError:
            pass
    if max_price:
        try:
            room_query.setdefault("price_per_night", {})["$lte"] = float(max_price)
        except ValueError:
            pass

    rooms = list(db.rooms.find(room_query))
    if check_in:
        busy = booked_room_ids(db, check_in, check_out, [r["_id"] for r in rooms])
        rooms = [r for r in rooms if r["_id"] not in busy]
    by_hotel = defaultdict(list)
    for r in rooms:
        by_hotel[r["hotel_id"]].append(r)

    # Attach average rating
    ratings = {row["_id"]: row for row in db.reviews.aggregate([
        {"$group": {"_id": "$hotel_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}}
    ])}

    results = []
    for h in hotels:
        free = by_hotel.get(h["_id"])
        if free:
            h["available_rooms"] = len(free)
            h["from_price"] = min(r["price_per_night"] for r in free)
            rv = ratings.get(h["_id"], {})
            h["avg_rating"] = round(rv.get("avg", 0), 1)
            h["review_count"] = rv.get("count", 0)
            results.append(h)
    if sort_by == "price_asc":
        results.sort(key=lambda x: x["from_price"])
    elif sort_by == "price_desc":
        results.sort(key=lambda x: x["from_price"], reverse=True)
    elif sort_by == "rating_desc":
        results.sort(key=lambda x: (x["avg_rating"], x["review_count"]), reverse=True)

    if request.args.get("paginated") == "1":
        page = to_int(request.args.get("page"), "page", minimum=1, default=1)
        limit = min(to_int(request.args.get("limit"), "limit", minimum=1, default=6), 50)
        total = len(results)
        pages = max(1, (total + limit - 1) // limit)
        page = min(page, pages)
        slice_rows = results[(page - 1) * limit: page * limit]
        return success(clean({"items": slice_rows, "total": total, "page": page, "limit": limit, "pages": pages}))
    return success(clean(results))


@bp.get("/hotels/<hotel_id>")
def hotel_detail(hotel_id):
    db = get_db()
    hotel = db.hotels.find_one({"_id": oid(hotel_id, "hotel id")})
    if not hotel or not hotel.get("is_active", True):
        raise ApiError("Hotel not found", 404)
    hotel["rooms"] = list(db.rooms.find({"hotel_id": hotel["_id"]}).sort("price_per_night", 1))
    rv = list(db.reviews.aggregate([
        {"$match": {"hotel_id": hotel["_id"]}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}}
    ]))
    hotel["avg_rating"] = round(rv[0]["avg"], 1) if rv else 0
    hotel["review_count"] = rv[0]["count"] if rv else 0
    return success(clean(hotel))


@bp.get("/hotels/<hotel_id>/rooms/available")
def available_rooms(hotel_id):
    db = get_db()
    hid = oid(hotel_id, "hotel id")
    if not db.hotels.find_one({"_id": hid, "is_active": {"$ne": False}}):
        raise ApiError("Hotel not found", 404)
    ci, co = validate_dates(request.args.get("check_in"), request.args.get("check_out"))
    guests = to_int(request.args.get("guests"), "guests", minimum=1, default=1)
    return success(clean(free_rooms(db, hid, ci.isoformat(), co.isoformat(), guests)))


@bp.get("/rooms/<room_id>")
def room_detail(room_id):
    db = get_db()
    room = db.rooms.find_one({"_id": oid(room_id, "room id")})
    if not room:
        raise ApiError("Room not found", 404)
    hotel = db.hotels.find_one({"_id": room["hotel_id"]})
    if not hotel or not hotel.get("is_active", True):
        raise ApiError("Hotel not found", 404)
    room["hotel"] = hotel
    return success(clean(room))


# ── Reviews ──────────────────────────────────────────────────────────────────

@bp.get("/hotels/<hotel_id>/reviews")
def list_reviews(hotel_id):
    db = get_db()
    hid = oid(hotel_id, "hotel id")
    if not db.hotels.find_one({"_id": hid}):
        raise ApiError("Hotel not found", 404)
    reviews = list(db.reviews.find({"hotel_id": hid}).sort("created_at", -1).limit(100))
    # attach customer name
    users = {u["_id"]: u["name"] for u in db.users.find(
        {"_id": {"$in": list({r["customer_id"] for r in reviews})}}
    )}
    for r in reviews:
        r["customer_name"] = users.get(r["customer_id"], "Guest")
    return success(clean(reviews))


@bp.post("/hotels/<hotel_id>/reviews")
@role_required("customer")
def add_review(hotel_id):
    db = get_db()
    hid = oid(hotel_id, "hotel id")
    if not db.hotels.find_one({"_id": hid, "is_active": {"$ne": False}}):
        raise ApiError("Hotel not found", 404)

    # Must have a Completed booking at this hotel
    has_completed = db.bookings.find_one({
        "customer_id": g.user["_id"], "hotel_id": hid, "status": "Completed"
    })
    if not has_completed:
        raise ApiError("You can only review hotels where you have completed a stay", 403)

    # One review per customer per hotel
    if db.reviews.find_one({"hotel_id": hid, "customer_id": g.user["_id"]}):
        raise ApiError("You have already reviewed this hotel", 409)

    data = request.get_json(silent=True) or {}
    try:
        rating = int(data.get("rating", 0))
    except (ValueError, TypeError):
        rating = 0
    if not 1 <= rating <= 5:
        raise ApiError("Rating must be between 1 and 5", 400)
    comment = (data.get("comment") or "").strip()
    if len(comment) < 10:
        raise ApiError("Comment must be at least 10 characters", 400)

    review = {"hotel_id": hid, "customer_id": g.user["_id"], "rating": rating,
              "comment": comment, "created_at": datetime.utcnow()}
    review["_id"] = db.reviews.insert_one(review).inserted_id
    review["customer_name"] = g.user["name"]
    log_activity(db, g.user["_id"], "add_review", "hotel", hid, f"Rated {rating}/5", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    notify_admins(db, "New hotel review", f"{g.user['name']} left a {rating}-star review.", "info", f"/hotels/{hid}")
    return success(clean(review), "Review submitted", 201)


# ── Wishlist / Favourites ────────────────────────────────────────────────────

@bp.get("/wishlist")
@role_required("customer")
def list_wishlist():
    db = get_db()
    favs = list(db.wishlists.find({"user_id": g.user["_id"]}).sort("created_at", -1))
    hotel_ids = [f["hotel_id"] for f in favs]
    if not hotel_ids:
        return success([])
    hotels = {h["_id"]: h for h in db.hotels.find({"_id": {"$in": hotel_ids}, "is_active": {"$ne": False}})}
    rooms = list(db.rooms.find({"hotel_id": {"$in": hotel_ids}, "status": "Available"}))
    by_hotel = defaultdict(list)
    for r in rooms:
        by_hotel[r["hotel_id"]].append(r)
    ratings = {row["_id"]: row for row in db.reviews.aggregate([
        {"$match": {"hotel_id": {"$in": hotel_ids}}},
        {"$group": {"_id": "$hotel_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ])}
    out = []
    for f in favs:
        h = hotels.get(f["hotel_id"])
        if not h:
            continue
        free = by_hotel.get(h["_id"], [])
        h["available_rooms"] = len(free)
        h["from_price"] = min((r["price_per_night"] for r in free), default=0)
        rv = ratings.get(h["_id"], {})
        h["avg_rating"] = round(rv.get("avg", 0), 1)
        h["review_count"] = rv.get("count", 0)
        out.append(h)
    return success(clean(out))


@bp.post("/wishlist/<hotel_id>")
@role_required("customer")
def toggle_wishlist(hotel_id):
    db = get_db()
    hid = oid(hotel_id, "hotel id")
    hotel = db.hotels.find_one({"_id": hid, "is_active": {"$ne": False}})
    if not hotel:
        raise ApiError("Hotel not found", 404)
    existing = db.wishlists.find_one({"user_id": g.user["_id"], "hotel_id": hid})
    if existing:
        db.wishlists.delete_one({"_id": existing["_id"]})
        log_activity(db, g.user["_id"], "wishlist_remove", "hotel", hid, f"Removed {hotel['name']} from wishlist", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
        return success({"saved": False}, "Removed from saved hotels")
    db.wishlists.insert_one({"user_id": g.user["_id"], "hotel_id": hid, "created_at": datetime.utcnow()})
    log_activity(db, g.user["_id"], "wishlist_add", "hotel", hid, f"Saved {hotel['name']} to wishlist", request.remote_addr or "", g.user["role"], g.user["name"], g.user["email"])
    return success({"saved": True}, "Added to saved hotels", 201)


@bp.delete("/wishlist/<hotel_id>")
@role_required("customer")
def remove_wishlist(hotel_id):
    db = get_db()
    hid = oid(hotel_id, "hotel id")
    db.wishlists.delete_one({"user_id": g.user["_id"], "hotel_id": hid})
    return success({"saved": False}, "Removed from saved hotels")
