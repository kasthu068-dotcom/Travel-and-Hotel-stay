import { Link } from "react-router-dom";
import { http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { fmtDate, money } from "../../utils/format";
import { Alert, Loader, StatCard, StatusBadge } from "../../components/ui";
import { HorizontalBars, RevenueBarChart } from "../../components/Charts";

export default function AdminDashboard() {
  const { data: d, loading, error } = useFetch(() => http.get("/dashboard/admin"), []);
  if (loading) return <Loader />;
  if (error) return <Alert>{error}</Alert>;

  const statusItems = ["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => ({
    label: s,
    count: d.bookings_by_status[s] || 0,
  }));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Admin dashboard</h1>
          <p className="muted">Users, inventory, analytics, revenue, and live activity.</p>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/admin/users">Manage users</Link>
          <Link className="btn btn-sm" to="/admin/reports">Export reports</Link>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: "1rem" }}>
        <StatCard label="Total users" value={d.users_total ?? d.customers} hint={`${d.active_users ?? d.customers} active · ${d.inactive_users ?? 0} inactive`} />
        <StatCard label="Active hotels" value={d.hotels} hint={`${d.rooms} rooms total`} />
        <StatCard label="Total bookings" value={d.bookings_total} hint={`${d.bookings_by_status.Pending} pending`} />
        <StatCard label="Revenue (Confirmed + Completed)" value={money(d.revenue)} tone="accent" />
      </div>

      <div className="grid grid-4" style={{ marginBottom: "1.4rem" }}>
        {["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => (
          <StatCard key={s} label={s} value={d.bookings_by_status[s]} />
        ))}
      </div>

      <div className="grid grid-2" style={{ marginBottom: "1.4rem", alignItems: "start" }}>
        <div className="card">
          <h2>Monthly revenue (last 6 months)</h2>
          <RevenueBarChart data={d.monthly_revenue || []} />
        </div>
        <div className="card">
          <h2>Top hotels by bookings</h2>
          <HorizontalBars items={d.bookings_by_hotel || []} valueKey="bookings" labelKey="hotel" formatValue={(v) => `${v} stays`} />
          <h3 style={{ marginTop: "1rem" }}>Bookings by status</h3>
          <HorizontalBars items={statusItems} valueKey="count" labelKey="label" />
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div>
          <div className="row" style={{ marginBottom: ".5rem" }}>
            <h2 style={{ margin: 0 }}>Latest bookings</h2>
            <span className="spacer" />
            <Link to="/admin/bookings" className="small">All bookings</Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Reference</th><th>Customer</th><th>Hotel</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {d.recent_bookings.length === 0 && <tr><td colSpan="5" className="muted">No bookings yet.</td></tr>}
                {d.recent_bookings.map((b) => (
                  <tr key={b._id}>
                    <td className="nowrap">{b.reference}</td>
                    <td>{b.customer_name}</td>
                    <td>{b.hotel_name}</td>
                    <td>{money(b.total_amount)}</td>
                    <td><StatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="row" style={{ marginBottom: ".5rem" }}>
            <h2 style={{ margin: 0 }}>Recent activity</h2>
            <span className="spacer" />
            <Link to="/admin/logs" className="small">All audit logs</Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>User</th><th>Action</th><th>Date</th></tr></thead>
              <tbody>
                {(!d.recent_activities || d.recent_activities.length === 0) && <tr><td colSpan="3" className="muted">No activity logs yet.</td></tr>}
                {d.recent_activities?.map((a) => (
                  <tr key={a._id}>
                    <td><b>{a.user_name || "System"}</b><div className="muted small">{a.details}</div></td>
                    <td><span className="badge badge-info">{a.action}</span></td>
                    <td className="nowrap small muted">{fmtDate(a.created_at?.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
