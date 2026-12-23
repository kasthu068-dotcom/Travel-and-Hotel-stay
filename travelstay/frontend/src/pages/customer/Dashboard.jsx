import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { fmtDate, money } from "../../utils/format";
import { Alert, Avatar, Loader, StatCard, StatusBadge } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

export default function CustomerDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, loading, error } = useFetch(() => http.get("/dashboard/customer"), []);
  const [city, setCity] = useState("");

  if (loading) return <Loader />;
  if (error) return <Alert>{error}</Alert>;
  const stay = data.upcoming_stay;

  const quickSearch = (e) => {
    e.preventDefault();
    const q = city.trim();
    nav(q ? `/search?city=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <>
      <div className="page-head">
        <div className="row">
          <Avatar user={user} />
          <div>
            <h1>Hello, {data.name.split(" ")[0]}</h1>
            <p className="muted" style={{ margin: 0 }}>Your stays, activity, and bookings at a glance.</p>
          </div>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/profile">Edit profile</Link>
          <Link className="btn btn-sm" to="/search">Find a hotel</Link>
        </div>
      </div>

      {!data.email_verified && (
        <Alert type="warning">
          Your email address is not verified yet.{" "}
          <Link to="/profile"><b>Verify it in your profile</b></Link> to secure your account.
        </Alert>
      )}

      <form className="card row" onSubmit={quickSearch} style={{ marginBottom: "1.25rem", padding: ".9rem 1rem" }}>
        <input
          style={{ flex: 1, minWidth: 200 }}
          placeholder="Quick search by destination city (e.g. Munnar, Goa, Udaipur)…"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <button type="submit" className="btn btn-sm">Search hotels</button>
      </form>

      {stay ? (
        <div className="stay-card" style={{ marginBottom: "1.4rem" }}>
          <div className="muted">Your next stay</div>
          <h2>{stay.hotel_name}, {stay.hotel_city}</h2>
          <p>{fmtDate(stay.check_in)} to {fmtDate(stay.check_out)} · {stay.nights} night{stay.nights > 1 ? "s" : ""} · {stay.room_type} room {stay.room_number}</p>
          <div className="row">
            <StatusBadge status={stay.status} />
            <span>{money(stay.grand_total ?? stay.total_amount)}</span>
            <span className="muted">Ref {stay.reference}</span>
            <span className="spacer" />
            <Link className="btn btn-light btn-sm" to={`/bookings/${stay._id}`}>View booking</Link>
          </div>
        </div>
      ) : (
        <div className="card" style={{ marginBottom: "1.4rem" }}>
          <h3>No upcoming stay</h3>
          <p className="muted">Search a destination and dates to book your next trip.</p>
          <Link className="btn btn-sm" to="/search">Search hotels</Link>
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: "1rem" }}>
        <StatCard label="Total bookings" value={data.total} tone="accent" />
        <StatCard label="Total spent" value={money(data.total_spent)} />
        <StatCard label="Saved hotels" value={data.wishlist_count ?? 0} hint={<Link to="/wishlist">View wishlist</Link>} />
        <StatCard label="Unread alerts" value={data.unread_notifications ?? 0} hint="Bell icon in header" />
      </div>

      <div className="grid grid-4" style={{ marginBottom: "1.5rem" }}>
        <StatCard label="Pending" value={data.by_status.Pending} />
        <StatCard label="Confirmed" value={data.by_status.Confirmed} />
        <StatCard label="Completed" value={data.by_status.Completed} />
        <StatCard label="Cancelled" value={data.by_status.Cancelled} />
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: ".75rem" }}>
          <h2 style={{ margin: 0 }}>Recent activity</h2>
          <span className="spacer" />
          <Link className="small" to="/profile">Sessions & security</Link>
        </div>
        {!data.recent_activity?.length ? (
          <p className="muted small" style={{ margin: 0 }}>No recent activity recorded yet.</p>
        ) : (
          <div className="table-wrap" style={{ boxShadow: "none" }}>
            <table>
              <thead><tr><th>Action</th><th>Details</th><th>Date</th></tr></thead>
              <tbody>
                {data.recent_activity.map((a) => (
                  <tr key={a._id}>
                    <td><span className="badge badge-info">{a.action}</span></td>
                    <td>{a.details || "—"}</td>
                    <td className="nowrap muted small">{fmtDate(a.created_at?.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
