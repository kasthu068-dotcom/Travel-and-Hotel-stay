import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { canCancel, fmtDate, money } from "../../utils/format";
import { Alert, ConfirmModal, Loader, StatusBadge } from "../../components/ui";

export default function BookingDetails() {
  const { id } = useParams();
  const loc = useLocation();
  const toast = useToast();
  const { data: b, loading, error, reload } = useFetch(() => http.get(`/bookings/${id}`), [id]);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    setBusy(true);
    try {
      await http.patch(`/bookings/${id}/cancel`);
      setMsg({ type: "success", text: "Booking cancelled. The room is free for other guests again." });
      toast?.success("Booking cancelled.");
      setConfirmOpen(false);
      reload();
    } catch (e) {
      setMsg({ type: "error", text: errMsg(e) });
      toast?.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loader />;
  if (error) return <><Alert>{error}</Alert><Link to="/bookings">Back to my bookings</Link></>;

  const hasTax = b.tax_amount != null;

  return (
    <>
      <Link to="/bookings" className="small">← My bookings</Link>
      {loc.state?.created && !msg.text && <div style={{ marginTop: ".8rem" }}><Alert type="success">Booking created. Keep your reference handy: {b.reference}.</Alert></div>}
      <div style={{ marginTop: ".8rem" }}><Alert type={msg.type || "info"}>{msg.text}</Alert></div>
      <div className="page-head"><div><h1>Booking {b.reference}</h1><StatusBadge status={b.status} /></div>
        {canCancel(b) && <button className="btn btn-danger" disabled={busy} onClick={() => setConfirmOpen(true)}>{busy ? "Cancelling…" : "Cancel booking"}</button>}</div>
      <div className="card">
        <dl className="details">
          <dt>Hotel</dt><dd>{b.hotel_name}, {b.hotel_city}</dd>
          <dt>Room</dt><dd>{b.room_type} · Room {b.room_number}</dd>
          <dt>Check-in</dt><dd>{fmtDate(b.check_in)}</dd>
          <dt>Check-out</dt><dd>{fmtDate(b.check_out)}</dd>
          <dt>Nights</dt><dd>{b.nights}</dd>
          <dt>Guests</dt><dd>{b.guests}</dd>
          <dt>Price per night</dt><dd>{money(b.price_per_night)}</dd>
          <dt>Subtotal</dt><dd>{money(b.total_amount)}</dd>
          {hasTax && <><dt>GST (12%)</dt><dd>{money(b.tax_amount)}</dd></>}
          <dt>Payment</dt><dd>{b.payment_method === "cash_at_hotel" ? "Pay at hotel" : "Mock online"} ({b.payment_status})</dd>
        </dl>
        {hasTax && (
          <div className="total-line"><span>Grand total</span><span>{money(b.grand_total)}</span></div>
        )}
        {!canCancel(b) && ["Pending", "Confirmed"].includes(b.status) && <p className="muted small" style={{ marginTop: "1rem" }}>Cancellation closes on the check-in date.</p>}
      </div>
      <ConfirmModal
        open={confirmOpen}
        title="Cancel booking"
        message={`Cancel reservation ${b.reference}? This cannot be undone.`}
        confirmLabel="Yes, cancel booking"
        busy={busy}
        onConfirm={cancel}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
