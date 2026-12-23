import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


class Config:
    MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
    DB_NAME = os.getenv("DB_NAME", "travelstay_db")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-only-change-me")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=int(os.getenv("JWT_EXPIRY_HOURS", "8")))
    FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
    ADMIN_NAME = os.getenv("ADMIN_NAME", "TravelStay Admin")
    ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@travelstay.test")
    ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@12345")
