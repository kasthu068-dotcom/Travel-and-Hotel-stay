import os
from flask import Flask, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException

from .config import Config
from .db import connect
from .utils.responses import ApiError, error

jwt = JWTManager()


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    origins = [o.strip() for o in Config.FRONTEND_ORIGIN.split(",") if o.strip()]
    CORS(app, resources={r"/api/*": {"origins": origins}, r"/uploads/*": {"origins": origins}})
    jwt.init_app(app)
    connect(Config.MONGO_URI, Config.DB_NAME)

    # Ensure uploads directory exists
    uploads_dir = os.path.join(app.root_path, "..", "uploads")
    os.makedirs(uploads_dir, exist_ok=True)

    @app.get("/uploads/<path:filename>")
    def serve_upload(filename):
        return send_from_directory(os.path.abspath(uploads_dir), filename)

    @jwt.unauthorized_loader
    def _missing(reason):
        return error("Please log in to continue", 401)

    @jwt.invalid_token_loader
    def _invalid(reason):
        return error("Invalid session. Please log in again", 401)

    @jwt.expired_token_loader
    def _expired(header, payload):
        return error("Session expired. Please log in again", 401)

    @app.errorhandler(ApiError)
    def _api_error(exc):
        return error(exc.message, exc.status, exc.errors)

    @app.errorhandler(404)
    def _not_found(exc):
        return error("Resource not found", 404)

    @app.errorhandler(405)
    def _bad_method(exc):
        return error("Method not allowed", 405)

    @app.errorhandler(Exception)
    def _unexpected(exc):
        if isinstance(exc, HTTPException):
            return error(exc.description, exc.code)
        app.logger.exception(exc)
        return error("Something went wrong on the server", 500)

    from .routes import auth, hotels, admin_hotels, bookings, admin, dashboard, notifications
    for module in (auth, hotels, admin_hotels, bookings, admin, dashboard, notifications):
        app.register_blueprint(module.bp)

    @app.get("/api/health")
    def health():
        return {"success": True, "message": "TravelStay API is running", "data": None}

    return app
