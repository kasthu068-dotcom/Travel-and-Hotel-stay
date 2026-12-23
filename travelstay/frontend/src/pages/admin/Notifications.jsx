import { useState } from "react";
import { errMsg, http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { fmtDate } from "../../utils/format";
import { Alert, Empty, Loader, StatusBadge } from "../../components/ui";

export default function AdminNotifications() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => http.get("/admin/notifications"), []);
  const customers = useFetch(() => http.get("/admin/customers"), []);
  const [f, setF] = useState({ target: "customers", kind: "info", title: "", message: "", link: "" });
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await http.post("/admin/notifications/broadcast", f);
      toast?.success(`Notification sent to ${res.sent_count} user(s).`);
      setF((p) => ({ ...p, title: "", message: "", link: "" }));
      reload();
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Notification management</h1><p className="muted">Send real-time announcements to customers or individual users.</p></div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <form className="card" onSubmit={send}>
          <h2>Send notification</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="nt">Recipients</label>
              <select id="nt" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}>
                <option value="customers">All customers</option>
                <option value="all">All active users</option>
                {customers.data?.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.email})</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="nk">Type</label>
              <select id="nk" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                <option value="info">Info</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
              </select>
            </div>
            <div className="field full">
              <label htmlFor="ntitle">Title</label>
              <input id="ntitle" required placeholder="e.g. Holiday season offer" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </div>
            <div className="field full">
              <label htmlFor="nmsg">Message</label>
              <textarea id="nmsg" rows="3" required value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
            </div>
            <div className="field full">
              <label htmlFor="nlink">Link path (optional)</label>
              <input id="nlink" placeholder="/search or /bookings" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
            </div>
          </div>
          <button className="btn" disabled={busy}>{busy ? "Sending…" : "Send notification"}</button>
        </form>

        <div>
          <h2>Recent notifications</h2>
          {loading && <Loader />}
          <Alert>{error}</Alert>
          {!loading && !error && data?.length === 0 && <Empty title="No notifications yet">Sent notifications will appear here.</Empty>}
          {!loading && !error && data?.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Recipient</th><th>Title</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {data.map((n) => (
                    <tr key={n._id}>
                      <td><b>{n.user_name}</b><div className="muted small">{n.user_email}</div></td>
                      <td><b>{n.title}</b><div className="muted small">{n.message}</div></td>
                      <td><StatusBadge status={n.is_read ? "Completed" : "Pending"} /></td>
                      <td className="nowrap small">{fmtDate(n.created_at?.slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
