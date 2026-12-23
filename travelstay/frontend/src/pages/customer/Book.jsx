import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { addDays, money, nightsBetween, today } from "../../utils/format";
import { Alert, Loader } from "../../components/ui";

const TAX_RATE = 0.12;

export default function Book() {
  const { roomId } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { data: room, loading, error } = useFetch(() => http.get(`/rooms/${roomId}`), [roomId]);
  const [f, setF] = useState({
    check_in: sp.get("check_in") || "", check_out: sp.get("check_out") || "",
    guests: sp.get("guests") || "1", payment_method: "cash_at_hotel",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading) return <Loader />;
  if (error) return <Alert>{error}</Alert>;

  const nights = nightsBetween(f.check_in, f.check_out);
  const subtotal = nights > 0 ? Math.round(nights * room.price_per_night * 100) / 100 : 0;
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  const grandTotal = Math.round((subtotal + tax) * 100) / 100;
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (nights < 1) return setErr("Check-out must be after check-in.");
    if (Number(f.guests) > room.max_guests) return setErr(`This room sleeps at most ${room.max_guests} guests.`);
    setBusy(true);
    try {
      const booking = await http.post("/bookings", { room_id: roomId, ...f, guests: Number(f.guests) });
      nav(`/bookings/${booking._id}`, { state: { created: true } });
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head"><div><h1>Confirm your booking</h1><p className="muted">Review the details. The final price is calculated by our server.</p></div></div>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <form className="card" onSubmit={submit}>
          <Alert>{err}</Alert>
          <div className="form-grid">
            <div className="field"><label htmlFor="ci">Check-in</label>
              <input id="ci" type="date" required min={today()} value={f.check_in} onChange={set("check_in")} /></div>
            <div className="field"><label htmlFor="co">Check-out</label>
              <input id="co" type="date" required min={f.check_in ? addDays(f.check_in, 1) : today()} value={f.check_out} onChange={set("check_out")} /></div>
            <div className="field"><label htmlFor="g">Guests (max {room.max_guests})</label>
              <input id="g" type="number" required min="1" max={room.max_guests} value={f.guests} onChange={set("guests")} /></div>
          </div>
          <h3>Payment</h3>
          <label className="pay-option">
            <input type="radio" name="pay" checked={f.payment_method === "cash_at_hotel"} onChange={() => setF({ ...f, payment_method: "cash_at_hotel" })} />
            <span><b>Pay at the hotel</b><br /><span className="muted small">Settle the bill when you arrive.</span></span>
          </label>
          <label className="pay-option">
            <input type="radio" name="pay" checked={f.payment_method === "mock_online"} onChange={() => setF({ ...f, payment_method: "mock_online" })} />
            <span><b>Mock online payment</b><br /><span className="muted small">Marks the booking as paid for this demo. No card or bank details are collected.</span></span>
          </label>
          <button className="btn btn-block" disabled={busy || nights < 1}>{busy ? "Booking…" : "Confirm booking"}</button>
        </form>

        <div className="card">
          <h3>{room.hotel?.name}</h3>
          <p className="muted">{room.hotel?.city} · {room.room_type} room {room.room_number}</p>
          <dl className="details">
            <dt>Price per night</dt><dd>{money(room.price_per_night)}</dd>
            <dt>Nights</dt><dd>{nights > 0 ? nights : "—"}</dd>
            <dt>Guests</dt><dd>{f.guests}</dd>
            <dt>Subtotal</dt><dd>{money(subtotal)}</dd>
            <dt>GST (12%)</dt><dd>{money(tax)}</dd>
          </dl>
          <div className="total-line"><span>Grand total</span><span>{money(grandTotal)}</span></div>
          <p className="muted small" style={{ marginTop: ".6rem" }}>Taxes are included in the grand total.</p>
          <Link to={`/hotels/${room.hotel_id}?check_in=${f.check_in}&check_out=${f.check_out}&guests=${f.guests}`} className="small">← Choose a different room</Link>
        </div>
      </div>
    </>
  );
}
