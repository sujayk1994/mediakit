import React, { useState, useRef, useCallback } from "react";
import { PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// A4 landscape-ish display size matching the PDF background images (1536×1211 → 794×626)
const PAGE_W = 794;
const PAGE_H = 626;

// White content zone (right side of each page, after the green photo strip)
const WX = 285;          // where white area starts (px from left)
const WW = PAGE_W - WX - 4;  // white area width  ≈ 505px
const WY = 10;           // top padding inside white area
const WH = PAGE_H - WY - 55; // height of content (55px footer)

// Distinct colors matching the original PDF's dark navy/blue palette
const PIE1_COLORS = ["#1a3a6e", "#4a7ab5", "#8ab0d8", "#2d5f9e"];
const PIE2_COLORS = [
  "#1a3a6e","#2d5f9e","#4a7ab5","#6b99cc","#8ab0d8","#aac6e2",
  "#c9ddf0","#3a5a90","#5472a8","#7494c0","#94b4d8","#b4d0ec","#d4ebff"
];
const BAR_COLORS = ["#1a3a6e","#2d5f9e","#4a7ab5","#1a3a6e","#4a7ab5","#8ab0d8","#2d5f9e","#6b99cc"];

type PieEntry = { name: string; value: number };
type BarEntry  = { name: string; value: number };

// ── Editable inline text ──────────────────────────────────────────────────────
function E({ v, set, style }: { v: string; set: (s: string) => void; style?: React.CSSProperties }) {
  return (
    <span
      contentEditable suppressContentEditableWarning
      onBlur={e => set(e.currentTarget.innerText)}
      style={{ outline: "none", cursor: "text", borderBottom: "1.5px dashed rgba(26,58,110,0.25)", minWidth: 4, ...style }}
      dangerouslySetInnerHTML={{ __html: v }}
    />
  );
}

// ── Pie label with percentage ─────────────────────────────────────────────────
const RADIAN = Math.PI / 180;
function PieLabel({ cx, cy, midAngle, outerRadius, value }: any) {
  const r = outerRadius + 18;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#1a3a6e" textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight="bold">
      {value}%
    </text>
  );
}

function BarTopLabel(props: any) {
  const { x, y, width, value } = props;
  return <text x={x + width / 2} y={y - 3} textAnchor="middle" fill="#1a3a6e" fontSize={8.5} fontWeight="bold">{value}</text>;
}

