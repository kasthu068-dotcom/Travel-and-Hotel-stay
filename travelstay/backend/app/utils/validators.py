import re
from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId
from .responses import ApiError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ROOM_TYPES = ["Standard", "Deluxe", "Suite", "Family"]
ROOM_STATUSES = ["Available", "Unavailable"]
CATEGORIES = ["Budget", "Standard", "Premium", "Luxury"]


def oid(value, name="id"):
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        raise ApiError(f"Invalid {name}", 400)


def parse_date(value, name):
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except (ValueError, TypeError):
        raise ApiError(f"{name} must be a valid date (YYYY-MM-DD)", 400)


def to_int(value, name, minimum=None, default=None):
    if value in (None, ""):
        if default is not None:
            return default
        raise ApiError(f"{name} is required", 400)
    try:
        number = int(value)
    except (ValueError, TypeError):
        raise ApiError(f"{name} must be a whole number", 400)
    if minimum is not None and number < minimum:
        raise ApiError(f"{name} must be at least {minimum}", 400)
    return number


def to_price(value, name="price_per_night"):
    try:
        number = float(value)
    except (ValueError, TypeError):
        raise ApiError(f"{name} must be a number", 400)
    if number <= 0:
        raise ApiError(f"{name} must be above 0", 400)
    return number


def str_list(value):
    """Accept a list or a comma/newline separated string."""
    if value is None:
        return []
    if isinstance(value, str):
        value = re.split(r"[,\n]", value)
    return [str(v).strip() for v in value if str(v).strip()]
