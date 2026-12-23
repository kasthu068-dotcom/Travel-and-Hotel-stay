import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { money } from "../../utils/format";
import { useToast } from "../../context/ToastContext";
import { Alert, ConfirmModal, Empty, Loader, Modal, StatusBadge } from "../../components/ui";

const TYPES = ["Standard", "Deluxe", "Suite", "Family"];
const BLANK = { room_number: "", room_type: "Standard", price_per_night: "", max_guests: 2, facilities: "AC, TV", status: "Available" };

function RoomForm({ hotelId, initial, onSaved, onClose }) {
  const [f, setF] = useState(initial ? { ...initial, facilities: (initial.facilities || []).join(", ") } : BLANK);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    const body = { room_number: f.room_number, room_type: f.room_type, price_per_night: Number(f.price_per_night),
      max_guests: Number(f.max_guests), facilities: f.facilities, status: f.status };
    try {
      if (initial) await http.put(`/admin/rooms/${initial._id}`, body);
      else await http.post(`/admin/hotels/${hotelId}/rooms`, body);
      onSaved(initial ? "Room updated." : "Room added.");
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };

  return (
    <Modal title={initial ? `Edit room ${initial.room_number}` : "Add room"} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert>{err}</Alert>
        <div className="form-grid">
          <div className="field"><label htmlFor="rn">Room number</label><input id="rn" required value={f.room_number} onChange={set("room_number")} /></div>
          <div className="field"><label htmlFor="rt">Category</label>
            <select id="rt" value={f.room_type} onChange={set("room_type")}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div className="field"><label htmlFor="rp">Price per night (₹)</label><input id="rp" type="number" min="1" step="any" required value={f.price_per_night} onChange={set("price_per_night")} /></div>
          <div className="field"><label htmlFor="rg">Max guests</label><input id="rg" type="number" min="1" required value={f.max_guests} onChange={set("max_guests")} /></div>
          <div className="field"><label htmlFor="rs">Availability</label>
            <select id="rs" value={f.status} onChange={set("status")}><option>Available</option><option>Unavailable</option></select></div>
          <div className="field"><label htmlFor="rf">Facilities</label><input id="rf" value={f.facilities} onChange={set("facilities")} /></div>
        </div>
        <div className="row"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save room"}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export default function AdminRooms() {
  const { id } = useParams();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => http.get(`/admin/hotels/${id}/rooms`), [id]);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [busyId, setBusyId] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);

  const saved = (text) => { setEditing(null); setMsg({ type: "success", text }); toast?.success(text); reload(); };
  const toggle = async (r) => {
    const status = r.status === "Available" ? "Unavailable" : "Available";
    setBusyId(r._id);
    try { await http.put(`/admin/rooms/${r._id}`, { status }); const t = `Room ${r.room_number} is now ${status.toLowerCase()}.`; setMsg({ type: "success", text: t }); toast?.success(t); reload(); }
    catch (e) { setMsg({ type: "error", text: errMsg(e) }); toast?.error(errMsg(e)); }
    finally { setBusyId(null); }
  };
  const confirmRemove = async () => {
    if (!removeTarget) return;
    setBusyId(removeTarget._id);
    try { await http.del(`/admin/rooms/${removeTarget._id}`); const t = `Room ${removeTarget.room_number} removed.`; setMsg({ type: "success", text: t }); toast?.success(t); setRemoveTarget(null); reload(); }
    catch (e) { setMsg({ type: "error", text: errMsg(e) }); toast?.error(errMsg(e)); }
    finally { setBusyId(null); }
  };

  if (loading) return <Loader />;
  if (error) return <><Alert>{error}</Alert><Link to="/admin/hotels">Back to hotels</Link></>;
  return (
    <>
      <Link to="/admin/hotels" className="small">← Hotels</Link>
      <div className="page-head" style={{ marginTop: ".6rem" }}>
        <div><h1>{data.hotel.name}</h1><p className="muted">{data.hotel.city} · {data.rooms.length} rooms</p></div>
        <button className="btn" onClick={() => setEditing("new")}>Add room</button>
      </div>
      <Alert type={msg.type || "info"}>{msg.text}</Alert>
      {data.rooms.length === 0 ? <Empty title="No rooms yet">Add a room with a category, price and capacity.</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Room</th><th>Category</th><th>Price / night</th><th>Sleeps</th><th>Facilities</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.rooms.map((r) => (
              <tr key={r._id}>
                <td><b>{r.room_number}</b></td><td>{r.room_type}</td><td>{money(r.price_per_night)}</td><td>{r.max_guests}</td>
                <td className="muted small">{r.facilities?.join(", ")}</td><td><StatusBadge status={r.status} /></td>
                <td className="nowrap">
                  <button className="btn btn-ghost btn-sm" disabled={busyId === r._id} onClick={() => toggle(r)}>{r.status === "Available" ? "Mark unavailable" : "Mark available"}</button>{" "}
                  <button className="btn btn-ghost btn-sm" disabled={busyId === r._id} onClick={() => setEditing(r)}>Edit</button>{" "}
                  <button className="btn btn-danger btn-sm" disabled={busyId === r._id} onClick={() => setRemoveTarget(r)}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody></table></div>
      )}
      {editing && <RoomForm hotelId={id} initial={editing === "new" ? null : editing} onSaved={saved} onClose={() => setEditing(null)} />}
      <ConfirmModal
        open={!!removeTarget}
        title="Remove room"
        message={removeTarget ? `Remove room ${removeTarget.room_number}? Rooms with upcoming bookings cannot be removed.` : ""}
        confirmLabel="Remove room"
        busy={Boolean(removeTarget && busyId === removeTarget._id)}
        onConfirm={confirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </>
  );
}