export default function Editor() {
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);

  // ── Page 1 text ──
  const [p1Title,  setP1Title]  = useState("READERSHIP BY COMPANY SIZE");
  const [p1AudH,   setP1AudH]   = useState("ELDERCARE OUTLOOK\nAUDIENCE");
  const [p1Buls,   setP1Buls]   = useState([
    "Print Circulation: 75,000",
    "Digital Circulation: 150,000",
    "Unique Visitors to the site: 250,000 per month",
    "Pageviews to the site: 395,000 per month",
    "Weekly Newsletter subscribers: 85,000",
  ]);
  const [p1Footer, setP1Footer] = useState("www.environmentalbusinessoutlook.com");

  // ── Page 2 text ──
  const [p2Title,       setP2Title]       = useState("READERSHIP BY INDUSTRY");
  const [p2TitleRight,  setP2TitleRight]  = useState("READERSHIP BY TITLE");
  const [p2Blurb,       setP2Blurb]       = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p2Footer,      setP2Footer]      = useState("www.environmentalbusinessoutlook.com");

  // ── Shared chart data ──
  const [pie1, setPie1] = useState<PieEntry[]>([
    { name: "Less than 500 employees", value: 20 },
    { name: "Greater than 500 employees", value: 20 },
    { name: "1000 - 10,000 employees", value: 25 },
    { name: "10,000 plus employees", value: 35 },
  ]);
  const [bars, setBars] = useState<BarEntry[]>([
    { name: "Manufacturing", value: 22 },
    { name: "Retail", value: 18 },
    { name: "Logistics", value: 15 },
    { name: "Fintech", value: 20 },
    { name: "Banking", value: 12 },
    { name: "Insurance", value: 9 },
    { name: "Automotive", value: 14 },
    { name: "Utilities", value: 11 },
  ]);
  const [pie2, setPie2] = useState<PieEntry[]>([
    { name: "CEOs", value: 12 },
    { name: "CFOs", value: 10 },
    { name: "CIOs & CTOs", value: 9 },
    { name: "CPA & Controllers", value: 8 },
    { name: "Accounting Teams", value: 7 },
    { name: "Finance Managers", value: 15 },
    { name: "Legal Teams", value: 5 },
    { name: "IT Managers", value: 8 },
    { name: "Treasurers", value: 4 },
    { name: "Investment Bankers", value: 7 },
    { name: "Wealth Management Teams", value: 8 },
    { name: "Fund Managers", value: 4 },
    { name: "Venture Capitalists", value: 3 },
  ]);

  const updP1 = (i: number, f: "name"|"value", v: string) =>
    setPie1(d => d.map((e, idx) => idx === i ? { ...e, [f]: f === "value" ? parseFloat(v)||0 : v } : e));
  const updBar = (i: number, v: string) =>
    setBars(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));
  const updP2 = (i: number, v: string) =>
    setPie2(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));

  // ── Download ──────────────────────────────────────────────────────────────
  const download = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setSaving(true);
    try {
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [PAGE_W * 0.75, PAGE_H * 0.75] });
      const W = pdf.internal.pageSize.getWidth();
      const H = pdf.internal.pageSize.getHeight();
      for (const [ref, first] of [[page1Ref, true], [page2Ref, false]] as any) {
        if (!first) pdf.addPage();
        const c = await html2canvas(ref.current, { scale: 2, useCORS: true, backgroundColor: "#fff", allowTaint: true });
        pdf.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, W, H);
      }
      pdf.save("business-outlook-report.pdf");
    } finally { setSaving(false); }
  }, []);

  // ── Dimensions for pie1 ──
  const p1PieW  = Math.round(WW * 0.52);   // left column
  const p1AudW  = WW - p1PieW;             // right column
  const p1PieCx = Math.round(p1PieW / 2);
  const p1PieCy = Math.round((WH * 0.52) / 2);
  const p1PieR  = Math.min(p1PieCx - 22, p1PieCy - 10, 95);
  const p1PieH  = Math.round(WH * 0.56);

  // ── Dimensions for page 2 ──
  const p2BarW  = Math.round(WW * 0.54);
  const p2Pie2W = WW - p2BarW;
  const p2PieCx = Math.round((p2Pie2W - 90) / 2);
  const p2PieCy = Math.round((WH * 0.62) / 2);
  const p2PieR  = Math.min(p2PieCx - 10, p2PieCy - 12, 72);
  const p2PieH  = Math.round(WH * 0.62);

  const base = import.meta.env.BASE_URL;

  return (
    <div style={{ background: "#e5e7eb", minHeight: "100vh", padding: "24px 0" }}>

      {/* ── Toolbar ── */}
      <div className="no-print" style={{ maxWidth: PAGE_W, margin: "0 auto 16px", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div>
          <h1 style={{ fontSize: 17, fontWeight: 700, color: "#1a3a6e", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 11, color: "#6b7280", margin: "2px 0 0" }}>Click any text to edit · Use number inputs to update chart values</p>
        </div>
        <button onClick={download} disabled={saving}
          style={{ background: saving ? "#94a3b8" : "#1a3a6e", color: "#fff", border: "none", borderRadius: 8, padding: "9px 22px", fontWeight: 700, fontSize: 13, cursor: saving ? "not-allowed" : "pointer", boxShadow: "0 2px 10px rgba(26,58,110,0.35)" }}>
          {saving ? "Generating…" : "⬇ Download PDF"}
        </button>
      </div>

      {/* ════════════════════════════════════════
          PAGE 1 — Company Size Pie + Audience
          ════════════════════════════════════════ */}
      <div ref={page1Ref} style={{ position: "relative", width: PAGE_W, height: PAGE_H, overflow: "hidden", boxShadow: "0 6px 28px rgba(0,0,0,0.2)", margin: "0 auto", background: "#fff", fontFamily: "Arial,Helvetica,sans-serif" }}>
        {/* Background */}
        <img src={`${base}page1.png`} alt="" crossOrigin="anonymous"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }} />

        {/* White content zone */}
        <div style={{ position: "absolute", left: WX, top: WY, width: WW, height: WH }}>

          {/* Title banner */}
          <div style={{ background: "rgba(26,58,110,0.88)", padding: "6px 12px", marginBottom: 8 }}>
            <E v={p1Title} set={setP1Title} style={{ color: "#fff", fontSize: 13, fontWeight: 800, letterSpacing: 1.5, display: "block" }} />
          </div>

          {/* Content row: pie left | audience right */}
          <div style={{ display: "flex", gap: 12 }}>

            {/* ── Pie chart (company size) ── */}
            <div style={{ width: p1PieW, flexShrink: 0 }}>
              <svg width={p1PieW} height={p1PieH} style={{ overflow: "visible", display: "block", filter: "drop-shadow(4px 8px 6px rgba(26,58,110,0.3))" }}>
                {pie1.reduce((acc, d, i) => {
                  const total = pie1.reduce((s, x) => s + x.value, 0);
                  const startAngle = acc.angle;
                  const sweep = (d.value / total) * 360;
                  const endAngle = startAngle + sweep;
                  const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
                  const cx = p1PieCx, cy = p1PieCy, r = p1PieR;
                  const x1 = cx + r * Math.cos(toRad(startAngle));
                  const y1 = cy + r * Math.sin(toRad(startAngle));
                  const x2 = cx + r * Math.cos(toRad(endAngle));
                  const y2 = cy + r * Math.sin(toRad(endAngle));
                  const large = sweep > 180 ? 1 : 0;
                  const mid = startAngle + sweep / 2;
                  const lx = cx + (r + 20) * Math.cos(toRad(mid));
                  const ly = cy + (r + 20) * Math.sin(toRad(mid));
                  acc.paths.push(
                    <g key={i}>
                      <path
                        d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
                        fill={PIE1_COLORS[i % PIE1_COLORS.length]}
                        stroke="#fff"
                        strokeWidth={2}
                      />
                      <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fill="#1a3a6e" fontSize={10} fontWeight="bold">
                        {d.value}%
                      </text>
                    </g>
                  );
                  acc.angle += sweep;
                  return acc;
                }, { angle: 0, paths: [] as React.ReactNode[] }).paths}
              </svg>

              {/* Legend + editable values */}
              <div style={{ paddingLeft: 8, marginTop: 4 }}>
                {pie1.map((d, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
                    <div style={{ width: 12, height: 12, background: PIE1_COLORS[i % PIE1_COLORS.length], borderRadius: 2, flexShrink: 0 }} />
                    <E v={d.name} set={v => updP1(i, "name", v)} style={{ fontSize: 10, color: "#1a3a6e", flex: 1 }} />
                    <input type="number" value={d.value} onChange={e => updP1(i, "value", e.target.value)}
                      className="no-print"
                      style={{ width: 34, fontSize: 10, border: "1px dashed #93c5fd", borderRadius: 3, padding: "0 3px", background: "#eff6ff", color: "#1a3a6e", fontWeight: 700 }} />
                    <span style={{ fontSize: 10, color: "#1a3a6e" }}>%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Audience text ── */}
            <div style={{ flex: 1, paddingTop: 2 }}>
              <div style={{ background: "rgba(26,58,110,0.85)", padding: "8px 10px", marginBottom: 12 }}>
                <E v={p1AudH} set={setP1AudH} style={{ color: "#fff", fontSize: 11, fontWeight: 800, whiteSpace: "pre-line", display: "block", lineHeight: 1.4 }} />
              </div>
              <div style={{ paddingLeft: 4 }}>
                {p1Buls.map((b, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 7, marginBottom: 10 }}>
                    <div style={{ width: 7, height: 7, background: "#1a3a6e", borderRadius: "50%", marginTop: 4, flexShrink: 0 }} />
                    <E v={b} set={v => setP1Buls(prev => prev.map((x, idx) => idx === i ? v : x))}
                      style={{ fontSize: 11, color: "#1a3a6e", lineHeight: 1.6 }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ position: "absolute", bottom: 10, left: WX + 4, right: 8 }}>
          <E v={p1Footer} set={setP1Footer} style={{ fontSize: 10, color: "#1a3a6e", fontWeight: 600 }} />
        </div>
      </div>

      <div style={{ height: 28 }} />

      {/* ════════════════════════════════════════
          PAGE 2 — Bar Chart + Title Pie
          ════════════════════════════════════════ */}
      <div ref={page2Ref} style={{ position: "relative", width: PAGE_W, height: PAGE_H, overflow: "hidden", boxShadow: "0 6px 28px rgba(0,0,0,0.2)", margin: "0 auto", background: "#fff", fontFamily: "Arial,Helvetica,sans-serif" }}>
        <img src={`${base}page2.png`} alt="" crossOrigin="anonymous"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }} />

        <div style={{ position: "absolute", left: WX, top: WY, width: WW, height: WH }}>

          {/* Blurb text */}
          <div style={{ border: "1px solid rgba(26,58,110,0.2)", borderRadius: 4, padding: "5px 10px", marginBottom: 8, background: "rgba(239,246,255,0.6)" }}>
            <E v={p2Blurb} set={setP2Blurb} style={{ fontSize: 9.5, color: "#1a3a6e", lineHeight: 1.6, fontStyle: "italic", display: "block" }} />
          </div>

          {/* Two-column layout */}
          <div style={{ display: "flex", gap: 8 }}>

            {/* ── Bar chart ── */}
            <div style={{ width: p2BarW, flexShrink: 0 }}>
              <div style={{ background: "rgba(26,58,110,0.86)", display: "inline-block", padding: "4px 10px", marginBottom: 4 }}>
                <E v={p2Title} set={setP2Title} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
              </div>
              <BarChart width={p2BarW - 4} height={WH - 75} data={bars} margin={{ top: 14, right: 4, bottom: 28, left: -18 }}>
                <defs>
                  <linearGradient id="bGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4a7ab5" />
                    <stop offset="100%" stopColor="#1a3a6e" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#dbeafe" />
                <XAxis dataKey="name" tick={{ fontSize: 8, fill: "#1a3a6e" }} angle={-30} textAnchor="end" height={40} />
                <YAxis tick={{ fontSize: 8, fill: "#1a3a6e" }} />
                <Tooltip />
                <Bar dataKey="value" fill="url(#bGrad)" radius={[3, 3, 0, 0]} label={<BarTopLabel />}>
                  {bars.map((_, i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
                </Bar>
              </BarChart>
              {/* Bar value inputs */}
              <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                {bars.map((d, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 2, background: "#eff6ff", borderRadius: 3, padding: "1px 5px", border: "1px dashed #93c5fd" }}>
                    <span style={{ fontSize: 8, color: "#1a3a6e", maxWidth: 54, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                    <input type="number" value={d.value} onChange={e => updBar(i, e.target.value)}
                      style={{ width: 28, fontSize: 8.5, border: "none", background: "transparent", color: "#1a3a6e", fontWeight: 700 }} />
                  </div>
                ))}
              </div>
            </div>

            {/* ── Title Pie ── */}
            <div style={{ flex: 1 }}>
              <div style={{ textAlign: "right", marginBottom: 4 }}>
                <div style={{ background: "rgba(26,58,110,0.86)", display: "inline-block", padding: "4px 10px" }}>
                  <E v={p2TitleRight} set={setP2TitleRight} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
                <div style={{ filter: "drop-shadow(2px 4px 3px rgba(26,58,110,0.24))" }}>
                  <svg width={p2Pie2W - 90} height={p2PieH} style={{ overflow: "visible", display: "block" }}>
                    {pie2.reduce((acc, d, i) => {
                      const total = pie2.reduce((s, x) => s + x.value, 0);
                      const startA = acc.angle;
                      const sweep = (d.value / total) * 360;
                      const endA = startA + sweep;
                      const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
                      const cx = p2PieCx, cy = p2PieCy, r = p2PieR;
                      const x1 = cx + r * Math.cos(toRad(startA));
                      const y1 = cy + r * Math.sin(toRad(startA));
                      const x2 = cx + r * Math.cos(toRad(endA));
                      const y2 = cy + r * Math.sin(toRad(endA));
                      const large = sweep > 180 ? 1 : 0;
                      acc.paths.push(
                        <path key={i}
                          d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
                          fill={PIE2_COLORS[i % PIE2_COLORS.length]}
                          stroke="#fff" strokeWidth={1.5}
                        />
                      );
                      acc.angle += sweep;
                      return acc;
                    }, { angle: 0, paths: [] as React.ReactNode[] }).paths}
                  </svg>
                </div>
                {/* Legend + value inputs */}
                <div style={{ flex: 1, paddingTop: 2 }}>
                  {pie2.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 3, marginBottom: 3 }}>
                      <div style={{ width: 9, height: 9, background: PIE2_COLORS[i % PIE2_COLORS.length], borderRadius: 1, flexShrink: 0 }} />
                      <span style={{ fontSize: 8.5, color: "#1a3a6e", flex: 1, lineHeight: 1.2 }}>{d.name}</span>
                      <input type="number" value={d.value} onChange={e => updP2(i, e.target.value)}
                        className="no-print"
                        style={{ width: 26, fontSize: 8.5, border: "1px dashed #93c5fd", borderRadius: 2, padding: "0 1px", background: "#eff6ff", color: "#1a3a6e", fontWeight: 700 }} />
                      <span style={{ fontSize: 8.5, color: "#1a3a6e" }}>%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ position: "absolute", bottom: 10, left: WX + 4, right: 8 }}>
          <E v={p2Footer} set={setP2Footer} style={{ fontSize: 10, color: "#1a3a6e", fontWeight: 600 }} />
        </div>
      </div>

      <div style={{ height: 28 }} />
    </div>
  );
}
