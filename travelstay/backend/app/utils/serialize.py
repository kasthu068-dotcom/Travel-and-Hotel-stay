from datetime import date, datetime
from bson import ObjectId


def clean(obj):
    """Make Mongo documents JSON-safe (and never leak password hashes)."""
    if isinstance(obj, dict):
        return {k: clean(v) for k, v in obj.items() if k != "password_hash"}
    if isinstance(obj, list):
        return [clean(i) for i in obj]
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    return obj
