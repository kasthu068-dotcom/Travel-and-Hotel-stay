import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { http, errMsg } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useFetch } from "../utils/hooks";
import { addDays, fmtDate, imgUrl, money, nightsBetween, today } from "../utils/format";
import { Alert, Empty, HotelImage, Loader, StatusBadge } from "../components/ui";
import { IconHeart } from "../components/Icons";

function Stars({ avg, count }) {
  if (!avg) return <span className="muted small">No reviews yet</span>;
  return (
    <span className="small" title={`${avg} / 5`}>
      {"★".repeat(Math.round(avg))}{"☆".repeat(5 - Math.round(avg))}{" "}
      <b>{avg}</b> <span className="muted">({count} review{count !== 1 ? "s" : ""})</span>
    </span>
  );
}

function ReviewForm({ hotelId, onSubmitted }) {
  const [f, setF] = useState({ rating: "5", comment: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setOk(""); setBusy(true);
    try {
      await http.post(`/hotels/${hotelId}/reviews`, { rating: Number(f.rating), comment: f.comment });
      setF({ rating: "5", comment: "" });
      setOk("Review submitted. Thank you for your feedback!");
      onSubmitted();
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit} style={{ marginBottom: "1rem" }}>
      <h3>Write a review</h3>
      <Alert>{err}</Alert>
      <Alert type="success">{ok}</Alert>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rv-rating">Rating</label>
          <select id="rv-rating" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} {n} / 5</option>)}
          </select>
        </div>
        <div className="field full">
          <label htmlFor="rv-comment">Comment (min 10 characters)</label>
          <textarea id="rv-comment" rows="3" required minLength={10} value={f.comment}
            onChange={(e) => setF({ ...f, comment: e.target.value })} />
        </div>
      </div>
      <button className="btn" disabled={busy}>{busy ? "Submitting…" : "Submit review"}</button>
    </form>
  );
}

