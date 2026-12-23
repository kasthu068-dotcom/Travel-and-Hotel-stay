"""Single MongoClient per application + index creation."""
from pymongo import MongoClient, ASCENDING

_client = None
_db = None


def connect(uri, db_name):
    global _client, _db
    _client = MongoClient(uri, serverSelectionTimeoutMS=8000)
    _db = _client[db_name]
    try:
        create_indexes(_db)
    except Exception as exc:  # keep the app bootable so the error is readable
        print("\n[TravelStay] Could not reach MongoDB. Check MONGO_URI / Atlas IP access list.")
        print(f"[TravelStay] {exc}\n")
    return _db


def get_db():
    return _db


def create_indexes(db):
    db.users.create_index("email", unique=True)
    db.hotels.create_index("city")
    db.rooms.create_index([("hotel_id", ASCENDING), ("room_number", ASCENDING)], unique=True)
    db.bookings.create_index("reference", unique=True)
    db.bookings.create_index([("room_id", ASCENDING), ("status", ASCENDING),
                              ("check_in", ASCENDING), ("check_out", ASCENDING)])
    db.bookings.create_index("customer_id")
    # Night-lock collection: one document per room per night. The unique index is
    # what stops two simultaneous requests from booking the same night.
    db.room_nights.create_index([("room_id", ASCENDING), ("date", ASCENDING)], unique=True)
    db.reviews.create_index([("hotel_id", ASCENDING), ("created_at", ASCENDING)])
    db.reviews.create_index([("hotel_id", ASCENDING), ("customer_id", ASCENDING)], unique=True)
    db.notifications.create_index([("user_id", ASCENDING), ("created_at", -1)])
    db.notifications.create_index([("user_id", ASCENDING), ("is_read", ASCENDING)])
    db.activity_logs.create_index([("created_at", -1)])
    db.activity_logs.create_index([("user_id", ASCENDING), ("created_at", -1)])
    db.auth_tokens.create_index("token_hash", unique=True)
    db.auth_tokens.create_index("expires_at")
    db.user_sessions.create_index("jti", unique=True)
    db.user_sessions.create_index([("user_id", ASCENDING), ("last_seen", -1)])
    db.revoked_tokens.create_index("jti", unique=True)
    db.wishlists.create_index([("user_id", ASCENDING), ("hotel_id", ASCENDING)], unique=True)
