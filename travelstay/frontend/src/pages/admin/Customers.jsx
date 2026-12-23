import { useState } from "react";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { fmtDate, money } from "../../utils/format";
import { useToast } from "../../context/ToastContext";
import { Alert, ConfirmModal, Empty, Loader, Modal, Pagination, StatusBadge } from "../../components/ui";

function CustomerBookingsModal({ customer, onClose }) {
  const { data, loading, error } = useFetch(() => http.get(`/admin/customers/${customer._id}/bookings`), [customer._id]);
  return (
    <Modal title={`Bookings — ${customer.name}`} onClose={onClose}>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {data?.length === 0 && <Empty title="No bookings">This customer has not made any bookings yet.</Empty>}
      {data?.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Reference</th><th>Hotel</th><th>Dates</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {data.map((b) => (
                <tr key={b._id}>
                  <td className="nowrap">{b.reference}</td>
                  <td>{b.hotel_name}<div className="muted small">{b.room_type} {b.room_number}</div></td>
                  <td className="nowrap">{fmtDate(b.check_in)} to {fmtDate(b.check_out)}<div className="muted small">{b.nights} night{b.nights > 1 ? "s" : ""}</div></td>
                  <td>{money(b.total_amount)}</td>
                  <td><StatusBadge status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

export default function AdminCustomers() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [busyId, setBusyId] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deactTarget, setDeactTarget] = useState(null);
  const { data, loading, error, reload } = useFetch(() => http.get("/admin/customers", applied ? { q: applied } : {}), [applied]);

  const performToggle = async (u, next) => {
    setBusyId(u._id);
    try {
      await http.patch(`/admin/customers/${u._id}`, { is_active: next });
      const t = `${u.name} ${next ? "activated" : "deactivated"}.`;
      setMsg({ type: "success", text: t });
      toast?.success(t);
      setDeactTarget(null);
      reload();
    } catch (e) { setMsg({ type: "error", text: errMsg(e) }); toast?.error(errMsg(e)); }
    finally { setBusyId(null); }
  };

  const toggle = (u) => {
    const next = u.is_active === false;
    if (!next) setDeactTarget(u);
    else performToggle(u, true);
  };

  const PAGE_SIZE = 10;
  const rows = data || [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <div className="page-head"><div><h1>Customers</h1><p className="muted">View registered customers and deactivate accounts.</p></div></div>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(q.trim()); }}>
        <div className="field"><label htmlFor="cq">Name or email</label><input id="cq" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button type="submit" className="btn">Search</button>
        {applied && <button type="button" className="btn btn-ghost" onClick={() => { setQ(""); setApplied(""); setPage(1); }}>Clear</button>}
      </form>
      <Alert type={msg.type || "info"}>{msg.text}</Alert>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && rows.length === 0 && <Empty title="No customers found">Customers appear here after they register.</Empty>}
      {!loading && !error && slice.length > 0 && (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Bookings</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {slice.map((u) => (
                <tr key={u._id}>
                  <td><b>{u.name}</b></td><td>{u.email}</td><td>{u.phone}</td>
                  <td>{fmtDate(u.created_at?.slice(0, 10))}</td><td>{u.booking_count}</td>
                  <td><StatusBadge status={u.is_active === false ? "Inactive" : "Active"} /></td>
                  <td className="nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setViewing(u)}>View bookings</button>{" "}
                    <button className={`btn btn-sm ${u.is_active === false ? "btn-ok" : "btn-danger"}`} disabled={busyId === u._id} onClick={() => toggle(u)}>
                      {u.is_active === false ? "Activate" : "Deactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <Pagination page={safePage} pages={pages} total={rows.length} onPage={setPage} />
        </>
      )}
      {viewing && <CustomerBookingsModal customer={viewing} onClose={() => setViewing(null)} />}
      <ConfirmModal
        open={!!deactTarget}
        title="Deactivate customer"
        message={deactTarget ? `Deactivate ${deactTarget.name}? They will not be able to log in.` : ""}
        confirmLabel="Deactivate"
        busy={Boolean(deactTarget && busyId === deactTarget._id)}
        onConfirm={() => performToggle(deactTarget, false)}
        onCancel={() => setDeactTarget(null)}
      />
    </>
  );
}
