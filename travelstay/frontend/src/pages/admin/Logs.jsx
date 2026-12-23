import { useState } from "react";
import { http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { fmtDate } from "../../utils/format";
import { Alert, Empty, Loader, Pagination } from "../../components/ui";

export default function AdminLogs() {
  const [flt, setFlt] = useState({ q: "", role: "" });
  const [applied, setApplied] = useState({ q: "", role: "", page: 1 });
  const params = Object.fromEntries(Object.entries({ ...applied, limit: 15 }).filter(([, v]) => v !== ""));
  const { data, loading, error } = useFetch(() => http.get("/admin/logs", params), [JSON.stringify(applied)]);

  return (
    <>
      <div className="page-head">
        <div><h1>Audit & activity logs</h1><p className="muted">Track logins, bookings, edits, and administrative changes.</p></div>
      </div>

      <form className="filters" onSubmit={(e) => { e.preventDefault(); setApplied({ ...flt, q: flt.q.trim(), page: 1 }); }}>
        <div className="field"><label htmlFor="lq">Search</label><input id="lq" placeholder="Action, user or details" value={flt.q} onChange={(e) => setFlt((p) => ({ ...p, q: e.target.value }))} /></div>
        <div className="field"><label htmlFor="lr">Role</label>
          <select id="lr" value={flt.role} onChange={(e) => setFlt((p) => ({ ...p, role: e.target.value }))}>
            <option value="">All roles</option><option value="customer">Customer</option><option value="admin">Admin</option>
          </select></div>
        <button type="submit" className="btn">Filter</button>
        <button type="button" className="btn btn-ghost" onClick={() => { setFlt({ q: "", role: "" }); setApplied({ q: "", role: "", page: 1 }); }}>Clear</button>
      </form>

      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && data?.items?.length === 0 && <Empty title="No audit logs found">Activity will appear here as users interact with the system.</Empty>}
      {!loading && !error && data?.items?.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>User</th><th>Role</th><th>Action</th><th>Details</th><th>IP</th><th>Date</th></tr></thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a._id}>
                    <td><b>{a.user_name || "—"}</b><div className="muted small">{a.user_email}</div></td>
                    <td><span className="badge badge-info">{a.role || "system"}</span></td>
                    <td className="nowrap"><code>{a.action}</code></td>
                    <td className="small">{a.details || "—"}</td>
                    <td className="small muted">{a.ip || "—"}</td>
                    <td className="nowrap small">{fmtDate(a.created_at?.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(p) => setApplied((prev) => ({ ...prev, page: p }))} />
        </>
      )}
    </>
  );
}
