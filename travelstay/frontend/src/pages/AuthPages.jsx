import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { errMsg, fieldErrors, http } from "../services/api";
import { Alert, PasswordInput } from "../components/ui";
import { IconShield, IconUser } from "../components/Icons";

function LoginForm({ role, title, intro, fallback, staff }) {
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setErrors({});
    const errs = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) errs.email = "Enter a valid email address";
    if (!f.password) errs.password = "Password is required";
    if (Object.keys(errs).length) return setErrors(errs);

    setBusy(true);
    try {
      const u = await login(f.email.trim(), f.password, role);
      toast?.success(`Welcome back, ${u.name}!`);
      nav(loc.state?.from || fallback, { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className={`auth-card ${staff ? "staff" : ""}`}>
        <div className="auth-badge">
          {staff ? <><IconShield size={14} /> Admin Portal</> : <><IconUser size={14} /> Guest Portal</>}
        </div>
        <h1 style={{ fontSize: "1.9rem" }}>{title}</h1>
        <p className={staff ? "" : "muted"}>{intro}</p>
        <Alert>{err}</Alert>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="username"
              placeholder={staff ? "admin@travelstay.test" : "you@example.com"}
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>
          <div className="field">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <label htmlFor="pw">Password</label>
              {!staff && <Link to="/forgot-password" className="small">Forgot password?</Link>}
            </div>
            <PasswordInput
              id="pw"
              required
              autoComplete="current-password"
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>
          <button className="btn btn-block" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
        <p className="small" style={{ marginTop: "1.1rem" }}>
          {staff ? (
            <>Booking a stay? <Link to="/login">Customer login</Link></>
          ) : (
            <>New here? <Link to="/register">Create an account</Link> · Hotel staff? <Link to="/admin/login">Admin login</Link></>
          )}
        </p>
      </div>
    </div>
  );
}

export const Login = () => (
  <LoginForm
    role="customer"
    title="Customer log in"
    intro="Access your bookings, notifications, profile, and upcoming stays."
    fallback="/dashboard"
  />
);

export const AdminLogin = () => (
  <LoginForm
    role="admin"
    staff
    title="Admin sign in"
    intro="Authorized TravelStay administrators only. Customer accounts are blocked here."
    fallback="/admin/dashboard"
  />
);

export function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [err, setErr] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setErrors({});
    const errs = {};
    if (f.name.trim().length < 2) errs.name = "Enter your full name";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) errs.email = "Enter a valid email address";
    if (f.password.length < 6) errs.password = "Password must be at least 6 characters";
    if (f.password !== f.confirm) errs.confirm = "Passwords do not match";
    if (Object.keys(errs).length) return setErrors(errs);

    setBusy(true);
    try {
      await register({ name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password });
      toast?.success("Account created! Welcome to TravelStay.");
      nav("/dashboard", { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
      setErrors(fieldErrors(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-badge"><IconUser size={14} /> New Account</div>
        <h1 style={{ fontSize: "1.9rem" }}>Create your account</h1>
        <p className="muted">One account to search, book, and manage your stays.</p>
        <Alert>{err}</Alert>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="name">Full name</label>
            <input id="name" type="text" required autoComplete="name" value={f.name} onChange={set("name")} />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email" value={f.email} onChange={set("email")} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>
          <div className="field">
            <label htmlFor="phone">Phone</label>
            <input id="phone" type="tel" required autoComplete="tel" value={f.phone} onChange={set("phone")} />
            {errors.phone && <span className="field-error">{errors.phone}</span>}
          </div>
          <div className="field">
            <label htmlFor="password">Password (6+ characters)</label>
            <PasswordInput id="password" required autoComplete="new-password" value={f.password} onChange={set("password")} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirm password</label>
            <PasswordInput id="confirm" required autoComplete="new-password" value={f.confirm} onChange={set("confirm")} />
            {errors.confirm && <span className="field-error">{errors.confirm}</span>}
          </div>
          <button className="btn btn-block" disabled={busy}>{busy ? "Creating…" : "Sign up"}</button>
        </form>
        <p className="small" style={{ marginTop: "1rem" }}>Already registered? <Link to="/login">Log in</Link></p>
      </div>
    </div>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const data = await http.post("/auth/forgot-password", { email });
      setRes(data);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 style={{ fontSize: "1.8rem" }}>Forgot password</h1>
        <p className="muted">Enter your account email to generate a password reset token.</p>
        <Alert>{err}</Alert>
        {res ? (
          <div className="alert alert-success">
            <p style={{ marginBottom: ".5rem" }}>If an account exists for <b>{email}</b>, a reset link is ready.</p>
            {res.reset_token && (
              <>
                <p className="small" style={{ wordBreak: "break-all" }}>Reset token: <code>{res.reset_token}</code></p>
                <Link className="btn btn-sm" to={`/reset-password?token=${encodeURIComponent(res.reset_token)}`}>
                  Continue to reset password
                </Link>
              </>
            )}
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="fp-email">Email</label>
              <input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button className="btn btn-block" disabled={busy}>{busy ? "Sending…" : "Send reset instructions"}</button>
          </form>
        )}
        <p className="small" style={{ marginTop: "1rem" }}><Link to="/login">← Back to login</Link></p>
      </div>
    </div>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ token: sp.get("token") || "", password: "", confirm: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (f.password.length < 6) return setErr("Password must be at least 6 characters");
    if (f.password !== f.confirm) return setErr("Passwords do not match");
    setBusy(true);
    try {
      await http.post("/auth/reset-password", { token: f.token.trim(), password: f.password });
      toast?.success("Password reset! Please log in with your new password.");
      nav("/login", { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 style={{ fontSize: "1.8rem" }}>Reset password</h1>
        <p className="muted">Enter your reset token and choose a new password.</p>
        <Alert>{err}</Alert>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="rtok">Reset token</label>
            <input id="rtok" required value={f.token} onChange={(e) => setF({ ...f, token: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="rpw">New password (6+ characters)</label>
            <PasswordInput id="rpw" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="rcpw">Confirm new password</label>
            <PasswordInput id="rcpw" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
          </div>
          <button className="btn btn-block" disabled={busy}>{busy ? "Updating…" : "Reset password"}</button>
        </form>
        <p className="small" style={{ marginTop: "1rem" }}><Link to="/login">← Back to login</Link></p>
      </div>
    </div>
  );
}

export function VerifyEmail() {
  const [sp] = useSearchParams();
  const { refreshUser } = useAuth();
  const [token, setToken] = useState(sp.get("token") || "");
  const [status, setStatus] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);

  const runVerify = async (tok) => {
    if (!tok) return;
    setBusy(true);
    setStatus({ type: "", text: "" });
    try {
      await http.post("/auth/verify-email", { token: tok.trim() });
      await refreshUser().catch(() => {});
      setStatus({ type: "success", text: "Your email address has been verified!" });
    } catch (ex) {
      setStatus({ type: "error", text: errMsg(ex) });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const t = sp.get("token");
    if (t) runVerify(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 style={{ fontSize: "1.8rem" }}>Verify your email</h1>
        <p className="muted">Confirm your email address using your verification token.</p>
        <Alert type={status.type || "info"}>{status.text}</Alert>
        <form onSubmit={(e) => { e.preventDefault(); runVerify(token); }}>
          <div className="field">
            <label htmlFor="vtok">Verification token</label>
            <input id="vtok" required value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <button className="btn btn-block" disabled={busy}>{busy ? "Verifying…" : "Verify email"}</button>
        </form>
        <p className="small" style={{ marginTop: "1rem" }}><Link to="/dashboard">Go to dashboard</Link></p>
      </div>
    </div>
  );
}
