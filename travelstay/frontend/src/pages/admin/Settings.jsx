import { useEffect, useRef, useState } from "react";
import api, { errMsg, http } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { useFetch } from "../../utils/hooks";
import { fmtDate } from "../../utils/format";
import { Alert, Avatar, ConfirmModal, Loader, PasswordInput } from "../../components/ui";

export default function AdminSettings() {
  const { user, updateUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const fileRef = useRef();

  const [pf, setPf] = useState({ name: user?.name || "", phone: user?.phone || "" });
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [site, setSite] = useState({ site_name: "TravelStay", support_email: "", support_phone: "", cancellation_policy: "", inactivity_timeout_minutes: 15 });
  const [busy, setBusy] = useState("");
  const [uploading, setUploading] = useState(false);

  const settings = useFetch(() => http.get("/admin/settings"), []);
  const sessions = useFetch(() => http.get("/auth/sessions"), []);
  const [revokeTarget, setRevokeTarget] = useState(null);

  useEffect(() => {
    if (settings.data) setSite(settings.data);
  }, [settings.data]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy("profile");
    try {
      const updated = await http.put("/auth/profile", { ...pf, theme });
      updateUser(updated);
      toast?.success("Admin profile updated.");
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setBusy("");
    }
  };

  const uploadAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    if (pw.new_password.length < 6) return toast?.error("New password must be at least 6 characters");
    if (pw.new_password !== pw.confirm) return toast?.error("Passwords do not match");
    setBusy("password");
    try {
      await http.post("/auth/change-password", { current_password: pw.current_password, new_password: pw.new_password });
      setPw({ current_password: "", new_password: "", confirm: "" });
      toast?.success("Password updated.");
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setBusy("");
    }
  };

  const savePlatform = async (e) => {
    e.preventDefault();
    setBusy("platform");
    try {
      const saved = await http.put("/admin/settings", site);
      setSite(saved);
      toast?.success("Platform settings saved.");
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setBusy("");
    }
  };

  const revokeSession = async () => {
    if (!revokeTarget) return;
    setBusy("revoke");
    try {
      await http.delete(`/auth/sessions/${revokeTarget.jti}`);
      toast?.success("Session revoked.");
      setRevokeTarget(null);
      sessions.reload();
    } catch (ex) {
      toast?.error(errMsg(ex));
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Admin profile & settings</h1><p className="muted">Manage your admin account, appearance, security sessions, and platform settings.</p></div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start", marginBottom: "1.2rem" }}>
        <div className="card">
          <h2>Admin profile</h2>
          <div className="row" style={{ marginBottom: "1rem" }}>
            <Avatar user={user} size="lg" />
            <div>
              <b>{user?.name}</b>
              <div className="muted small">{user?.email}</div>
              <label className="btn btn-ghost btn-sm" style={{ marginTop: ".4rem", cursor: "pointer" }}>
                {uploading ? "Uploading…" : "Change avatar"}
                <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.webp" hidden disabled={uploading} onChange={uploadAvatar} />
              </label>
            </div>
          </div>
          <form onSubmit={saveProfile}>
            <div className="field"><label htmlFor="an">Name</label><input id="an" required value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="ap">Phone</label><input id="ap" required value={pf.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} /></div>
            <div className="row" style={{ marginBottom: "1rem" }}>
              <span className="small">Theme:</span>
              <button type="button" className={`btn btn-sm ${theme === "light" ? "" : "btn-ghost"}`} onClick={() => setTheme("light")}>Light</button>
              <button type="button" className={`btn btn-sm ${theme === "dark" ? "" : "btn-ghost"}`} onClick={() => setTheme("dark")}>Dark</button>
            </div>
            <button className="btn" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save profile"}</button>
          </form>
        </div>

        <div className="card">
          <h2>Change admin password</h2>
          <form onSubmit={savePassword}>
            <div className="field"><label htmlFor="acp">Current password</label><PasswordInput id="acp" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></div>
            <div className="field"><label htmlFor="anp">New password</label><PasswordInput id="anp" required value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></div>
            <div className="field"><label htmlFor="acnp">Confirm new password</label><PasswordInput id="acnp" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
            <button className="btn" disabled={busy === "password"}>{busy === "password" ? "Updating…" : "Update password"}</button>
          </form>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2>Platform settings</h2>
          {settings.loading && <Loader />}
          <Alert>{settings.error}</Alert>
          {!settings.loading && (
            <form onSubmit={savePlatform}>
              <div className="form-grid">
                <div className="field"><label htmlFor="sn">Brand name</label><input id="sn" value={site.site_name} onChange={(e) => setSite({ ...site, site_name: e.target.value })} /></div>
                <div className="field"><label htmlFor="se">Support email</label><input id="se" type="email" value={site.support_email} onChange={(e) => setSite({ ...site, support_email: e.target.value })} /></div>
                <div className="field"><label htmlFor="sp">Support phone</label><input id="sp" value={site.support_phone} onChange={(e) => setSite({ ...site, support_phone: e.target.value })} /></div>
                <div className="field"><label htmlFor="sit">Idle timeout (minutes)</label><input id="sit" type="number" min="5" value={site.inactivity_timeout_minutes} onChange={(e) => setSite({ ...site, inactivity_timeout_minutes: e.target.value })} /></div>
                <div className="field full"><label htmlFor="scp">Cancellation policy note</label><textarea id="scp" rows="2" value={site.cancellation_policy} onChange={(e) => setSite({ ...site, cancellation_policy: e.target.value })} /></div>
              </div>
              <button className="btn" disabled={busy === "platform"}>{busy === "platform" ? "Saving…" : "Save platform settings"}</button>
            </form>
          )}
        </div>

        <div className="card">
          <h2>Admin sessions</h2>
          {sessions.loading && <Loader />}
          <Alert>{sessions.error}</Alert>
          {sessions.data && (
            <div className="table-wrap" style={{ boxShadow: "none" }}>
              <table>
                <thead><tr><th>Device / IP</th><th>Last seen</th><th></th></tr></thead>
                <tbody>
                  {sessions.data.map((s) => (
                    <tr key={s.jti}>
                      <td>
                        <div className="small" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.user_agent || "Browser session"}</div>
                        <div className="muted small">{s.ip || "local"} {s.current && <span className="badge badge-active">Current</span>}</div>
                      </td>
                      <td className="small nowrap">{fmtDate(s.last_seen?.slice(0, 10))}</td>
                      <td className="right">{!s.current && <button className="btn btn-danger btn-sm" onClick={() => setRevokeTarget(s)}>Revoke</button>}</td>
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
        message="End this admin session immediately?"
        confirmLabel="Revoke"
        busy={busy === "revoke"}
        onConfirm={revokeSession}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
}
