export const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
export const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const today = () => iso(new Date());
export const addDays = (s, n) => {
  const d = new Date(s + "T00:00:00");
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const nightsBetween = (a, b) => (a && b ? Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000) : 0);
export const fmtDate = (s) =>
  s ? new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
export const isUpcoming = (b) => ["Pending", "Confirmed"].includes(b.status) && b.check_out > today();
export const canCancel = (b) => ["Pending", "Confirmed"].includes(b.status) && today() < b.check_in;
const BACKEND = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");
export const imgUrl = (src) => (src && src.startsWith("/uploads/") ? `${BACKEND}${src}` : src);
