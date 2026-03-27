import React, { useState, useRef, useCallback } from "react";
import {
  PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// Page display dimensions — matches A4 at 96dpi
const PAGE_W = 794;
const PAGE_H = 626; // 1211/1536 * 794

// The white content area starts after the green photo strip
// Based on the background images, green strip ends ~36% from left
const WHITE_X = 287;       // px from left where white area starts
const WHITE_W = PAGE_W - WHITE_X - 2;  // width of white area
const WHITE_Y = 6;         // small top margin
const WHITE_H = PAGE_H - WHITE_Y - 58; // leave footer space

// Chart layout within the white area
// Top section: 0 → ~48% of WHITE_H
const TOP_H = Math.round(WHITE_H * 0.48);
// Bottom section: TOP_H → WHITE_H
const BOT_H = WHITE_H - TOP_H;

// Pie1 column: left 43% of white area
const PIE1_W = Math.round(WHITE_W * 0.43);
// Audience column: rest
const AUD_W = WHITE_W - PIE1_W;

// Bar chart: left 55% of white area
const BAR_W = Math.round(WHITE_W * 0.55);
// Pie2: rest
const PIE2_W = WHITE_W - BAR_W;

const PIE_COLORS_1 = ["#2d6a4f", "#52b788", "#95d5b2", "#1b4332"];
const PIE_COLORS_2 = [
  "#1b4332","#2d6a4f","#40916c","#52b788","#74c69d","#95d5b2",
  "#b7e4c7","#d8f3dc","#081c15","#6b9e85","#4a7c6a","#a0c4af","#c8e6d4"
];
const BAR_COLORS = ["#2d6a4f","#40916c","#52b788","#1b4332","#74c69d","#95d5b2","#4a7c6a","#6b9e85"];

type PieEntry = { name: string; value: number };
type BarEntry = { name: string; value: number };

function EditableSpan({ value, onChange, style }: { value: string; onChange: (v: string) => void; style?: React.CSSProperties }) {
  return (
    <span
      contentEditable
      suppressContentEditableWarning
      onBlur={e => onChange(e.currentTarget.innerText)}
      style={{ outline: "none", cursor: "text", borderBottom: "1px dashed rgba(0,0,0,0.15)", ...style }}
      dangerouslySetInnerHTML={{ __html: value }}
    />
  );
}

const RADIAN = Math.PI / 180;
function PieLabel({ cx, cy, midAngle, outerRadius, value }: any) {
  const r = outerRadius + 14;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#1b4332" textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight="bold">
      {value}%
    </text>
  );
}

function BarLabel(props: any) {
  const { x, y, width, value } = props;
  return <text x={x + width / 2} y={y - 3} fill="#1b4332" textAnchor="middle" fontSize={8} fontWeight="bold">{value}</text>;
}

