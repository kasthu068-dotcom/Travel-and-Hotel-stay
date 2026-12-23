import { useState } from "react";
import api, { errMsg, http } from "../../services/api";
import { useFetch } from "../../utils/hooks";
import { useToast } from "../../context/ToastContext";
import { fmtDate, money } from "../../utils/format";
import { Alert, Empty, Loader, Pagination, StatCard, StatusBadge } from "../../components/ui";
import { IconDownload } from "../../components/Icons";

const PAGE_SIZE = 12;

export default function AdminReports() {
  const toast = useToast();
  const [flt, setFlt] = useState({ from: "", to: "", hotel_id: "", status: "" });
  const [applied, setApplied] = useState(flt);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState("");
  const hotels = useFetch(() => http.get("/admin/hotels"), []);
  const { data, loading, error } = useFetch(() => http.get("/admin/reports/bookings", Object.fromEntries(Object.entries(applied).filter(([, v]) => v))), [JSON.stringify(applied)]);
  const set = (k) => (e) => setFlt((p) => ({ ...p, [k]: e.target.value }));

  const downloadExport = async (format) => {
    if (applied.from && applied.to && applied.from > applied.to) {
      return toast?.error("'From' date cannot be after 'To' date.");
    }
    setExporting(format);
    try {
      const params = { ...Object.fromEntries(Object.entries(applied).filter(([, v]) => v)), format };
      const res = await api.get("/admin/reports/export", { params, responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = Object.assign(document.createElement("a"), { href: url, download: `travelstay-report.${format}` });
      a.click();
      URL.revokeObjectURL(url);
      toast?.success(`Exported ${format.toUpperCase()} report.`);
    } catch (ex) {
      let msg = errMsg(ex);
      if (ex.response?.data instanceof Blob) {
        try {
          const parsed = JSON.parse(await ex.response.data.text());
          if (parsed?.message) msg = parsed.message;
        } catch {
          // keep default message
        }
      }
      toast?.error(msg);
    } finally {
      setExporting("");
    }
  };

  const rows = data?.bookings || [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports & exports</h1>
          <p className="muted">Bookings by check-in date range, hotel, and status. Revenue counts Confirmed and Completed bookings.</p>
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm" disabled={!rows.length || !!exporting} onClick={() => downloadExport("csv")}>
            <IconDownload size={15} /> {exporting === "csv" ? "Exporting…" : "CSV"}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={!rows.length || !!exporting} onClick={() => downloadExport("xlsx")}>
            <IconDownload size={15} /> {exporting === "xlsx" ? "Exporting…" : "Excel (.xlsx)"}
          </button>
          <button className="btn btn-sm" disabled={!rows.length || !!exporting} onClick={() => downloadExport("pdf")}>
            <IconDownload size={15} /> {exporting === "pdf" ? "Exporting…" : "PDF"}
          </button>
        </div>
      </div>

      <form className="filters" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(flt); }}>
        <div className="field"><label htmlFor="rf">From</label><input id="rf" type="date" value={flt.from} onChange={set("from")} /></div>
        <div className="field"><label htmlFor="rt">To</label><input id="rt" type="date" value={flt.to} onChange={set("to")} /></div>
        <div className="field"><label htmlFor="rh">Hotel</label>
          <select id="rh" value={flt.hotel_id} onChange={set("hotel_id")}><option value="">All hotels</option>{hotels.data?.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}</select></div>
        <div className="field"><label htmlFor="rs">Status</label>
          <select id="rs" value={flt.status} onChange={set("status")}><option value="">All</option>{["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => <option key={s}>{s}</option>)}</select></div>
        <button type="submit" className="btn">Run report</button>
        <button type="button" className="btn btn-ghost" onClick={() => { const e = { from: "", to: "", hotel_id: "", status: "" }; setFlt(e); setApplied(e); setPage(1); }}>Clear</button>
      </form>

      {loading && <Loader />}
      <Alert>{error}</Alert>
      {data && (
        <>
          <div className="grid grid-3" style={{ marginBottom: "1rem" }}>
            <StatCard label="Bookings in report" value={data.summary.total_bookings} />
            <StatCard label="Revenue-earning bookings" value={data.summary.earning_bookings} />
            <StatCard label="Revenue" value={money(data.summary.revenue)} tone="accent" />
          </div>
          {rows.length === 0 ? <Empty title="No bookings in this range">Widen the date range or clear a filter.</Empty> : (
            <>
              <div className="table-wrap"><table>
                <thead><tr><th>Reference</th><th>Customer</th><th>Hotel</th><th>Dates</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {slice.map((b) => (
                    <tr key={b._id}><td>{b.reference}</td><td>{b.customer_name}</td><td>{b.hotel_name} · {b.room_number}</td>
                      <td className="nowrap">{fmtDate(b.check_in)} to {fmtDate(b.check_out)}</td><td>{money(b.total_amount)}</td><td><StatusBadge status={b.status} /></td></tr>
                  ))}
                </tbody></table></div>
              <Pagination page={safePage} pages={pages} total={rows.length} onPage={setPage} />
            </>
          )}
        </>
      )}
    </>
  );
}
