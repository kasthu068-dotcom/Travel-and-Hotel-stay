import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { errMsg, http } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useFetch } from "../utils/hooks";
import { addDays, money, today } from "../utils/format";
import { Alert, Empty, HotelImage, Loader, Pagination } from "../components/ui";
import { IconHeart } from "../components/Icons";

const CATEGORIES = ["", "Budget", "Standard", "Premium", "Luxury"];
const SORTS = [
  ["name_asc", "Name (A–Z)"],
  ["price_asc", "Price: Low to High"],
  ["price_desc", "Price: High to Low"],
  ["rating_desc", "Top Rated"],
];

function Stars({ avg, count }) {
  if (!avg) return null;
  return (
    <span className="small muted" title={`${avg} / 5 from ${count} review${count !== 1 ? "s" : ""}`}>
      {"★".repeat(Math.round(avg))}{"☆".repeat(5 - Math.round(avg))} {avg} ({count})
    </span>
  );
}

export default function Search() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [savedIds, setSavedIds] = useState(new Set());
  const [form, setForm] = useState({
    city: params.get("city") || "", check_in: params.get("check_in") || "",
    check_out: params.get("check_out") || "", guests: params.get("guests") || "1",
    category: params.get("category") || "", min_price: params.get("min_price") || "",
    max_price: params.get("max_price") || "", facility: params.get("facility") || "",
    sort: params.get("sort") || "name_asc",
  });
  const [formError, setFormError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    setForm({
      city: params.get("city") || "", check_in: params.get("check_in") || "",
      check_out: params.get("check_out") || "", guests: params.get("guests") || "1",
      category: params.get("category") || "", min_price: params.get("min_price") || "",
      max_price: params.get("max_price") || "", facility: params.get("facility") || "",
      sort: params.get("sort") || "name_asc",
    });
  }, [params]);

  const query = { ...Object.fromEntries(params.entries()), paginated: "1", limit: "6" };
  const { data: res, loading, error } = useFetch(() => http.get("/hotels/search", query), [params.toString()]);
  const hotels = Array.isArray(res) ? res : res?.items;
  const meta = Array.isArray(res) ? null : res;

  useEffect(() => {
    if (user?.role === "customer") {
      http.get("/wishlist").then((list) => setSavedIds(new Set(list.map((h) => h._id)))).catch(() => {});
    } else {
      setSavedIds(new Set());
    }
  }, [user]);

  const toggleFav = async (hotelId) => {
    if (!user) {
      toast?.info("Please log in as a customer to save hotels.");
      return nav("/login");
    }
    if (user.role !== "customer") return toast?.info("Switch to a customer account to save favourites.");
    try {
      const r = await http.post(`/wishlist/${hotelId}`, {});
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (r.saved) next.add(hotelId);
        else next.delete(hotelId);
        return next;
      });
      toast?.success(r.saved ? "Saved to wishlist." : "Removed from wishlist.");
    } catch (e) {
      toast?.error(errMsg(e));
    }
  };

  const submit = (e) => {
    e.preventDefault();
    setFormError("");
    if (!!form.check_in !== !!form.check_out) return setFormError("Choose both check-in and check-out dates.");
    if (form.check_in && form.check_out <= form.check_in) return setFormError("Check-out must be after check-in.");
    if (form.min_price && form.max_price && Number(form.min_price) > Number(form.max_price))
      return setFormError("Min price cannot exceed max price.");
    const next = {};
    Object.entries(form).forEach(([k, v]) => v && (next[k] = v));
    setParams(next);
  };

  const setPage = (p) => {
    const next = Object.fromEntries(params.entries());
    next.page = String(p);
    setParams(next);
  };

  const carry = new URLSearchParams();
  ["check_in", "check_out", "guests"].forEach((k) => params.get(k) && carry.set(k, params.get(k)));
  const searched = params.get("city") || params.get("check_in") || params.get("category") || params.get("min_price") || params.get("max_price") || params.get("facility");

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Find a room that fits your dates</h1>
          <p>Compare hotels, prices and availability for your destination, then book in a few steps.</p>
        </div>
      </section>
      <div className="container">
        <form className="searchbar" onSubmit={submit}>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="city">Destination city</label>
            <input id="city" placeholder="e.g. Munnar" value={form.city} onChange={set("city")} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="ci">Check-in</label>
            <input id="ci" type="date" min={today()} value={form.check_in} onChange={set("check_in")} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="co">Check-out</label>
            <input id="co" type="date" min={form.check_in ? addDays(form.check_in, 1) : today()} value={form.check_out} onChange={set("check_out")} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="g">Guests</label>
            <input id="g" type="number" min="1" max="10" value={form.guests} onChange={set("guests")} />
          </div>
          <button className="btn" type="submit">Search</button>
        </form>

        {/* Secondary filters */}
        <div className="filters" style={{ marginTop: ".85rem" }}>
          <div className="field" style={{ margin: 0, minWidth: 130 }}>
            <label htmlFor="cat">Category</label>
            <select id="cat" value={form.category} onChange={set("category")}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c || "All categories"}</option>)}
            </select>
          </div>
          <div className="field" style={{ margin: 0, minWidth: 110 }}>
            <label htmlFor="mnp">Min price (₹)</label>
            <input id="mnp" type="number" min="0" placeholder="0" value={form.min_price} onChange={set("min_price")} />
          </div>
          <div className="field" style={{ margin: 0, minWidth: 110 }}>
            <label htmlFor="mxp">Max price (₹)</label>
            <input id="mxp" type="number" min="0" placeholder="Any" value={form.max_price} onChange={set("max_price")} />
          </div>
          <div className="field" style={{ margin: 0, minWidth: 130 }}>
            <label htmlFor="fac">Facility</label>
            <input id="fac" placeholder="WiFi, Pool…" value={form.facility} onChange={set("facility")} />
          </div>
          <div className="field" style={{ margin: 0, minWidth: 150 }}>
            <label htmlFor="srt">Sort by</label>
            <select id="srt" value={form.sort} onChange={set("sort")}>
              {SORTS.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
            </select>
          </div>
          <button className="btn btn-sm" type="button" onClick={submit}>Apply</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
            setFormError("");
            const reset = { ...form, category: "", min_price: "", max_price: "", facility: "", sort: "name_asc" };
            setForm(reset);
            const next = {};
            Object.entries(reset).forEach(([k, v]) => v && k !== "sort" && (next[k] = v));
            setParams(next);
          }}>Clear filters</button>
        </div>

        {formError && <div style={{ marginTop: ".6rem" }}><Alert>{formError}</Alert></div>}

        <section className="section">
          <div className="row" style={{ marginBottom: "1rem" }}>
            <h2 style={{ margin: 0 }}>{searched ? "Available hotels" : "Hotels to stay in"}</h2>
            {meta && <span className="muted small">({meta.total} found)</span>}
          </div>
          {loading && <Loader label="Looking for rooms…" />}
          <Alert>{error}</Alert>
          {!loading && !error && hotels?.length === 0 && (
            <Empty title="No hotels match">Try different dates, a nearby city, or fewer filters.</Empty>
          )}
          <div className="grid grid-3">
            {hotels?.map((h) => (
              <article className="card hotel-card" key={h._id}>
                <HotelImage className="thumb" src={h.images?.[0]} alt={h.name} />
                <div className="body">
                  <h3>{h.name}</h3>
                  <div className="muted small">{h.city} · {h.category}</div>
                  <Stars avg={h.avg_rating} count={h.review_count} />
                  <div className="chips">{h.facilities?.slice(0, 4).map((f) => <span className="chip" key={f}>{f}</span>)}</div>
                  <div className="muted small">{h.available_rooms} room{h.available_rooms > 1 ? "s" : ""} available</div>
                  <div className="price">from <b>{money(h.from_price)}</b> / night</div>
                  <div className="row" style={{ marginTop: ".35rem" }}>
                    <Link className="btn btn-sm" style={{ flex: 1 }} to={`/hotels/${h._id}?${carry}`}>View rooms</Link>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => toggleFav(h._id)}
                      aria-label={savedIds.has(h._id) ? "Remove from saved hotels" : "Save hotel"}
                      title={savedIds.has(h._id) ? "Remove from saved hotels" : "Save hotel"}
                      style={savedIds.has(h._id) ? { color: "var(--danger)", borderColor: "var(--danger)" } : undefined}
                    >
                      <IconHeart size={17} filled={savedIds.has(h._id)} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {meta && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onPage={setPage} />}
        </section>
      </div>
    </>
  );
}
