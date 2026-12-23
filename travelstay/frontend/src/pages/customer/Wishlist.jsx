import { useState } from "react";
import { Link } from "react-router-dom";
import { errMsg, http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { money } from "../../utils/format";
import { Alert, Empty, HotelImage, Loader } from "../../components/ui";
import { IconHeart } from "../../components/Icons";

export default function Wishlist() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => http.get("/wishlist"), []);
  const [busyId, setBusyId] = useState(null);

  const remove = async (h) => {
    setBusyId(h._id);
    try {
      await http.del(`/wishlist/${h._id}`);
      toast?.success(`Removed ${h.name} from saved hotels.`);
      reload();
    } catch (e) {
      toast?.error(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Saved hotels</h1>
          <p className="muted">Your wishlist and favourite stays.</p>
        </div>
        <Link className="btn" to="/search">Explore hotels</Link>
      </div>

      {loading && <Loader />}
      <Alert>{error}</Alert>
      {!loading && !error && data?.length === 0 && (
        <Empty title="No saved hotels yet">
          Tap the heart icon on any hotel while searching to save it here.
        </Empty>
      )}
      {!loading && !error && data?.length > 0 && (
        <div className="grid grid-3">
          {data.map((h) => (
            <article className="card hotel-card" key={h._id}>
              <HotelImage className="thumb" src={h.images?.[0]} alt={h.name} />
              <div className="body">
                <h3>{h.name}</h3>
                <div className="muted small">{h.city} · {h.category}</div>
                {h.avg_rating > 0 && (
                  <div className="small muted">{"★".repeat(Math.round(h.avg_rating))} {h.avg_rating} ({h.review_count})</div>
                )}
                <div className="chips">{h.facilities?.slice(0, 4).map((f) => <span className="chip" key={f}>{f}</span>)}</div>
                <div className="muted small">{h.available_rooms} available room{h.available_rooms !== 1 ? "s" : ""}</div>
                <div className="price">{h.from_price > 0 ? <>from <b>{money(h.from_price)}</b> / night</> : <span className="muted small">Check hotel for pricing</span>}</div>
                <div className="row" style={{ marginTop: ".4rem" }}>
                  <Link className="btn btn-sm" style={{ flex: 1 }} to={`/hotels/${h._id}`}>View rooms</Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busyId === h._id}
                    onClick={() => remove(h)}
                    title="Remove from saved hotels"
                  >
                    <IconHeart size={15} filled style={{ color: "var(--danger)" }} /> Remove
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
