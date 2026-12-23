# TravelStay — Travel and Hotel Booking Management System

React (Vite) frontend · Flask REST API · MongoDB (Atlas or local) · JWT auth.

Two separate panels with separate logins:

| Panel | Login page | After login |
|---|---|---|
| Customer | `/login` (sign up at `/register`) | `/dashboard` |
| Admin | `/admin/login` | `/admin/dashboard` |

An admin account cannot sign in on the customer page and vice versa.

## 1. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows      (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env         # macOS/Linux: cp .env.example .env
```

Edit `backend/.env`:

- `MONGO_URI` — your Atlas connection string (`mongodb+srv://user:password@cluster-host/`) or `mongodb://localhost:27017` for a local MongoDB.
  On Atlas: create a free cluster, a database user, and add your IP under **Network Access**.
- `JWT_SECRET_KEY` — any long random string.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — the admin login you will use.

Create the admin and demo data, then start the API:

```bash
python seed_admin.py            # admin + 4 demo hotels + demo customer
python run.py                   # http://localhost:5000  (health: /api/health)
```

Use `python seed_admin.py --admin-only` if you do not want demo hotels.
Demo customer: `neha@example.test` / `Customer@123`.

## 2. Frontend

```bash
cd frontend
copy .env.example .env          # macOS/Linux: cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

## 3. Try the core rule (room availability)

1. Log in as the demo customer, pick a room and book **Dec 20 → Dec 22**.
2. Booking the same room **Dec 21 → 23** returns `409` (overlap).
3. **Dec 22 → 24** and **Dec 18 → 20** are accepted (check-out day is free for the next guest).
Use future dates; past check-in dates are rejected with `400`.

How it works (`backend/app/services/booking_service.py`):
- Overlap query: `existing.check_in < new.check_out` and `existing.check_out > new.check_in`, only for Pending / Confirmed / Completed bookings.
- Night-lock collection `room_nights` with a unique index on `(room_id, date)` stops two simultaneous requests from taking the same night. Locks are deleted on cancellation.
- Price (`nights × price_per_night`) is always calculated on the server.

## 4. Admin & optional features

### Customer booking history (admin)
- `GET /api/admin/customers/<id>/bookings` — returns all bookings for a customer enriched with hotel and room details.
- On `/admin/customers`, click **View bookings** on any customer row to open a modal listing their bookings.

### a) Reviews
- `POST /api/hotels/<id>/reviews` — customer with a **Completed** booking at that hotel only; one review per customer per hotel; rating 1–5, comment ≥ 10 chars.
- `GET /api/hotels/<id>/reviews` — public; returns reviews with customer name.
- Average rating and review count shown on hotel cards (search page) and hotel detail page.
- Review form shown on hotel detail page when logged in as a customer.

### b) Price and category filters (search)
`GET /api/hotels/search` now accepts:
- `category` — one of Budget / Standard / Premium / Luxury
- `min_price` — minimum room price per night
- `max_price` — maximum room price per night

The search page exposes these as a secondary filter row below the main search bar.

### c) Taxes (12% GST)
Booking creation now returns three extra fields (server-calculated):
- `total_amount` — nights × price (used for revenue reporting)
- `tax_amount` — 12% of total_amount
- `grand_total` — total_amount + tax_amount

Both the **Book** confirmation page and **Booking details** page show the tax breakdown.

### d) Image file upload (admin)
- `POST /api/admin/hotels/<id>/images` — multipart/form-data, field `image`, png/jpg/jpeg/webp, max 2 MB.
- Files saved to `backend/uploads/` and served at `http://localhost:5000/uploads/<filename>`.
- The hotel edit modal shows a file picker alongside the existing URL input.
- URL adding still works unchanged.

## 5. Postman

Import `postman/TravelStay.postman_collection.json`. Run **Auth → Admin login** or **Customer login** first; it saves the token for the other requests.

## 6. Project structure

```
backend/app   __init__.py (factory, CORS, JWT, /uploads static)
              config.py · db.py (Atlas + indexes incl. reviews)
              routes/ (auth, hotels [+reviews], admin_hotels [+upload], bookings, admin, dashboard)
              services/booking_service.py (tax fields) · utils/
              uploads/  ← created automatically, gitignored
frontend/src  pages/ (public [Search+filters, HotelDetails+reviews],
                       customer/ [Book+tax, BookingDetails+tax],
                       admin/ [Hotels+upload, Customers+bookings modal])
              components/ · context/AuthContext.jsx · services/api.js
```

## 7. Security notes

- Passwords hashed with `werkzeug.security`; JWT with an expiry (`JWT_EXPIRY_HOURS`).
- `role_required` guards every protected API and re-checks that the account is still active. React route guards are only for navigation.
- CORS allows only `FRONTEND_ORIGIN`. Never commit `.env`; never put secrets in `VITE_` variables.
- Payments are `cash_at_hotel` or `mock_online` only; no card or bank details are collected.
- Uploaded files are validated by extension and size (2 MB max); filenames are UUID-based to prevent path traversal.

## 8. Business rules covered

Hotel delete = deactivate (409 if upcoming bookings) · room categories fixed to Standard/Deluxe/Suite/Family · price > 0 · status flow Pending → Confirmed → Completed, Pending/Confirmed → Cancelled · customers cannot cancel on/after check-in (409) · another customer's booking returns 403 · guests above capacity return 400 · reviews only after Completed stay, one per customer per hotel.
