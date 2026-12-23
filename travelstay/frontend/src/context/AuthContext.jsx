import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { http } from "../services/api";
import { useToast } from "./ToastContext";
import { useTheme } from "./ThemeContext";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const IDLE_MS = 15 * 60 * 1000; // 15 minutes inactivity auto-logout

export function AuthProvider({ children }) {
  const toast = useToast();
  const { setTheme } = useTheme();
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ts_user"));
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(!!localStorage.getItem("ts_token"));
  const idleTimer = useRef(null);

  const store = useCallback((token, u) => {
    if (token) localStorage.setItem("ts_token", token);
    localStorage.setItem("ts_user", JSON.stringify(u));
    setUser(u);
    if (u?.theme === "dark" || u?.theme === "light") setTheme(u.theme);
  }, [setTheme]);

  const updateUser = useCallback((u) => {
    localStorage.setItem("ts_user", JSON.stringify(u));
    setUser(u);
  }, []);

  const clearLocal = useCallback(() => {
    localStorage.removeItem("ts_token");
    localStorage.removeItem("ts_user");
    setUser(null);
  }, []);

  const logout = useCallback(async (reason) => {
    const token = localStorage.getItem("ts_token");
    if (token) {
      try {
        await http.post("/auth/logout", {});
      } catch {
        // Ignore errors if token already expired
      }
    }
    clearLocal();
    if (typeof reason === "string" && reason) {
      toast?.info(reason);
    }
  }, [clearLocal, toast]);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem("ts_token")) return null;
    const u = await http.get("/auth/me");
    updateUser(u);
    return u;
  }, [updateUser]);

  // Confirm the stored session is still valid when the app loads.
  useEffect(() => {
    if (!localStorage.getItem("ts_token")) return;
    http
      .get("/auth/me")
      .then((u) => store(null, u))
      .catch(() => clearLocal())
      .finally(() => setLoading(false));
  }, [clearLocal, store]);

  useEffect(() => {
    window.addEventListener("ts-logout", clearLocal);
    return () => window.removeEventListener("ts-logout", clearLocal);
  }, [clearLocal]);

  // Automatic logout after inactivity
  useEffect(() => {
    if (!user) return;
    const reset = () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => {
        logout("Logged out automatically due to inactivity.");
      }, IDLE_MS);
    };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [user, logout]);

  // `role` tells the backend which login page the person used (customer or admin).
  const login = async (email, password, role) => {
    const res = await http.post("/auth/login", { email, password, role });
    store(res.token, res.user);
    return res.user;
  };
  const register = async (form) => {
    const res = await http.post("/auth/register", form);
    store(res.token, res.user);
    return res;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}
