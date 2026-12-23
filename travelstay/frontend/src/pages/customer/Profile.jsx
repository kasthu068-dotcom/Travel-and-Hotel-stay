import { useRef, useState } from "react";
import api, { errMsg, fieldErrors, http } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { useFetch } from "../../utils/hooks";
import { fmtDate } from "../../utils/format";
import { Alert, Avatar, ConfirmModal, Loader, PasswordInput, StatusBadge } from "../../components/ui";

export default function Profile() {
  const { user, updateUser, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const fileRef = useRef();

  const [pf, setPf] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    city: user?.city || "",
    bio: user?.bio || "",
  });
  const [pErr, setPErr] = useState("");
  const [pFieldErrs, setPFieldErrs] = useState({});
  const [pBusy, setPBusy] = useState(false);

  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [vTok, setVTok] = useState("");
  const [vBusy, setVBusy] = useState(false);

  const sessions = useFetch(() => http.get("/auth/sessions"), []);
  const activity = useFetch(() => http.get("/activity/mine", { limit: 10 }), []);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setPErr("");
    setPFieldErrs({});
    setPBusy(true);
    try {
      const updated = await http.put("/auth/profile", { ...pf, theme });
      updateUser(updated);
      toast?.success("Profile updated.");
    } catch (ex) {
      setPErr(errMsg(ex));
      setPFieldErrs(fieldErrors(ex));
    } finally {
      setPBusy(false);
    }
  };

  const uploadAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast?.error("Image must be under 2 MB");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await api.post("/auth/avatar", fd);
      updateUser(res.data.data.user);
      toast?.success("Profile picture updated.");
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwErr("");
    if (pw.new_password.length < 6) return setPwErr("New password must be at least 6 characters");
    if (pw.new_password !== pw.confirm) return setPwErr("New passwords do not match");
    setPwBusy(true);
    try {
      await http.post("/auth/change-password", {
        current_password: pw.current_password,
        new_password: pw.new_password,
      });
      setPw({ current_password: "", new_password: "", confirm: "" });
      toast?.success("Password updated.");
    } catch (ex) {
      setPwErr(errMsg(ex));
    } finally {
      setPwBusy(false);
    }
  };

  const switchTheme = async (next) => {
    setTheme(next);
    try {
      const updated = await http.put("/auth/profile", { theme: next });
      updateUser(updated);
    } catch {
      // Local theme already persisted
    }
  };

  const requestVerify = async () => {
    setVBusy(true);
    try {
      const data = await http.post("/auth/request-verification", {});
      if (data.verification_token) {
        setVTok(data.verification_token);
        toast?.info("Verification token generated below.");
      } else {
        toast?.info("Already verified.");
      }
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setVBusy(false);
    }
  };

  const confirmVerify = async (e) => {
    e.preventDefault();
    setVBusy(true);
    try {
      await http.post("/auth/verify-email", { token: vTok.trim() });
      await refreshUser();
      setVTok("");
      toast?.success("Email verified!");
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setVBusy(false);
    }
  };

  const doRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await http.delete(`/auth/sessions/${revokeTarget.jti}`);
      toast?.success("Session revoked.");
      setRevokeTarget(null);
      sessions.reload();
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setRevoking(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Profile & security</h1>
          <p className="muted">Manage your personal details, avatar, password, theme, and active sessions.</p>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start", marginBottom: "1.2rem" }}>
        <div className="card">
          <h2>Personal information</h2>
          <div className="row" style={{ marginBottom: "1rem" }}>
            <Avatar user={user} size="lg" />
            <div>
              <b>{user?.name}</b>
              <div className="muted small">{user?.email}</div>
              <div className="row" style={{ marginTop: ".4rem" }}>
                <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                  {uploading ? "Uploading…" : "Upload photo"}
                  <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.webp" hidden disabled={uploading} onChange={uploadAvatar} />
                </label>
                <StatusBadge status={user?.email_verified ? "Verified" : "Pending"} />
              </div>
            </div>
          </div>

          <Alert>{pErr}</Alert>
          <form onSubmit={saveProfile}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="p-name">Full name</label>
                <input id="p-name" required value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} />
                {pFieldErrs.name && <span className="field-error">{pFieldErrs.name}</span>}
              </div>
              <div className="field">
                <label htmlFor="p-phone">Phone</label>
                <input id="p-phone" required value={pf.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} />
                {pFieldErrs.phone && <span className="field-error">{pFieldErrs.phone}</span>}
              </div>
              <div className="field full">
                <label htmlFor="p-city">City</label>
                <input id="p-city" placeholder="e.g. Bengaluru" value={pf.city} onChange={(e) => setPf({ ...pf, city: e.target.value })} />
              </div>
              <div className="field full">
                <label htmlFor="p-bio">Travel preferences / bio</label>
                <textarea id="p-bio" rows="2" value={pf.bio} onChange={(e) => setPf({ ...pf, bio: e.target.value })} />
              </div>
            </div>
            <button className="btn" disabled={pBusy}>{pBusy ? "Saving…" : "Save profile"}</button>
          </form>
        </div>

        <div className="grid">
          <div className="card">
            <h2>Change password</h2>
            <Alert>{pwErr}</Alert>
            <form onSubmit={savePassword}>
              <div className="field">
                <label htmlFor="cpw">Current password</label>
                <PasswordInput id="cpw" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="npw">New password</label>
                <PasswordInput id="npw" required value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="cnpw">Confirm new password</label>
                <PasswordInput id="cnpw" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
              </div>
              <button className="btn" disabled={pwBusy}>{pwBusy ? "Updating…" : "Update password"}</button>
            </form>
          </div>

          <div className="card">
            <h2>Appearance & verification</h2>
            <div className="row" style={{ marginBottom: "1rem" }}>
              <span className="small">Theme:</span>
              <button type="button" className={`btn btn-sm ${theme === "light" ? "" : "btn-ghost"}`} onClick={() => switchTheme("light")}>Light</button>
              <button type="button" className={`btn btn-sm ${theme === "dark" ? "" : "btn-ghost"}`} onClick={() => switchTheme("dark")}>Dark</button>
            </div>
            {!user?.email_verified ? (
              <div>
                <p className="muted small">Verify your email to mark your account as trusted.</p>
                <button type="button" className="btn btn-ghost btn-sm" disabled={vBusy} onClick={requestVerify}>
                  {vBusy ? "Generating…" : "Get verification token"}
                </button>
                {vTok && (
                  <form onSubmit={confirmVerify} className="row" style={{ marginTop: ".6rem" }}>
                    <input value={vTok} onChange={(e) => setVTok(e.target.value)} style={{ flex: 1 }} />
                    <button className="btn btn-ok btn-sm" disabled={vBusy}>Verify</button>
                  </form>
                )}
              </div>
            ) : (
              <Alert type="success">Your email address is verified.</Alert>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2>Active sessions</h2>
          {sessions.loading && <Loader />}
          <Alert>{sessions.error}</Alert>
          {sessions.data && (
            <div className="table-wrap" style={{ boxShadow: "none" }}>
              <table>
                <thead><tr><th>Device / IP</th><th>Last active</th><th></th></tr></thead>
                <tbody>
                  {sessions.data.length === 0 && <tr><td colSpan="3" className="muted">No active sessions recorded.</td></tr>}
                  {sessions.data.map((s) => (
                    <tr key={s.jti}>
                      <td>
                        <div className="small" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.user_agent || "Browser session"}</div>
                        <div className="muted small">{s.ip || "local"} {s.current && <span className="badge badge-active">Current</span>}</div>
                      </td>
                      <td className="small nowrap">{fmtDate(s.last_seen?.slice(0, 10))}</td>
                      <td className="right">
                        {!s.current && <button className="btn btn-danger btn-sm" onClick={() => setRevokeTarget(s)}>Revoke</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2>Activity history</h2>
          {activity.loading && <Loader />}
          <Alert>{activity.error}</Alert>
          {activity.data && (
            <div className="table-wrap" style={{ boxShadow: "none" }}>
              <table>
                <thead><tr><th>Action</th><th>Details</th><th>Date</th></tr></thead>
                <tbody>
                  {activity.data.items.length === 0 && <tr><td colSpan="3" className="muted">No activity yet.</td></tr>}
                  {activity.data.items.map((a) => (
                    <tr key={a._id}>
                      <td><span className="badge badge-info">{a.action}</span></td>
                      <td className="small">{a.details || "—"}</td>
                      <td className="small nowrap">{fmtDate(a.created_at?.slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={!!revokeTarget}
        title="Revoke session"
        message="This device will be logged out immediately. Continue?"
        confirmLabel="Revoke session"
        busy={revoking}
        onConfirm={doRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
}
