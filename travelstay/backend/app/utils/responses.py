from flask import jsonify


class ApiError(Exception):
    def __init__(self, message, status=400, errors=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.errors = errors or {}


def success(data=None, message="OK", status=200):
    return jsonify({"success": True, "message": message, "data": data}), status


def error(message, status=400, errors=None):
    return jsonify({"success": False, "message": message, "errors": errors or {}}), status
