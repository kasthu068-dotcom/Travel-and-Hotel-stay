import { useState } from "react";
import { Link } from "react-router-dom";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { canCancel, fmtDate, isUpcoming, money } from "../../utils/format";
import { Alert, ConfirmModal, Empty, Loader, Pagination, StatusBadge } from "../../components/ui";

const PAGE_SIZE = 8;

export default function Bookings() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => http.get("/bookings/mine"), []);
  const [tab, setTab] = useState("upcoming");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await http.patch(`/bookings/${cancelTarget._id}/cancel`);
      setMsg({ type: "success", text: `Booking ${cancelTarget.reference} cancelled.` });
      toast?.success(`Booking ${cancelTarget.reference} cancelled.`);
      setCancelTarget(null);
      reload();
    } catch (e) {
      setMsg({ type: "error", text: errMsg(e) });
      toast?.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const term = q.trim().toLowerCase();
  const filtered = (data || [])
    .filter((b) => (tab === "upcoming" ? isUpcoming(b) : !isUpcoming(b)))
    .filter((b) => !term || (b.reference || "").toLowerCase().includes(term) || (b.hotel_name || "").toLowerCase().includes(term) || (b.hotel_city || "").toLowerCase().includes(term));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <div className="page-head">
        <div><h1>My bookings</h1><p className="muted">Upcoming and past stays.</p></div>
        <Link className="btn" to="/search">New booking</Link>
      </div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <div className="tabs" style={{ margin: 0 }}>
          <button className={tab === "upcoming" ? "on" : ""} onClick={() => { setTab("upcoming"); setPage(1); }}>Upcoming</button>
          <button className={tab === "past" ? "on" : ""} onClick={() => { setTab("past"); setPage(1); }}>Past and cancelled</button>
        </div>
        <input
          style={{ width: 260 }}
          placeholder="Filter by reference, hotel or city…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
        />
      </div>
      <Alert type={msg.type || "info"}>{msg.text}</Alert>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && rows.length === 0 && (
        <Empty title={tab === "upcoming" ? "No upcoming bookings" : "Nothing here yet"}>
          {tab === "upcoming" ? "Search for a hotel to plan your next stay." : "Completed and cancelled bookings appear here."}
        </Empty>
      )}
      {rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Reference</th><th>Hotel</th><th>Dates</th><th>Amount</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b._id}>
                    <td className="nowrap">{b.reference}</td>
                    <td>{b.hotel_name}<div className="muted small">{b.hotel_city} · {b.room_type} {b.room_number}</div></td>
                    <td className="nowrap">{fmtDate(b.check_in)} to {fmtDate(b.check_out)}<div className="muted small">{b.nights} night{b.nights > 1 ? "s" : ""}</div></td>
                    <td>{money(b.grand_total ?? b.total_amount)}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td className="nowrap">
                      <Link className="btn btn-ghost btn-sm" to={`/bookings/${b._id}`}>Details</Link>{" "}
                      {canCancel(b) && <button className="btn btn-danger btn-sm" onClick={() => setCancelTarget(b)}>Cancel</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} pages={pages} total={filtered.length} onPage={setPage} />
        </>
      )}
      <ConfirmModal
        open={!!cancelTarget}
        title="Cancel booking"
        message={cancelTarget ? `Are you sure you want to cancel ${cancelTarget.reference} at ${cancelTarget.hotel_name}?` : ""}
        confirmLabel="Cancel booking"
        busy={busy}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </>
  );
}
