import { useState } from "react";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { fmtDate, money } from "../../utils/format";
import { Alert, ConfirmModal, Empty, Loader, Pagination, StatusBadge } from "../../components/ui";

const PAGE_SIZE = 10;

export default function AdminBookings() {
  const toast = useToast();
  const [flt, setFlt] = useState({ q: "", status: "", hotel_id: "", from: "", to: "" });
  const [applied, setApplied] = useState(flt);
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [busyId, setBusyId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const hotels = useFetch(() => http.get("/admin/hotels"), []);
  const { data, loading, error, reload } = useFetch(() => http.get("/admin/bookings", Object.fromEntries(Object.entries(applied).filter(([, v]) => v))), [JSON.stringify(applied)]);
  const set = (k) => (e) => setFlt((p) => ({ ...p, [k]: e.target.value }));

  const act = async (b, status) => {
    setBusyId(b._id);
    try {
      await http.patch(`/admin/bookings/${b._id}/status`, { status });
      const t = `${b.reference} is now ${status.toLowerCase()}.`;
      setMsg({ type: "success", text: t });
      toast?.success(t);
      setCancelTarget(null);
      reload();
    } catch (e) {
      setMsg({ type: "error", text: errMsg(e) });
      toast?.error(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const rows = data || [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <div className="page-head"><div><h1>Bookings</h1><p className="muted">Confirm, complete or cancel reservations. Date filters use the check-in date.</p></div></div>
      <form className="filters" onSubmit={(e) => {
        e.preventDefault();
        setPage(1);
        const next = { ...flt, q: flt.q.trim() };
        setFlt(next);
        if (JSON.stringify(next) === JSON.stringify(applied)) reload();
        else setApplied(next);
      }}>
        <div className="field"><label htmlFor="fq">Reference or customer</label><input id="fq" placeholder="TS-2026… or name" value={flt.q} onChange={set("q")} /></div>
        <div className="field"><label htmlFor="fs">Status</label>
          <select id="fs" value={flt.status} onChange={set("status")}><option value="">All</option>{["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="field"><label htmlFor="fh">Hotel</label>
          <select id="fh" value={flt.hotel_id} onChange={set("hotel_id")}><option value="">All</option>{hotels.data?.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}</select></div>
        <div className="field"><label htmlFor="ff">From</label><input id="ff" type="date" value={flt.from} onChange={set("from")} /></div>
        <div className="field"><label htmlFor="ft">To</label><input id="ft" type="date" value={flt.to} onChange={set("to")} /></div>
        <button type="submit" className="btn">Apply filters</button>
        <button type="button" className="btn btn-ghost" onClick={() => {
          const empty = { q: "", status: "", hotel_id: "", from: "", to: "" };
          setFlt(empty);
          setPage(1);
          setMsg({ type: "", text: "" });
          if (JSON.stringify(empty) === JSON.stringify(applied)) reload();
          else setApplied(empty);
        }}>Clear</button>
      </form>
      <Alert type={msg.type || "info"}>{msg.text}</Alert>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && rows.length === 0 && <Empty title="No bookings found">Adjust the filters or wait for new reservations.</Empty>}
      {!loading && !error && slice.length > 0 && (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>Reference</th><th>Customer</th><th>Hotel / room</th><th>Dates</th><th>Amount</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {slice.map((b) => (
                <tr key={b._id}>
                  <td className="nowrap">{b.reference}</td>
                  <td>{b.customer_name}<div className="muted small">{b.customer_email}</div></td>
                  <td>{b.hotel_name}<div className="muted small">{b.room_type} {b.room_number} · {b.guests} guest{b.guests > 1 ? "s" : ""}</div></td>
                  <td className="nowrap">{fmtDate(b.check_in)} to {fmtDate(b.check_out)}<div className="muted small">{b.nights} nights</div></td>
                  <td>{money(b.total_amount)}</td>
                  <td className="small">{b.payment_method === "cash_at_hotel" ? "At hotel" : "Mock online"}<div className="muted">{b.payment_status}</div></td>
                  <td><StatusBadge status={b.status} /></td>
                  <td className="nowrap">
                    {b.status === "Pending" && <button className="btn btn-ok btn-sm" disabled={busyId === b._id} onClick={() => act(b, "Confirmed")}>Confirm</button>}{" "}
                    {b.status === "Confirmed" && <button className="btn btn-sm" disabled={busyId === b._id} onClick={() => act(b, "Completed")}>Mark completed</button>}{" "}
                    {["Pending", "Confirmed"].includes(b.status) && <button className="btn btn-danger btn-sm" disabled={busyId === b._id} onClick={() => setCancelTarget(b)}>Cancel</button>}
                  </td>
                </tr>
              ))}
            </tbody></table></div>
          <Pagination page={safePage} pages={pages} total={rows.length} onPage={setPage} />
        </>
      )}
      <ConfirmModal
        open={!!cancelTarget}
        title="Cancel booking"
        message={cancelTarget ? `Cancel booking ${cancelTarget.reference} for ${cancelTarget.customer_name}?` : ""}
        confirmLabel="Cancel booking"
        busy={Boolean(cancelTarget && busyId === cancelTarget._id)}
        onConfirm={() => act(cancelTarget, "Cancelled")}
        onCancel={() => setCancelTarget(null)}
      />
    </>
  );
}
