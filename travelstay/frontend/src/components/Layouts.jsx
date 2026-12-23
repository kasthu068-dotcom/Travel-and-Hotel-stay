import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { Avatar, Loader } from "./ui";
import NotificationBell from "./NotificationBell";
import {
  IconActivity, IconBell, IconCalendar, IconChart, IconClose,
  IconDashboard, IconHeart, IconHotel, IconLogout, IconMenu, IconMoon,
  IconSearch, IconSettings, IconSun, IconUser, IconUsers,
} from "./Icons";

function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
    </button>
  );
}

export function PublicLayout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="site">
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand">Travel<span>Stay</span></Link>
          <div className="row" style={{ gap: ".5rem" }}>
            <nav className={`topnav ${menuOpen ? "open" : ""}`} onClick={() => setMenuOpen(false)}>
              <NavLink to="/search">Find hotels</NavLink>
              {user ? (
                <>
                  <Link className="btn btn-sm" to={user.role === "admin" ? "/admin/dashboard" : "/dashboard"}>
                    {user.role === "admin" ? "Admin panel" : "My dashboard"}
                  </Link>
                  <button className="btn btn-ghost btn-sm" onClick={() => logout()}>Log out</button>
                </>
              ) : (
                <>
                  <NavLink to="/login">Log in</NavLink>
                  <Link className="btn btn-sm" to="/register">Sign up</Link>
                  <Link className="admin-link" to="/admin/login">Hotel staff</Link>
                </>
              )}
            </nav>
            {user && <NotificationBell />}
            <ThemeButton />
            <button type="button" className="icon-btn mobile-toggle" onClick={() => setMenuOpen((o) => !o)} aria-label="Toggle menu">
              {menuOpen ? <IconClose size={18} /> : <IconMenu size={18} />}
            </button>
          </div>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="footer"><div className="container">TravelStay · Travel and hotel booking management</div></footer>
    </div>
  );
}

const CUSTOMER_GROUPS = [
  {
    label: "Explore & stays",
    links: [
      ["/dashboard", "Dashboard", IconDashboard],
      ["/search", "Find hotels", IconSearch],
      ["/bookings", "My bookings", IconCalendar],
      ["/wishlist", "Saved hotels", IconHeart],
    ],
  },
  {
    label: "Account",
    links: [
      ["/profile", "Profile & security", IconUser],
    ],
  },
];

const ADMIN_GROUPS = [
  {
    label: "Overview",
    links: [
      ["/admin/dashboard", "Dashboard", IconDashboard],
      ["/admin/reports", "Reports & exports", IconChart],
    ],
  },
  {
    label: "Operations",
    links: [
      ["/admin/hotels", "Hotels & rooms", IconHotel],
      ["/admin/bookings", "Bookings", IconCalendar],
    ],
  },
  {
    label: "Administration",
    links: [
      ["/admin/users", "Users", IconUsers],
      ["/admin/customers", "Customers", IconUser],
      ["/admin/notifications", "Notifications", IconBell],
      ["/admin/logs", "Audit logs", IconActivity],
      ["/admin/settings", "Settings", IconSettings],
    ],
  },
];

export function PanelLayout({ kind }) {
  const { user, logout } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const groups = kind === "admin" ? ADMIN_GROUPS : CUSTOMER_GROUPS;

  return (
    <div className={`panel panel-${kind}`}>
      {navOpen && <div className="sidebar-backdrop" onClick={() => setNavOpen(false)} />}
      <aside className={`sidebar ${navOpen ? "open" : ""}`}>
        <Link to={kind === "admin" ? "/admin/dashboard" : "/"} className="brand">Travel<span>Stay</span></Link>
        <div className="sidebar-role">{kind === "admin" ? "Admin command center" : "Traveler workspace"}</div>
        <nav onClick={() => setNavOpen(false)}>
          {groups.map((g) => (
            <div key={g.label}>
              <div className="sidebar-group">{g.label}</div>
              {g.links.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === "/search"}>
                  <Icon size={17} /> {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="row" style={{ gap: ".6rem" }}>
            <Avatar user={user} />
            <div style={{ minWidth: 0 }}>
              <div className="who" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.name}</div>
              <div className="small" style={{ opacity: .75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.email}</div>
            </div>
          </div>
          <button className="btn btn-light btn-sm" onClick={() => logout()}>
            <IconLogout size={15} /> Log out
          </button>
        </div>
      </aside>
      <div className="panel-main">
        <header className="panel-topbar">
          <div className="row">
            <button type="button" className="icon-btn mobile-toggle" onClick={() => setNavOpen((o) => !o)} aria-label="Open navigation">
              <IconMenu size={18} />
            </button>
            <span className="small muted">{kind === "admin" ? "Administrator Portal" : "Guest Portal"}</span>
          </div>
          <div className="row" style={{ gap: ".55rem" }}>
            {kind === "customer" && <Link className="btn btn-ghost btn-sm" to="/search"><IconSearch size={15} /> Search stays</Link>}
            <NotificationBell />
            <ThemeButton />
            <Link to={kind === "admin" ? "/admin/settings" : "/profile"} title="Profile & settings" style={{ textDecoration: "none" }}>
              <Avatar user={user} />
            </Link>
          </div>
        </header>
        <div className="content"><Outlet /></div>
      </div>
    </div>
  );
}

// Route guard. The backend enforces roles too; this only makes navigation sensible.
export function RequireAuth({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader label="Checking your session…" />;
  if (!user) return <Navigate to={role === "admin" ? "/admin/login" : "/login"} state={{ from: location.pathname + location.search }} replace />;
  if (user.role !== role) return <Navigate to={user.role === "admin" ? "/admin/dashboard" : "/dashboard"} replace />;
  return children;
}
