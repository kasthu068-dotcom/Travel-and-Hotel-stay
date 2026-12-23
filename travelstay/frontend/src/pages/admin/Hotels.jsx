import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { http, errMsg } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { Alert, ConfirmModal, Empty, HotelImage, Loader, Modal, StatusBadge } from "../../components/ui";
import api from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { imgUrl } from "../../utils/format";

const CATEGORIES = ["Budget", "Standard", "Premium", "Luxury"];
const BLANK = { name: "", description: "", city: "", address: "", contact_number: "", category: "Standard", facilities: "", images: [] };

function HotelForm({ initial, onSaved, onUploaded, onClose }) {
  const [f, setF] = useState(initial ? { ...initial, facilities: (initial.facilities || []).join(", "), images: initial.images || [] } : BLANK);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [uploadOk, setUploadOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const addImage = () => {
    const u = url.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) return setErr("Image URLs must start with http:// or https://");
    setErr("");
    setF((p) => ({ ...p, images: [...p.images, u] }));
    setUrl("");
  };

  const uploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setErr("File must be under 2 MB");
    if (!initial?._id) return setErr("Save the hotel first before uploading images");
    setErr(""); setUploadOk(""); setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.post(`/admin/hotels/${initial._id}/images`, fd);
      const uploadedUrl = res.data.data.url;
      setF((p) => ({ ...p, images: [...p.images, uploadedUrl] }));
      setUploadOk("Image uploaded and added to hotel.");
      onUploaded?.();
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    const body = { ...f, facilities: f.facilities };
    try {
      if (initial) await http.put(`/admin/hotels/${initial._id}`, body);
      else await http.post("/admin/hotels", body);
      onSaved(initial ? "Hotel updated." : "Hotel added.");
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={initial ? "Edit hotel" : "Add hotel"} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert>{err}</Alert>
        <Alert type="success">{uploadOk}</Alert>
        <div className="form-grid">
          <div className="field"><label htmlFor="hn">Name</label><input id="hn" required value={f.name} onChange={set("name")} /></div>
          <div className="field"><label htmlFor="hc">City</label><input id="hc" required value={f.city} onChange={set("city")} /></div>
          <div className="field full"><label htmlFor="ha">Address</label><input id="ha" value={f.address} onChange={set("address")} /></div>
          <div className="field"><label htmlFor="hp">Contact number</label><input id="hp" value={f.contact_number} onChange={set("contact_number")} /></div>
          <div className="field"><label htmlFor="hk">Category</label>
            <select id="hk" value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field full"><label htmlFor="hd">Description</label><textarea id="hd" rows="3" value={f.description} onChange={set("description")} /></div>
          <div className="field full"><label htmlFor="hf">Facilities (comma separated)</label><input id="hf" placeholder="WiFi, Parking, Pool" value={f.facilities} onChange={set("facilities")} /></div>
        </div>

        <div className="field">
          <label>Images</label>
          {/* URL input */}
          <div className="row" style={{ marginBottom: ".4rem" }}>
            <input style={{ flex: 1 }} placeholder="https://… paste a URL" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={addImage}>Add URL</button>
          </div>
          {/* File upload — only available when editing an existing hotel */}
          {initial?._id ? (
            <div className="row" style={{ marginBottom: ".4rem" }}>
              <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.webp" style={{ flex: 1 }} onChange={uploadFile} disabled={uploading} />
              {uploading && <span className="muted small">Uploading…</span>}
            </div>
          ) : (
            <p className="muted small">Save the hotel first to enable file uploads.</p>
          )}
          <div className="img-editor">
            {f.images.map((src, i) => (
              <div className="tile" key={src + i}>
                <img src={imgUrl(src)} alt="" />
                <button type="button" aria-label="Remove image" onClick={() => setF((p) => ({ ...p, images: p.images.filter((_, j) => j !== i) }))}>×</button>
              </div>
            ))}
          </div>
        </div>

        <div className="row">
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save hotel"}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminHotels() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => http.get("/admin/hotels"), []);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [deactTarget, setDeactTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const saved = (text) => { setEditing(null); setMsg({ type: "success", text }); toast?.success(text); reload(); };
  const confirmDeactivate = async () => {
    if (!deactTarget) return;
    setBusy(true);
    try {
      await http.del(`/admin/hotels/${deactTarget._id}`);
      const t = `${deactTarget.name} deactivated.`;
      setMsg({ type: "success", text: t });
      toast?.success(t);
      setDeactTarget(null);
      reload();
    } catch (e) { setMsg({ type: "error", text: errMsg(e) }); toast?.error(errMsg(e)); }
    finally { setBusy(false); }
  };
  const activate = async (h) => {
    try { await http.put(`/admin/hotels/${h._id}`, { is_active: true }); const t = `${h.name} is active again.`; setMsg({ type: "success", text: t }); toast?.success(t); reload(); }
    catch (e) { setMsg({ type: "error", text: errMsg(e) }); toast?.error(errMsg(e)); }
  };

  return (
    <>
      <div className="page-head"><div><h1>Hotels and rooms</h1><p className="muted">Add hotels, manage images, then open a hotel to manage its rooms.</p></div>
        <button className="btn" onClick={() => setEditing("new")}>Add hotel</button></div>
      <Alert type={msg.type || "info"}>{msg.text}</Alert>
      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && data?.length === 0 && <Empty title="No hotels yet">Add your first hotel to start taking bookings.</Empty>}
      {data?.length > 0 && (
        <div className="table-wrap"><table>
          <thead><tr><th></th><th>Hotel</th><th>City</th><th>Category</th><th>Rooms</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.map((h) => (
              <tr key={h._id}>
                <td style={{ width: 70 }}><HotelImage src={h.images?.[0]} alt={h.name} className="thumb-sm" /></td>
                <td><b>{h.name}</b><div className="muted small">{h.contact_number}</div></td>
                <td>{h.city}</td><td>{h.category}</td><td>{h.room_count}</td>
                <td><StatusBadge status={h.is_active === false ? "Inactive" : "Active"} /></td>
                <td className="nowrap">
                  <Link className="btn btn-sm" to={`/admin/hotels/${h._id}/rooms`}>Rooms</Link>{" "}
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(h)}>Edit</button>{" "}
                  {h.is_active === false ? <button className="btn btn-ok btn-sm" onClick={() => activate(h)}>Activate</button>
                    : <button className="btn btn-danger btn-sm" onClick={() => setDeactTarget(h)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody></table></div>
      )}
      {editing && <HotelForm initial={editing === "new" ? null : editing} onSaved={saved} onUploaded={reload} onClose={() => setEditing(null)} />}
      <ConfirmModal
        open={!!deactTarget}
        title="Deactivate hotel"
        message={deactTarget ? `Deactivate ${deactTarget.name}? It will disappear from customer search (hotels with upcoming bookings cannot be deactivated).` : ""}
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={confirmDeactivate}
        onCancel={() => setDeactTarget(null)}
      />
    </>
  );
}
