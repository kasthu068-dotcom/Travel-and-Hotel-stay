import { useEffect, useState } from "react";
import { imgUrl } from "../utils/format";
import { IconEye, IconEyeOff } from "./Icons";

export const Loader = ({ label = "Loading…" }) => (
  <div className="loader" role="status">
    <span className="spinner" /> {label}
  </div>
);

export const Alert = ({ type = "error", children }) =>
  children ? <div className={`alert alert-${type}`} role={type === "error" ? "alert" : "status"}>{children}</div> : null;

export const StatusBadge = ({ status }) => <span className={`badge badge-${(status || "").toLowerCase()}`}>{status}</span>;

export const StatCard = ({ label, value, hint, tone }) => (
  <div className={`stat ${tone || ""}`}>
    <div className="stat-value">{value}</div>
    <div className="stat-label">{label}</div>
    {hint && <div className="stat-hint">{hint}</div>}
  </div>
);

export const Empty = ({ title, children }) => (
  <div className="empty">
    <h3>{title}</h3>
    <p className="muted">{children}</p>
  </div>
);

export function HotelImage({ src, alt, className = "" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  const resolved = imgUrl(src);
  if (!resolved || failed) return <div className={`img-fallback ${className}`} aria-label={alt}>{(alt || "?").slice(0, 1)}</div>;
  return <img className={className} src={resolved} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

export function Avatar({ user, size = "" }) {
  const [failed, setFailed] = useState(false);
  const src = imgUrl(user?.avatar_url);
  useEffect(() => { setFailed(false); }, [src]);
  const cls = `avatar ${size === "lg" ? "avatar-lg" : ""}`;
  if (src && !failed) return <img className={cls} src={src} alt={user?.name || "User"} onError={() => setFailed(true)} />;
  return <span className={cls} aria-hidden="true">{(user?.name || "U").slice(0, 1).toUpperCase()}</span>;
}

export function PasswordInput({ id, value, onChange, required, autoComplete, placeholder, minLength }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input
        id={id}
        type={show ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
      <button
        type="button"
        className="pw-toggle"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        title={show ? "Hide password" : "Show password"}
      >
        {show ? <IconEyeOff size={17} /> : <IconEye size={17} />}
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title = "Confirm action", message, confirmLabel = "Confirm", danger = true, busy = false, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <Modal title={title} onClose={onCancel}>
      <p>{message}</p>
      <div className="row" style={{ marginTop: "1rem", justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className={`btn ${danger ? "btn-danger" : ""}`} disabled={busy} onClick={onConfirm}>
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) return null;
  const nums = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i += 1) nums.push(i);
  return (
    <div className="pagination">
      <span className="muted small">Page {page} of {pages}{typeof total === "number" ? ` (${total} total)` : ""}</span>
      <div className="pagination-pages">
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        {nums.map((n) => (
          <button key={n} type="button" className={`btn btn-sm ${n === page ? "" : "btn-ghost"}`} onClick={() => onPage(n)}>{n}</button>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
