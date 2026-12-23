import { useState } from "react";
import { errMsg, fieldErrors, http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { fmtDate, money } from "../../utils/format";
import { Alert, Avatar, ConfirmModal, Empty, Loader, Modal, Pagination, PasswordInput, StatCard, StatusBadge } from "../../components/ui";

const BLANK = { name: "", email: "", phone: "", password: "", role: "customer", city: "", is_active: true, email_verified: false };

function UserFormModal({ initial, onSaved, onClose }) {
  const toast = useToast();
  const [f, setF] = useState(initial ? { ...initial, password: "" } : BLANK);
  const [err, setErr] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setErrors({});
    setBusy(true);
    try {
      const payload = {
        name: f.name.trim(),
        email: f.email.trim(),
        phone: f.phone.trim(),
        role: f.role,
        city: f.city || "",
        is_active: !!f.is_active,
        email_verified: !!f.email_verified,
      };
      if (!initial || f.password) payload.password = f.password;
      if (initial) await http.put(`/admin/users/${initial._id}`, payload);
      else await http.post("/admin/users", payload);
      toast?.success(initial ? "User updated." : "User created.");
      onSaved();
    } catch (ex) {
      setErr(errMsg(ex));
      setErrors(fieldErrors(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={initial ? `Edit user — ${initial.name}` : "Add new user"} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert>{err}</Alert>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="un">Full name</label>
            <input id="un" required value={f.name} onChange={set("name")} />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </div>
          <div className="field">
            <label htmlFor="ue">Email</label>
            <input id="ue" type="email" required value={f.email} onChange={set("email")} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>
          <div className="field">
            <label htmlFor="up">Phone</label>
            <input id="up" required value={f.phone} onChange={set("phone")} />
            {errors.phone && <span className="field-error">{errors.phone}</span>}
          </div>
          <div className="field">
            <label htmlFor="ur">Role</label>
            <select id="ur" value={f.role} onChange={set("role")}>
              <option value="customer">Customer</option>
              <option value="admin">Admin</option>
            </select>
            {errors.role && <span className="field-error">{errors.role}</span>}
          </div>
          <div className="field">
            <label htmlFor="uc">City</label>
            <input id="uc" value={f.city || ""} onChange={set("city")} />
          </div>
          <div className="field">
            <label htmlFor="upw">{initial ? "New password (optional)" : "Password"}</label>
            <PasswordInput id="upw" required={!initial} value={f.password} onChange={set("password")} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>
          <div className="field">
            <label className="row"><input type="checkbox" style={{ width: "auto" }} checked={f.is_active !== false} onChange={(e) => setF((p) => ({ ...p, is_active: e.target.checked }))} /> Active account</label>
          </div>
          <div className="field">
            <label className="row"><input type="checkbox" style={{ width: "auto" }} checked={!!f.email_verified} onChange={(e) => setF((p) => ({ ...p, email_verified: e.target.checked }))} /> Email verified</label>
          </div>
        </div>
        <div className="row">
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save user"}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function UserViewModal({ userId, onClose }) {
  const { data, loading, error } = useFetch(() => http.get(`/admin/users/${userId}`), [userId]);
  return (
    <Modal title="User details" onClose={onClose}>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {data && (
        <>
          <div className="row" style={{ marginBottom: "1rem" }}>
            <Avatar user={data.user} size="lg" />
            <div>
              <h3 style={{ margin: 0 }}>{data.user.name}</h3>
              <div className="muted small">{data.user.email} · {data.user.phone}</div>
              <div className="row" style={{ marginTop: ".35rem" }}>
                <span className="badge badge-info">{data.user.role}</span>
                <StatusBadge status={data.user.is_active === false ? "Inactive" : "Active"} />
                <StatusBadge status={data.user.email_verified ? "Verified" : "Pending"} />
              </div>
            </div>
          </div>
          <h3>Bookings ({data.bookings.length})</h3>
          {data.bookings.length === 0 ? <p className="muted small">No bookings.</p> : (
            <div className="table-wrap" style={{ marginBottom: "1rem", boxShadow: "none" }}>
              <table>
                <thead><tr><th>Ref</th><th>Hotel</th><th>Dates</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {data.bookings.map((b) => (
                    <tr key={b._id}>
                      <td className="nowrap">{b.reference}</td>
                      <td>{b.hotel_name}</td>
                      <td className="nowrap small">{fmtDate(b.check_in)}</td>
                      <td>{money(b.total_amount)}</td>
                      <td><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Recent activity ({data.activities.length})</h3>
          {data.activities.length === 0 ? <p className="muted small">No recorded activity.</p> : (
            <div className="table-wrap" style={{ boxShadow: "none" }}>
              <table>
                <thead><tr><th>Action</th><th>Details</th><th>Date</th></tr></thead>
                <tbody>
                  {data.activities.map((a) => (
                    <tr key={a._id}>
                      <td><span className="badge badge-info">{a.action}</span></td>
                      <td className="small">{a.details}</td>
                      <td className="small nowrap">{fmtDate(a.created_at?.slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export default function AdminUsers() {
  const toast = useToast();
  const [flt, setFlt] = useState({ q: "", role: "", status: "" });
  const [applied, setApplied] = useState({ q: "", role: "", status: "", page: 1 });
  const [editing, setEditing] = useState(null);
  const [viewingId, setViewingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const params = Object.fromEntries(Object.entries({ ...applied, limit: 10 }).filter(([, v]) => v !== ""));
  const { data, loading, error, reload } = useFetch(() => http.get("/admin/users", params), [JSON.stringify(applied)]);

  const toggleActive = async (u) => {
    const next = u.is_active === false;
    try {
      await http.put(`/admin/users/${u._id}`, { is_active: next });
      toast?.success(`${u.name} ${next ? "activated" : "deactivated"}.`);
      reload();
    } catch (e) {
      toast?.error(errMsg(e));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await http.del(`/admin/users/${deleteTarget._id}`);
      toast?.success(`${deleteTarget.name} deleted.`);
      setDeleteTarget(null);
      reload();
    } catch (e) {
      toast?.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>User management</h1><p className="muted">Create, view, edit, activate/deactivate, or delete user accounts.</p></div>
        <button className="btn" onClick={() => setEditing("new")}>Add user</button>
      </div>

      {data?.summary && (
        <div className="grid grid-4" style={{ marginBottom: "1.1rem" }}>
          <StatCard label="Total users" value={data.summary.total} />
          <StatCard label="Active users" value={data.summary.active} />
          <StatCard label="Inactive users" value={data.summary.inactive} />
          <StatCard label="Admins / Customers" value={`${data.summary.admins} / ${data.summary.customers}`} />
        </div>
      )}

      <form className="filters" onSubmit={(e) => { e.preventDefault(); setApplied({ ...flt, q: flt.q.trim(), page: 1 }); }}>
        <div className="field"><label htmlFor="uq">Search</label><input id="uq" placeholder="Name, email or phone" value={flt.q} onChange={(e) => setFlt((p) => ({ ...p, q: e.target.value }))} /></div>
        <div className="field"><label htmlFor="urole">Role</label>
          <select id="urole" value={flt.role} onChange={(e) => setFlt((p) => ({ ...p, role: e.target.value }))}>
            <option value="">All roles</option><option value="customer">Customer</option><option value="admin">Admin</option>
          </select></div>
        <div className="field"><label htmlFor="ustatus">Status</label>
          <select id="ustatus" value={flt.status} onChange={(e) => setFlt((p) => ({ ...p, status: e.target.value }))}>
            <option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select></div>
        <button type="submit" className="btn">Filter</button>
        <button type="button" className="btn btn-ghost" onClick={() => {
          const e = { q: "", role: "", status: "" };
          setFlt(e);
          setApplied({ ...e, page: 1 });
        }}>Clear</button>
      </form>

      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && data?.items?.length === 0 && <Empty title="No users found">Try different filters or add a new user.</Empty>}
      {!loading && !error && data?.items?.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>User</th><th>Role</th><th>Phone</th><th>Bookings</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div className="row" style={{ gap: ".55rem" }}>
                        <Avatar user={u} />
                        <div><b>{u.name}</b><div className="muted small">{u.email}</div></div>
                      </div>
                    </td>
                    <td><span className="badge badge-info">{u.role}</span></td>
                    <td>{u.phone}</td>
                    <td>{u.booking_count}</td>
                    <td><StatusBadge status={u.is_active === false ? "Inactive" : "Active"} /></td>
                    <td className="nowrap">
                      <button className="btn btn-ghost btn-sm" onClick={() => setViewingId(u._id)}>View</button>{" "}
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(u)}>Edit</button>{" "}
                      <button className={`btn btn-sm ${u.is_active === false ? "btn-ok" : "btn-ghost"}`} onClick={() => toggleActive(u)}>
                        {u.is_active === false ? "Activate" : "Deactivate"}
                      </button>{" "}
                      <button className="btn btn-danger btn-sm" onClick={() => setDeleteTarget(u)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(p) => setApplied((prev) => ({ ...prev, page: p }))} />
        </>
      )}

      {editing && <UserFormModal initial={editing === "new" ? null : editing} onSaved={() => { setEditing(null); reload(); }} onClose={() => setEditing(null)} />}
      {viewingId && <UserViewModal userId={viewingId} onClose={() => setViewingId(null)} />}
      <ConfirmModal
        open={!!deleteTarget}
        title="Delete user"
        message={deleteTarget ? `Permanently delete ${deleteTarget.name} (${deleteTarget.email})? Users with upcoming bookings cannot be deleted.` : ""}
        confirmLabel="Delete user"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