export default function Editor() {
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  // ─── Page 1 text ───
  const [p1SizeTitle, setP1SizeTitle] = useState("READERSHIP BY COMPANY SIZE");
  const [p1AudTitle, setP1AudTitle] = useState("ELDERCARE OUTLOOK AUDIENCE");
  const [bullets, setBullets] = useState([
    "Print Circulation: 75,000",
    "Digital Circulation: 150,000",
    "Unique Visitors to the site: 250,000 per month",
    "Pageviews to the site: 395,000 per month",
    "Weekly Newsletter subscribers: 85,000",
  ]);
  const setBullet = (i: number, v: string) => setBullets(prev => prev.map((b, idx) => idx === i ? v : b));
  const [p1Blurb, setP1Blurb] = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p1BarTitle, setP1BarTitle] = useState("READERSHIP BY INDUSTRY");
  const [p1PieTitleLabel, setP1PieTitleLabel] = useState("READERSHIP BY TITLE");
  const [p1Footer, setP1Footer] = useState("www.environmentalbusinessoutlook.com");

  // ─── Page 2 text ───
  const [p2SizeTitle, setP2SizeTitle] = useState("READERSHIP BY COMPANY SIZE");
  const [p2AudTitle, setP2AudTitle] = useState("ELDERCARE OUTLOOK AUDIENCE");
  const [p2Bullets, setP2Bullets] = useState([
    "Print Circulation: 75,000",
    "Digital Circulation: 150,000",
    "Unique Visitors to the site: 250,000 per month",
    "Pageviews to the site: 395,000 per month",
    "Weekly Newsletter subscribers: 85,000",
  ]);
  const setP2Bullet = (i: number, v: string) => setP2Bullets(prev => prev.map((b, idx) => idx === i ? v : b));
  const [p2Blurb, setP2Blurb] = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p2BarTitle, setP2BarTitle] = useState("READERSHIP BY INDUSTRY");
  const [p2PieTitleLabel, setP2PieTitleLabel] = useState("READERSHIP BY TITLE");
  const [p2Footer, setP2Footer] = useState("www.environmentalbusinessoutlook.com");

  // ─── Chart data (shared across both pages) ───
  const [pieData1, setPieData1] = useState<PieEntry[]>([
    { name: "Less than 500 employees", value: 20 },
    { name: "> 500 employees", value: 20 },
    { name: "1000–10,000 employees", value: 25 },
    { name: "10,000+ employees", value: 35 },
  ]);
  const [barData, setBarData] = useState<BarEntry[]>([
    { name: "Manufacturing", value: 22 },
    { name: "Retail", value: 18 },
    { name: "Logistics", value: 15 },
    { name: "Fintech", value: 20 },
    { name: "Banking", value: 12 },
    { name: "Insurance", value: 9 },
    { name: "Automotive", value: 14 },
    { name: "Utilities", value: 11 },
  ]);
  const [pieData2, setPieData2] = useState<PieEntry[]>([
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
    { name: "Wealth Mgmt Teams", value: 8 },
    { name: "Fund Managers", value: 4 },
    { name: "Venture Capitalists", value: 3 },
  ]);

  const updPie1 = (i: number, f: "name"|"value", v: string) =>
    setPieData1(p => p.map((d, idx) => idx === i ? { ...d, [f]: f === "value" ? parseFloat(v)||0 : v } : d));
  const updBar = (i: number, f: "name"|"value", v: string) =>
    setBarData(p => p.map((d, idx) => idx === i ? { ...d, [f]: f === "value" ? parseFloat(v)||0 : v } : d));
  const updPie2 = (i: number, f: "name"|"value", v: string) =>
    setPieData2(p => p.map((d, idx) => idx === i ? { ...d, [f]: f === "value" ? parseFloat(v)||0 : v } : d));

  const downloadPDF = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setDownloading(true);
    try {
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [PAGE_W * 0.75, PAGE_H * 0.75] });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();

      for (const [ref, isFirst] of [[page1Ref, true], [page2Ref, false]] as [React.RefObject<HTMLDivElement>, boolean][]) {
        if (!isFirst) pdf.addPage();
        const c = await html2canvas(ref.current!, { scale: 2, useCORS: true, backgroundColor: "#ffffff", allowTaint: true });
        const img = c.toDataURL("image/jpeg", 0.95);
        pdf.addImage(img, "JPEG", 0, 0, pdfW, pdfH);
      }
      pdf.save("business-outlook-report.pdf");
    } finally {
      setDownloading(false);
    }
  }, []);

  const pie1Cx = Math.round(PIE1_W * 0.5);
  const pie1Cy = Math.round((TOP_H - 40) * 0.5);
  const pie1R = Math.min(pie1Cx - 20, pie1Cy - 10, 75);

  const pie2Cx = Math.round(PIE2_W * 0.5);
  const pie2Cy = Math.round((BOT_H - 10) * 0.5);
  const pie2R = Math.min(pie2Cx - 20, pie2Cy - 20, 68);

  function renderPage(
    ref: React.RefObject<HTMLDivElement>,
    bgSrc: string,
    sizeTitle: string, setSizeTitle: (v: string) => void,
    audTitle: string, setAudTitle: (v: string) => void,
    bul: string[], setBul: (i: number, v: string) => void,
    blurb: string, setBlurb: (v: string) => void,
    barTitle: string, setBarTitle: (v: string) => void,
    pieTitleLabel: string, setPieTitleLabel: (v: string) => void,
    footer: string, setFooter: (v: string) => void,
  ) {
    return (
      <div
        ref={ref}
        style={{
          position: "relative",
          width: PAGE_W,
          height: PAGE_H,
          overflow: "hidden",
          boxShadow: "0 6px 32px rgba(0,0,0,0.22)",
          margin: "0 auto",
          fontFamily: "Arial, Helvetica, sans-serif",
          background: "#fff",
          flexShrink: 0,
        }}
      >
        {/* PDF background image */}
        <img
          src={`${import.meta.env.BASE_URL}${bgSrc.replace(/^\//, "")}`}
          alt=""
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }}
          crossOrigin="anonymous"
        />

        {/* ── White content overlay ── */}
        <div style={{ position: "absolute", left: WHITE_X, top: WHITE_Y, width: WHITE_W, height: WHITE_H }}>

          {/* Title banner */}
          <div style={{
            background: "rgba(27,67,50,0.88)",
            padding: "5px 10px",
            marginBottom: 4,
          }}>
            <EditableSpan
              value={sizeTitle}
              onChange={setSizeTitle}
              style={{ color: "white", fontSize: 12, fontWeight: 800, letterSpacing: 1.5, display: "block" }}
            />
          </div>

          {/* ── TOP ROW ── */}
          <div style={{ display: "flex", height: TOP_H - 30 }}>
            {/* Left: Company size pie */}
            <div style={{ width: PIE1_W, flexShrink: 0, position: "relative" }}>
              <div style={{ filter: "drop-shadow(3px 6px 4px rgba(0,0,0,0.28))" }}>
                <PieChart width={PIE1_W} height={TOP_H - 30}>
                  <Pie
                    data={pieData1}
                    cx={pie1Cx}
                    cy={pie1Cy}
                    outerRadius={pie1R}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={1}
                    dataKey="value"
                    labelLine={false}
                    label={PieLabel}
                  >
                    {pieData1.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS_1[i % PIE_COLORS_1.length]} stroke="white" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => `${v}%`} />
                </PieChart>
              </div>
              {/* Legend */}
              <div style={{ padding: "0 6px" }}>
                {pieData1.map((d, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 3 }}>
                    <div style={{ width: 10, height: 10, background: PIE_COLORS_1[i % PIE_COLORS_1.length], borderRadius: 2, flexShrink: 0 }} />
                    <EditableSpan value={d.name} onChange={v => updPie1(i, "name", v)} style={{ fontSize: 9, color: "#1b4332", flex: 1 }} />
                    <input type="number" value={d.value} onChange={e => updPie1(i, "value", e.target.value)}
                      className="no-print"
                      style={{ width: 32, fontSize: 9, border: "1px dashed #52b788", borderRadius: 2, padding: "0 2px", background: "#f0faf5", color: "#1b4332", fontWeight: 700 }}
                    />
                    <span style={{ fontSize: 9, color: "#1b4332" }}>%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Audience info */}
            <div style={{ flex: 1, paddingLeft: 8, paddingTop: 2 }}>
              <div style={{ background: "rgba(27,67,50,0.82)", padding: "5px 8px", marginBottom: 8 }}>
                <EditableSpan value={audTitle} onChange={setAudTitle}
                  style={{ color: "white", fontSize: 10.5, fontWeight: 700, display: "block" }} />
              </div>
              {bul.map((b, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 5, marginBottom: 5 }}>
                  <div style={{ width: 5, height: 5, background: "#40916c", borderRadius: "50%", marginTop: 4, flexShrink: 0 }} />
                  <EditableSpan value={b} onChange={v => setBul(i, v)} style={{ fontSize: 9.5, color: "#1b4332", lineHeight: 1.5 }} />
                </div>
              ))}
            </div>
          </div>

          {/* Blurb text */}
          <div style={{ padding: "3px 0 4px", borderTop: "1.5px solid rgba(27,67,50,0.25)", borderBottom: "1.5px solid rgba(27,67,50,0.25)", marginBottom: 4 }}>
            <EditableSpan value={blurb} onChange={setBlurb}
              style={{ fontSize: 8.5, color: "#1b4332", lineHeight: 1.5, fontStyle: "italic", display: "block" }} />
          </div>

          {/* ── BOTTOM ROW ── */}
          <div style={{ display: "flex", height: BOT_H - 15, gap: 6 }}>
            {/* Bar chart */}
            <div style={{ width: BAR_W, flexShrink: 0 }}>
              <div style={{ background: "rgba(27,67,50,0.82)", display: "inline-block", padding: "3px 8px", marginBottom: 3 }}>
                <EditableSpan value={barTitle} onChange={setBarTitle}
                  style={{ color: "white", fontSize: 9, fontWeight: 700 }} />
              </div>
              <BarChart width={BAR_W - 4} height={BOT_H - 40} data={barData} margin={{ top: 14, right: 4, bottom: 20, left: -22 }}>
                <defs>
                  <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#52b788" />
                    <stop offset="100%" stopColor="#1b4332" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#d0ead8" />
                <XAxis dataKey="name" tick={{ fontSize: 7.5, fill: "#1b4332" }} angle={-30} textAnchor="end" height={36} />
                <YAxis tick={{ fontSize: 7.5, fill: "#1b4332" }} />
                <Tooltip />
                <Bar dataKey="value" fill="url(#barG)" radius={[3,3,0,0]} label={<BarLabel />}>
                  {barData.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
              {/* Bar data inputs */}
              <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 2 }}>
                {barData.map((d, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 2, background: "#f0faf5", borderRadius: 3, padding: "1px 4px", border: "1px dashed #74c69d" }}>
                    <span style={{ fontSize: 7.5, color: "#1b4332", maxWidth: 52, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                    <input type="number" value={d.value} onChange={e => updBar(i, "value", e.target.value)}
                      style={{ width: 28, fontSize: 8, border: "none", background: "transparent", color: "#1b4332", fontWeight: 700 }} />
                  </div>
                ))}
              </div>
            </div>

            {/* Title pie chart */}
            <div style={{ flex: 1 }}>
              <div style={{ textAlign: "right" }}>
                <div style={{ background: "rgba(27,67,50,0.82)", display: "inline-block", padding: "3px 8px", marginBottom: 3 }}>
                  <EditableSpan value={pieTitleLabel} onChange={setPieTitleLabel}
                    style={{ color: "white", fontSize: 9, fontWeight: 700 }} />
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 3 }}>
                <div style={{ position: "relative", filter: "drop-shadow(2px 4px 3px rgba(0,0,0,0.24))" }}>
                  <PieChart width={PIE2_W - 85} height={BOT_H - 30}>
                    <Pie
                      data={pieData2}
                      cx="50%"
                      cy="45%"
                      outerRadius={pie2R}
                      startAngle={90}
                      endAngle={-270}
                      paddingAngle={0.5}
                      dataKey="value"
                      labelLine={false}
                    >
                      {pieData2.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS_2[i % PIE_COLORS_2.length]} stroke="white" strokeWidth={1.5} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any, name: any) => [`${v}%`, name]} />
                  </PieChart>
                </div>
                {/* Legend + value inputs */}
                <div style={{ flex: 1, paddingTop: 4 }}>
                  {pieData2.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 3, marginBottom: 2 }}>
                      <div style={{ width: 8, height: 8, background: PIE_COLORS_2[i % PIE_COLORS_2.length], borderRadius: 1, flexShrink: 0 }} />
                      <span style={{ fontSize: 7.5, color: "#1b4332", flex: 1, lineHeight: 1.2 }}>{d.name}</span>
                      <input type="number" value={d.value} onChange={e => updPie2(i, "value", e.target.value)}
                        className="no-print"
                        style={{ width: 24, fontSize: 7.5, border: "1px dashed #74c69d", borderRadius: 2, padding: "0 1px", background: "#f0faf5", color: "#1b4332", fontWeight: 700 }}
                      />
                      <span style={{ fontSize: 7.5, color: "#1b4332" }}>%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer text overlay */}
        <div style={{ position: "absolute", bottom: 8, left: WHITE_X + 4, right: 8 }}>
          <EditableSpan value={footer} onChange={setFooter}
            style={{ fontSize: 9, color: "#1b4332", fontWeight: 600 }} />
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: "#e5e7eb", minHeight: "100vh", padding: "28px 0" }}>
      {/* Toolbar */}
      <div className="no-print" style={{ maxWidth: PAGE_W, margin: "0 auto 18px auto", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "#1b4332", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 11, color: "#6b7280", margin: "3px 0 0" }}>Click any text to edit · Update chart values with the number inputs</p>
        </div>
        <button
          onClick={downloadPDF}
          disabled={downloading}
          style={{
            background: downloading ? "#94a3b8" : "#1b4332",
            color: "white", border: "none", borderRadius: 8,
            padding: "9px 22px", fontWeight: 600, fontSize: 13,
            cursor: downloading ? "not-allowed" : "pointer",
            boxShadow: "0 2px 8px rgba(27,67,50,0.35)"
          }}
        >
          {downloading ? "Generating…" : "⬇ Download PDF"}
        </button>
      </div>

      {/* Page 1 */}
      {renderPage(
        page1Ref, "page1.png",
        p1SizeTitle, setP1SizeTitle,
        p1AudTitle, setP1AudTitle,
        bullets, setBullet,
        p1Blurb, setP1Blurb,
        p1BarTitle, setP1BarTitle,
        p1PieTitleLabel, setP1PieTitleLabel,
        p1Footer, setP1Footer,
      )}

      <div style={{ height: 32 }} />

      {/* Page 2 */}
      {renderPage(
        page2Ref, "page2.png",
        p2SizeTitle, setP2SizeTitle,
        p2AudTitle, setP2AudTitle,
        p2Bullets, setP2Bullet,
        p2Blurb, setP2Blurb,
        p2BarTitle, setP2BarTitle,
        p2PieTitleLabel, setP2PieTitleLabel,
        p2Footer, setP2Footer,
      )}

      <div style={{ height: 32 }} />
    </div>
  );
}
