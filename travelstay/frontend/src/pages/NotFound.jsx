import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function NotFound() {
  const { user } = useAuth();
  const home = user?.role === "admin" ? "/admin/dashboard" : user ? "/dashboard" : "/";
  return (
    <div className="container section" style={{ textAlign: "center", padding: "4rem 1rem" }}>
      <h1 style={{ fontSize: "4rem", marginBottom: ".5rem" }}>404</h1>
      <h2>Page not found</h2>
      <p className="muted">The page you are looking for does not exist or has been moved.</p>
      <div className="row" style={{ justifyContent: "center", marginTop: "1.2rem" }}>
        <Link className="btn" to={home}>Go home</Link>
        <Link className="btn btn-ghost" to="/search">Search hotels</Link>
      </div>
    </div>
  );
}
