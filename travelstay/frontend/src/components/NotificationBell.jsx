import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { http } from "../services/api";
import { fmtDate } from "../utils/format";
import { IconBell } from "./Icons";

export default function NotificationBell() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ items: [], unread_count: 0 });
  const wrapRef = useRef(null);

  const load = useCallback(() => {
    if (!localStorage.getItem("ts_token")) return;
    http.get("/notifications", { limit: 15 }).then((d) => setState(d)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const markRead = async (n) => {
    if (!n.is_read) {
      await http.patch(`/notifications/${n._id}/read`).catch(() => {});
      load();
    }
    setOpen(false);
    if (n.link) nav(n.link);
  };

  const markAll = async () => {
    await http.patch("/notifications/read-all").catch(() => {});
    load();
  };

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-btn"
        aria-label="Notifications"
        title="Notifications"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
      >
        <IconBell size={18} />
        {state.unread_count > 0 && <span className="notif-dot">{state.unread_count > 9 ? "9+" : state.unread_count}</span>}
      </button>
      {open && (
        <div className="notif-popover" role="region" aria-label="Notifications">
          <div className="notif-head">
            <b>Notifications</b>
            {state.unread_count > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={markAll}>Mark all read</button>
            )}
          </div>
          <div className="notif-list">
            {state.items.length === 0 ? (
              <div className="muted small" style={{ padding: "1rem" }}>No notifications yet.</div>
            ) : (
              state.items.map((n) => (
                <div key={n._id} className={`notif-item ${n.is_read ? "" : "unread"}`} onClick={() => markRead(n)}>
                  <div className="row" style={{ justifyContent: "space-between", gap: ".4rem" }}>
                    <b className="small">{n.title}</b>
                    <span className="muted" style={{ fontSize: ".75rem" }}>{fmtDate(n.created_at?.slice(0, 10))}</span>
                  </div>
                  <div className="small muted">{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
