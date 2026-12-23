import { useState } from "react";
import { money } from "../utils/format";

export function RevenueBarChart({ data = [] }) {
  const [hover, setHover] = useState(null);
  if (!data.length) return <p className="muted small">No monthly revenue data yet.</p>;
  const max = Math.max(...data.map((d) => d.revenue || 0), 1);
  const w = 520;
  const h = 190;
  const padL = 16;
  const padB = 28;
  const plotH = h - padB - 20;
  const colW = (w - padL * 2) / data.length;

  return (
    <div>
      <svg className="chart-svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Monthly revenue chart">
        {data.map((d, i) => {
          const barH = Math.max(4, (d.revenue / max) * plotH);
          const x = padL + i * colW + colW * 0.18;
          const bw = colW * 0.64;
          const y = 16 + (plotH - barH);
          const active = hover === i;
          return (
            <g key={d.month} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "pointer" }}>
              <rect x={x} y={y} width={bw} height={barH} rx="6" fill={active ? "#f0a202" : "#0e7c86"} />
              <text x={x + bw / 2} y={h - 8} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.75">{d.month}</text>
              {active && (
                <text x={x + bw / 2} y={Math.max(12, y - 5)} textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">
                  {money(d.revenue)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="muted small">
        {hover !== null ? `${data[hover].month}: ${money(data[hover].revenue)} (${data[hover].bookings} bookings)` : "Hover a bar to inspect monthly revenue."}
      </div>
    </div>
  );
}

export function HorizontalBars({ items = [], valueKey = "bookings", labelKey = "hotel", formatValue = (v) => v }) {
  if (!items.length) return <p className="muted small">No data available yet.</p>;
  const max = Math.max(...items.map((x) => x[valueKey] || 0), 1);
  return (
    <div>
      {items.map((item) => {
        const val = item[valueKey] || 0;
        const pct = Math.round((val / max) * 100);
        return (
          <div className="bar-row" key={item[labelKey]}>
            <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item[labelKey]}>
              {item[labelKey]}
            </span>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${Math.max(pct, val > 0 ? 4 : 0)}%` }} />
            </div>
            <b className="small nowrap">{formatValue(val)}</b>
          </div>
        );
      })}
    </div>
  );
}