export default function HotelDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const ci = sp.get("check_in") || "", co = sp.get("check_out") || "", guests = sp.get("guests") || "1";
  const hasDates = ci && co;
  const [dates, setDates] = useState({ check_in: ci, check_out: co, guests });
  const [dateErr, setDateErr] = useState("");
  const [pic, setPic] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user?.role === "customer") {
      http.get("/wishlist").then((list) => setSaved(list.some((x) => x._id === id))).catch(() => {});
    } else {
      setSaved(false);
    }
  }, [user, id]);

  const toggleFav = async () => {
    if (!user) {
      toast?.info("Please log in as a customer to save hotels.");
      return nav("/login");
    }
    if (user.role !== "customer") return toast?.info("Only customer accounts can save favourites.");
    try {
      const r = await http.post(`/wishlist/${id}`, {});
      setSaved(r.saved);
      toast?.success(r.saved ? "Saved to wishlist." : "Removed from wishlist.");
    } catch (e) {
      toast?.error(errMsg(e));
    }
  };

  const hotel = useFetch(() => http.get(`/hotels/${id}`), [id]);
  const free = useFetch(
    () => (hasDates ? http.get(`/hotels/${id}/rooms/available`, { check_in: ci, check_out: co, guests }) : Promise.resolve(null)),
    [id, ci, co, guests]
  );
  const reviews = useFetch(() => http.get(`/hotels/${id}/reviews`), [id]);

  const apply = (e) => {
    e.preventDefault();
    setDateErr("");
    if (!dates.check_in || !dates.check_out) return setDateErr("Choose both check-in and check-out dates.");
    if (dates.check_out <= dates.check_in) return setDateErr("Check-out must be after check-in.");
    setSp({ check_in: dates.check_in, check_out: dates.check_out, guests: dates.guests });
  };

  if (hotel.loading) return <Loader />;
  if (hotel.error) return <div className="container section"><Alert>{hotel.error}</Alert><Link to="/search">Back to search</Link></div>;
  const h = hotel.data;
  const rooms = hasDates ? free.data : h.rooms.filter((r) => r.status === "Available");
  const qs = new URLSearchParams({ check_in: ci, check_out: co, guests }).toString();

  return (
    <div className="container section">
      <Link to="/search" className="small">← All hotels</Link>
      <div className="grid grid-2" style={{ marginTop: ".8rem", alignItems: "start" }}>
        <div>
          <HotelImage className="gallery-main" src={h.images?.[pic]} alt={h.name} />
          {h.images?.length > 1 && (
            <div className="gallery-thumbs">
              {h.images.map((src, i) => <img key={src + i} src={imgUrl(src)} alt="" className={i === pic ? "on" : ""} onClick={() => setPic(i)} />)}
            </div>
          )}
        </div>
        <div>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <h1 style={{ fontSize: "2.1rem", margin: 0 }}>{h.name}</h1>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleFav}
              style={saved ? { color: "var(--danger)", borderColor: "var(--danger)" } : undefined}
            >
              <IconHeart size={16} filled={saved} /> {saved ? "Saved" : "Save"}
            </button>
          </div>
          <p className="muted" style={{ marginTop: ".35rem" }}>{h.address}, {h.city} · {h.category}</p>
          <div style={{ marginBottom: ".5rem" }}><Stars avg={h.avg_rating} count={h.review_count} /></div>
          <p>{h.description}</p>
          <div className="chips" style={{ marginBottom: "1rem" }}>{h.facilities?.map((f) => <span className="chip" key={f}>{f}</span>)}</div>
          {h.contact_number && <p className="small muted">Contact: {h.contact_number}</p>}
        </div>
      </div>

      <section className="section">
        <h2>Rooms and prices</h2>
        <form className="filters" onSubmit={apply}>
          <div className="field"><label htmlFor="d1">Check-in</label>
            <input id="d1" type="date" required min={today()} value={dates.check_in} onChange={(e) => setDates({ ...dates, check_in: e.target.value })} /></div>
          <div className="field"><label htmlFor="d2">Check-out</label>
            <input id="d2" type="date" required min={dates.check_in ? addDays(dates.check_in, 1) : today()} value={dates.check_out} onChange={(e) => setDates({ ...dates, check_out: e.target.value })} /></div>
          <div className="field"><label htmlFor="d3">Guests</label>
            <input id="d3" type="number" min="1" value={dates.guests} onChange={(e) => setDates({ ...dates, guests: e.target.value })} /></div>
          <button className="btn" type="submit">Check availability</button>
        </form>
        <Alert>{dateErr}</Alert>
        {hasDates && <p className="muted">Showing rooms free for {fmtDate(ci)} to {fmtDate(co)} ({nightsBetween(ci, co)} night{nightsBetween(ci, co) > 1 ? "s" : ""}) for {guests} guest{Number(guests) > 1 ? "s" : ""}.</p>}
        {!hasDates && <Alert type="info">Pick your dates to see which rooms are free.</Alert>}
        {free.loading && hasDates && <Loader />}
        <Alert>{free.error}</Alert>
        {!(hasDates && (free.loading || free.error)) && rooms && rooms.length === 0 && <Empty title="No rooms free">Try other dates or fewer guests.</Empty>}
        <div className="grid">
          {rooms?.map((r) => (
            <div className="card room-card" key={r._id}>
              <div>
                <h3>{r.room_type} · Room {r.room_number}</h3>
                <div className="muted small">Sleeps {r.max_guests} <StatusBadge status={r.status} /></div>
                <div className="chips" style={{ marginTop: ".4rem" }}>{r.facilities?.map((f) => <span className="chip" key={f}>{f}</span>)}</div>
              </div>
              <div className="right">
                <div className="price"><b>{money(r.price_per_night)}</b> / night</div>
                {hasDates && <div className="muted small">{money(r.price_per_night * nightsBetween(ci, co))} for {nightsBetween(ci, co)} nights</div>}
                <Link className="btn btn-sm" style={{ marginTop: ".5rem" }} to={`/book/${r._id}?${qs}`}>Book this room</Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Reviews */}
      <section className="section">
        <h2>Guest reviews</h2>
        {user?.role === "customer" && (
          <ReviewForm hotelId={id} onSubmitted={() => { hotel.reload?.(); reviews.reload?.(); }} />
        )}
        {reviews.loading && <Loader />}
        <Alert>{reviews.error}</Alert>
        {!reviews.loading && reviews.data?.length === 0 && (
          <Empty title="No reviews yet">Be the first to review this hotel after your stay.</Empty>
        )}
        <div className="grid">
          {reviews.data?.map((r) => (
            <div className="card" key={r._id}>
              <div className="row">
                <b>{r.customer_name}</b>
                <span style={{ color: "#f0a202" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                <span className="muted small spacer" style={{ textAlign: "right" }}>{fmtDate(r.created_at?.slice(0, 10))}</span>
              </div>
              <p style={{ margin: ".4rem 0 0" }}>{r.comment}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
