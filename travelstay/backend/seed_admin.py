"""Seed the admin account (and demo data).

    python seed_admin.py              # admin + demo hotels + demo customer
    python seed_admin.py --admin-only # only the admin account
"""
import sys
from datetime import datetime
from werkzeug.security import generate_password_hash

from app.config import Config
from app.db import connect

HOTELS = [
    ("Hill View Residency", "Munnar", "Premium", "Main Road, Munnar", "9000000004",
     "Family hotel with tea-garden views and a sunrise terrace.", ["WiFi", "Parking", "Breakfast"],
     "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=900"),
    ("Marina Bay Suites", "Chennai", "Luxury", "Beach Road, Chennai", "9000000005",
     "Sea-facing suites a short walk from Marina Beach.", ["WiFi", "Pool", "Gym", "Spa"],
     "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=900"),
    ("Backpackers Nest", "Goa", "Budget", "Calangute, Goa", "9000000006",
     "Simple, friendly rooms ten minutes from the beach.", ["WiFi", "Cafe"],
     "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=900"),
    ("Lakeside Retreat", "Udaipur", "Luxury", "Pichola Lake Road, Udaipur", "9000000007",
     "Heritage-style rooms looking over Lake Pichola.", ["WiFi", "Pool", "Restaurant", "Parking"],
     "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=900"),
]
ROOMS = [("Standard", 1, 2, 1.0), ("Deluxe", 2, 3, 1.5), ("Suite", 3, 4, 2.4), ("Family", 4, 5, 2.0)]
BASE_PRICE = {"Budget": 1200, "Standard": 2000, "Premium": 2500, "Luxury": 5500}


def main():
    db = connect(Config.MONGO_URI, Config.DB_NAME)
    now = datetime.utcnow()
    email = Config.ADMIN_EMAIL.lower()
    if db.users.find_one({"email": email}):
        print(f"Admin already exists: {email}")
    else:
        db.users.insert_one({"name": Config.ADMIN_NAME, "email": email, "phone": "9000000000",
                             "password_hash": generate_password_hash(Config.ADMIN_PASSWORD),
                             "role": "admin", "is_active": True, "created_at": now})
        print(f"Admin created: {email}")
    if "--admin-only" in sys.argv:
        return

    demo = "neha@example.test"
    if not db.users.find_one({"email": demo}):
        db.users.insert_one({"name": "Neha S", "email": demo, "phone": "9000000003",
                             "password_hash": generate_password_hash("Customer@123"),
                             "role": "customer", "is_active": True, "created_at": now})
        print(f"Demo customer created: {demo} / Customer@123")
    if db.hotels.count_documents({}) == 0:
        for name, city, cat, addr, phone, desc, facilities, image in HOTELS:
            hotel_id = db.hotels.insert_one({
                "name": name, "description": desc, "city": city, "address": addr, "contact_number": phone,
                "facilities": facilities, "images": [image], "category": cat, "is_active": True,
                "created_at": now}).inserted_id
            for i, (rtype, floor, guests, factor) in enumerate(ROOMS, start=1):
                db.rooms.insert_one({"hotel_id": hotel_id, "room_number": f"{floor}0{i}", "room_type": rtype,
                                     "price_per_night": float(round(BASE_PRICE[cat] * factor, -1)),
                                     "max_guests": guests, "facilities": ["AC", "TV"], "status": "Available"})
        print(f"Demo hotels created: {len(HOTELS)}")


if __name__ == "__main__":
    main()
