import React, { useState, useRef, useEffect, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const PAGE_W = 794;
const PAGE_H = 626;
const WX = 285;
const WW = PAGE_W - WX - 4;

const PIE1_COLORS = ["#1a3a6e", "#4a7ab5", "#8ab0d8", "#2d5f9e"];
const PIE2_COLORS = [
  "#1a3a6e","#2d5f9e","#4a7ab5","#6b99cc","#8ab0d8","#aac6e2",
  "#c9ddf0","#3a5a90","#5472a8","#7494c0","#94b4d8","#b4d0ec","#d4ebff",
];
const BAR_COLORS = ["#1a3a6e","#2d5f9e","#4a7ab5","#1a3a6e","#4a7ab5","#8ab0d8","#2d5f9e","#6b99cc"];

type PieEntry = { name: string; value: number };
type BarEntry  = { name: string; value: number };
type WS = { x: number; y: number; w: number; h: number; visible: boolean };

// ── Editable text ──────────────────────────────────────────────────────────────
function E({ v, set, style }: { v: string; set: (s: string) => void; style?: React.CSSProperties }) {
  return (
    <span
      contentEditable suppressContentEditableWarning
      onBlur={e => set(e.currentTarget.innerText)}
      style={{ outline: "none", cursor: "text", minWidth: 4, ...style }}
      dangerouslySetInnerHTML={{ __html: v }}
    />
  );
}

// ── Custom SVG pie ─────────────────────────────────────────────────────────────
function SvgPie({ data, colors, w, h, showLabels = true }: {
  data: PieEntry[]; colors: string[]; w: number; h: number; showLabels?: boolean;
}) {
  const cx = w / 2, cy = h / 2;
  const r  = Math.max(10, Math.min(cx - 20, cy - 20));
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  let angle = 0;
  return (
    <svg width={w} height={h} style={{ display: "block", overflow: "visible", filter: "drop-shadow(3px 6px 5px rgba(26,58,110,0.28))" }}>
      {data.map((d, i) => {
        const sweep = (d.value / total) * 360;
        const sa = angle, ea = angle + sweep;
        const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
        const x1 = cx + r * Math.cos(toRad(sa)), y1 = cy + r * Math.sin(toRad(sa));
        const x2 = cx + r * Math.cos(toRad(ea)), y2 = cy + r * Math.sin(toRad(ea));
        const large = sweep > 180 ? 1 : 0;
        const mid  = sa + sweep / 2;
        const lr   = r + 18;
        const lx   = cx + lr * Math.cos(toRad(mid));
        const ly   = cy + lr * Math.sin(toRad(mid));
        angle += sweep;
        return (
          <g key={i}>
            <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
              fill={colors[i % colors.length]} stroke="#fff" strokeWidth={2} />
            {showLabels && sweep > 8 && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                fill="#1a3a6e" fontSize={9} fontWeight="bold">{d.value}%</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── Draggable / resizable / deletable widget ───────────────────────────────────
function DraggableWidget({
  ws, onUpdate, onDelete, children, minW = 60, minH = 40, printing,
}: {
  ws: WS; onUpdate: (p: Partial<WS>) => void; onDelete: () => void;
  children: React.ReactNode; minW?: number; minH?: number; printing: boolean;
}) {
  const [sel, setSel] = useState(false);
  const drag = useRef<any>(null);
  const rsz  = useRef<any>(null);
  const ref  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setSel(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation(); setSel(true);
    drag.current = { sx: e.clientX, sy: e.clientY, ox: ws.x, oy: ws.y };
    const move = (me: MouseEvent) => {
      if (!drag.current) return;
      onUpdate({ x: drag.current.ox + me.clientX - drag.current.sx,
                 y: drag.current.oy + me.clientY - drag.current.sy });
    };
    const up = () => { drag.current = null; window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    rsz.current = { sx: e.clientX, sy: e.clientY, ow: ws.w, oh: ws.h };
    const move = (me: MouseEvent) => {
      if (!rsz.current) return;
      onUpdate({
        w: Math.max(minW, rsz.current.ow + me.clientX - rsz.current.sx),
        h: Math.max(minH, rsz.current.oh + me.clientY - rsz.current.sy),
      });
    };
    const up = () => { rsz.current = null; window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  if (!ws.visible) return null;

  return (
    <div ref={ref}
      style={{ position: "absolute", left: ws.x, top: ws.y, width: ws.w, height: ws.h, boxSizing: "border-box",
               outline: sel && !printing ? "2px dashed #4a7ab5" : "none", zIndex: sel ? 10 : 1 }}
      onClick={e => { e.stopPropagation(); setSel(true); }}>

      {/* content */}
      <div style={{ width: "100%", height: "100%", overflow: "hidden", position: "relative" }}>
        {children}
      </div>

      {/* drag handle — top strip */}
      {!printing && (
        <div onMouseDown={startDrag}
          style={{ position: "absolute", top: 0, left: 0, right: sel ? 22 : 0, height: 14,
                   cursor: "move", zIndex: 20,
                   background: sel ? "rgba(74,122,181,0.13)" : "transparent",
                   display: "flex", alignItems: "center", paddingLeft: 5 }}>
          {sel && <span style={{ fontSize: 8, color: "#4a7ab5", userSelect: "none", letterSpacing: 1 }}>⠿ drag</span>}
        </div>
      )}

      {/* delete button */}
      {sel && !printing && (
        <button onClick={e => { e.stopPropagation(); onDelete(); }}
          style={{ position: "absolute", top: -8, right: -8, width: 20, height: 20, borderRadius: "50%",
                   background: "#dc2626", color: "#fff", border: "2px solid #fff",
                   fontSize: 13, cursor: "pointer", fontWeight: 900, zIndex: 30,
                   lineHeight: 1, padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          ×
        </button>
      )}

      {/* resize handle */}
      {sel && !printing && (
        <div onMouseDown={startResize}
          style={{ position: "absolute", right: -5, bottom: -5, width: 14, height: 14,
                   background: "#4a7ab5", cursor: "nwse-resize", zIndex: 30,
                   borderRadius: "2px 0 2px 0", border: "2px solid #fff" }} />
      )}
    </div>
  );
}

function BarTopLabel(props: any) {
  const { x, y, width, value } = props;
  return <text x={x + width / 2} y={y - 3} textAnchor="middle" fill="#1a3a6e" fontSize={8} fontWeight="bold">{value}</text>;
}

// ── INITIAL WIDGET POSITIONS ───────────────────────────────────────────────────
const INIT_P1: Record<string, WS> = {
  title:    { x: WX, y: 10,  w: WW,  h: 30,  visible: true },
  pie:      { x: WX, y: 46,  w: WW,  h: 370, visible: true },
  audience: { x: WX, y: 422, w: WW,  h: 162, visible: true },
  footer:   { x: WX, y: 598, w: WW,  h: 20,  visible: true },
};
const INIT_P2: Record<string, WS> = {
  blurb:  { x: WX,       y: 10,  w: WW,       h: 50,  visible: true },
  bar:    { x: WX,       y: 66,  w: 273,      h: 498, visible: true },
  pie2:   { x: WX + 279, y: 66,  w: WW - 279, h: 498, visible: true },
  footer: { x: WX,       y: 600, w: WW,        h: 20,  visible: true },
};

// ── MAIN EDITOR ────────────────────────────────────────────────────────────────
export default function Editor() {
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const [saving,   setSaving]   = useState(false);

  // widget states
  const [w1, setW1] = useState<Record<string, WS>>(INIT_P1);
  const [w2, setW2] = useState<Record<string, WS>>(INIT_P2);

  const upd1 = (key: string) => (p: Partial<WS>) =>
    setW1(prev => ({ ...prev, [key]: { ...prev[key], ...p } }));
  const del1 = (key: string) => () =>
    setW1(prev => ({ ...prev, [key]: { ...prev[key], visible: false } }));
  const upd2 = (key: string) => (p: Partial<WS>) =>
    setW2(prev => ({ ...prev, [key]: { ...prev[key], ...p } }));
  const del2 = (key: string) => () =>
    setW2(prev => ({ ...prev, [key]: { ...prev[key], visible: false } }));

  // ── Page 1 text ──
  const [p1Title, setP1Title] = useState("READERSHIP BY COMPANY SIZE");
  const [p1AudH,  setP1AudH]  = useState("ELDERCARE OUTLOOK AUDIENCE");
  const [p1Buls,  setP1Buls]  = useState([
    "Print Circulation: 75,000",
    "Digital Circulation: 150,000",
    "Unique Visitors to the site: 250,000 per month",
    "Pageviews to the site: 395,000 per month",
    "Weekly Newsletter subscribers: 85,000",
  ]);
  const [p1Footer, setP1Footer] = useState("www.environmentalbusinessoutlook.com");

  // ── Page 2 text ──
  const [p2Title,      setP2Title]      = useState("READERSHIP BY INDUSTRY");
  const [p2TitleRight, setP2TitleRight] = useState("READERSHIP BY TITLE");
  const [p2Blurb,      setP2Blurb]      = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p2Footer,     setP2Footer]     = useState("www.environmentalbusinessoutlook.com");

  // ── Chart data ──
  const [pie1, setPie1] = useState<PieEntry[]>([
    { name: "Less than 500 employees",    value: 20 },
    { name: "Greater than 500 employees", value: 20 },
    { name: "1000 - 10,000 employees",    value: 25 },
    { name: "10,000 plus employees",      value: 35 },
  ]);
  const [bars, setBars] = useState<BarEntry[]>([
    { name: "Manufacturing", value: 22 },
    { name: "Retail",        value: 18 },
    { name: "Logistics",     value: 15 },
    { name: "Fintech",       value: 20 },
    { name: "Banking",       value: 12 },
    { name: "Insurance",     value: 9  },
    { name: "Automotive",    value: 14 },
    { name: "Utilities",     value: 11 },
  ]);
  const [pie2, setPie2] = useState<PieEntry[]>([
    { name: "CEOs",                   value: 12 },
    { name: "CFOs",                   value: 10 },
    { name: "CIOs & CTOs",            value: 9  },
    { name: "CPA & Controllers",      value: 8  },
    { name: "Accounting Teams",       value: 7  },
    { name: "Finance Managers",       value: 15 },
    { name: "Legal Teams",            value: 5  },
    { name: "IT Managers",            value: 8  },
    { name: "Treasurers",             value: 4  },
    { name: "Investment Bankers",     value: 7  },
    { name: "Wealth Management Teams",value: 8  },
    { name: "Fund Managers",          value: 4  },
    { name: "Venture Capitalists",    value: 3  },
  ]);

  const updP1  = (i: number, f: "name"|"value", v: string) =>
    setPie1(d => d.map((e, idx) => idx === i ? { ...e, [f]: f === "value" ? parseFloat(v)||0 : v } : e));
  const updBar = (i: number, v: string) =>
    setBars(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));
  const updP2  = (i: number, v: string) =>
    setPie2(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));

  // ── Font size for pie legend ──
  const [p1LegendFs, setP1LegendFs] = useState(10.5);

  // ── Reset hidden widgets ──
  const resetPage = (page: 1 | 2) => {
    if (page === 1) setW1(INIT_P1);
    else setW2(INIT_P2);
  };

  // ── Download ──────────────────────────────────────────────────────────────
  const download = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setSaving(true);
    setPrinting(true);
    await new Promise(r => setTimeout(r, 80)); // let react re-render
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
    } finally {
      setSaving(false);
      setPrinting(false);
    }
  }, []);

  const base = import.meta.env.BASE_URL;

  const pageStyle: React.CSSProperties = {
    position: "relative", width: PAGE_W, height: PAGE_H, overflow: "visible",
    boxShadow: "0 6px 28px rgba(0,0,0,0.2)", margin: "0 auto",
    background: "#fff", fontFamily: "Arial,Helvetica,sans-serif",
  };

  const wProps = (key: string, ws: Record<string,WS>, upd: (k:string)=>(p:Partial<WS>)=>void, del: (k:string)=>()=>void, minW=80, minH=30) => ({
    ws: ws[key], onUpdate: upd(key), onDelete: del(key), printing, minW, minH,
  });

  // ── Legend rows with editable value inputs + font size controls ────────────
  const Pie1Legend = () => (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", paddingLeft: 8, paddingTop: 4 }}>
      {/* Font size controls */}
      {!printing && (
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
          <span style={{ fontSize: 9, color: "#6b7280", fontWeight: 600 }}>Font size:</span>
          <button onClick={() => setP1LegendFs(f => Math.max(7, f - 0.5))}
            style={{ width: 20, height: 20, borderRadius: 4, border: "1px solid #cbd5e1", background: "#f1f5f9", color: "#1a3a6e", fontSize: 13, cursor: "pointer", fontWeight: 700, lineHeight: 1, padding: 0 }}>−</button>
          <span style={{ fontSize: 10, color: "#1a3a6e", fontWeight: 700, minWidth: 26, textAlign: "center" }}>{p1LegendFs.toFixed(1)}</span>
          <button onClick={() => setP1LegendFs(f => Math.min(22, f + 0.5))}
            style={{ width: 20, height: 20, borderRadius: 4, border: "1px solid #cbd5e1", background: "#f1f5f9", color: "#1a3a6e", fontSize: 13, cursor: "pointer", fontWeight: 700, lineHeight: 1, padding: 0 }}>+</button>
        </div>
      )}
      {/* Legend items */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 0 }}>
        {pie1.map((d, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: Math.max(4, p1LegendFs * 0.8) }}>
            <div style={{ width: Math.round(p1LegendFs * 1.1), height: Math.round(p1LegendFs * 1.1), background: PIE1_COLORS[i%4], borderRadius: 2, flexShrink: 0 }} />
            <E v={d.name} set={v => updP1(i, "name", v)} style={{ fontSize: p1LegendFs, color: "#1a3a6e", flex: 1, lineHeight: 1.35, fontWeight: 600 }} />
            <input type="number" value={d.value} onChange={e => updP1(i, "value", e.target.value)}
              style={{ width: 34, fontSize: 9, border: "1px dashed #93c5fd", borderRadius: 3, padding: "0 2px", background: "#eff6ff", color: "#1a3a6e", fontWeight: 700 }} />
            <span style={{ fontSize: 9, color: "#1a3a6e" }}>%</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ background: "#e5e7eb", minHeight: "100vh", padding: "20px 0" }}
      onClick={() => {}}>

      {/* ── Toolbar ── */}
      <div style={{ maxWidth: PAGE_W, margin: "0 auto 14px", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, color: "#1a3a6e", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 10.5, color: "#6b7280", margin: "2px 0 0" }}>
            Click any element to select · Drag the blue bar to move · Drag the blue corner to resize · × to delete
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => resetPage(1)} title="Restore hidden page 1 elements"
            style={{ background: "#e2e8f0", color: "#1a3a6e", border: "1px solid #cbd5e1", borderRadius: 6, padding: "7px 14px", fontWeight: 600, fontSize: 11, cursor: "pointer" }}>
            Reset P1
          </button>
          <button onClick={() => resetPage(2)} title="Restore hidden page 2 elements"
            style={{ background: "#e2e8f0", color: "#1a3a6e", border: "1px solid #cbd5e1", borderRadius: 6, padding: "7px 14px", fontWeight: 600, fontSize: 11, cursor: "pointer" }}>
            Reset P2
          </button>
          <button onClick={download} disabled={saving}
            style={{ background: saving ? "#94a3b8" : "#1a3a6e", color: "#fff", border: "none", borderRadius: 8, padding: "9px 22px", fontWeight: 700, fontSize: 13, cursor: saving ? "not-allowed" : "pointer", boxShadow: "0 2px 10px rgba(26,58,110,0.35)" }}>
            {saving ? "Generating…" : "⬇ Download PDF"}
          </button>
        </div>
      </div>

      {/* ══════════════════ PAGE 1 ══════════════════ */}
      <div ref={page1Ref} style={pageStyle}>
        <img src={`${base}page1.png`} alt="" crossOrigin="anonymous"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }} />

        {/* TITLE BANNER */}
        <DraggableWidget {...wProps("title", w1, upd1, del1, 120, 22)}>
          <div style={{ background: "rgba(26,58,110,0.9)", padding: "6px 14px", height: "100%", boxSizing: "border-box", display: "flex", alignItems: "center" }}>
            <E v={p1Title} set={setP1Title} style={{ color: "#fff", fontSize: 13, fontWeight: 800, letterSpacing: 1.5 }} />
          </div>
        </DraggableWidget>

        {/* PIE CHART */}
        <DraggableWidget {...wProps("pie", w1, upd1, del1, 160, 100)}>
          {(() => {
            const { w, h } = w1.pie;
            const pieColW = Math.round(w * 0.46);
            const legColW = w - pieColW;
            return (
              <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "row" }}>
                {/* Pie on left */}
                <div style={{ width: pieColW, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <SvgPie data={pie1} colors={PIE1_COLORS} w={pieColW} h={h} />
                </div>
                {/* Legend on right */}
                <div style={{ width: legColW, flexShrink: 0 }}>
                  <Pie1Legend />
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* AUDIENCE BOX */}
        <DraggableWidget {...wProps("audience", w1, upd1, del1, 100, 80)}>
          <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ background: "rgba(26,58,110,0.87)", padding: "8px 10px" }}>
              <E v={p1AudH} set={setP1AudH} style={{ color: "#fff", fontSize: 11, fontWeight: 800, letterSpacing: 0.5, display: "block", lineHeight: 1.4 }} />
            </div>
            <div style={{ paddingLeft: 6, flex: 1 }}>
              {p1Buls.map((b, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 7, marginBottom: 11 }}>
                  <div style={{ width: 7, height: 7, background: "#1a3a6e", borderRadius: "50%", marginTop: 4, flexShrink: 0 }} />
                  <E v={b} set={v => setP1Buls(prev => prev.map((x, idx) => idx === i ? v : x))}
                    style={{ fontSize: 11, color: "#1a3a6e", lineHeight: 1.6 }} />
                </div>
              ))}
            </div>
          </div>
        </DraggableWidget>

        {/* FOOTER */}
        <DraggableWidget {...wProps("footer", w1, upd1, del1, 80, 14)}>
          <div style={{ display: "flex", alignItems: "center", height: "100%" }}>
            <E v={p1Footer} set={setP1Footer} style={{ fontSize: 10, color: "#1a3a6e", fontWeight: 600 }} />
          </div>
        </DraggableWidget>
      </div>

      <div style={{ height: 28 }} />

      {/* ══════════════════ PAGE 2 ══════════════════ */}
      <div ref={page2Ref} style={pageStyle}>
        <img src={`${base}page2.png`} alt="" crossOrigin="anonymous"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }} />

        {/* BLURB */}
        <DraggableWidget {...wProps("blurb", w2, upd2, del2, 120, 30)}>
          <div style={{ border: "1px solid rgba(26,58,110,0.2)", borderRadius: 4, padding: "5px 10px", background: "rgba(239,246,255,0.65)", height: "100%", boxSizing: "border-box", display: "flex", alignItems: "center" }}>
            <E v={p2Blurb} set={setP2Blurb} style={{ fontSize: 9.5, color: "#1a3a6e", lineHeight: 1.6, fontStyle: "italic", display: "block" }} />
          </div>
        </DraggableWidget>

        {/* BAR CHART */}
        <DraggableWidget {...wProps("bar", w2, upd2, del2, 120, 80)}>
          {(() => {
            const { w, h } = w2.bar;
            const inputsH = 32;
            const titleH  = 28;
            const chartH  = Math.max(40, h - titleH - inputsH - 8);
            return (
              <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
                <div style={{ background: "rgba(26,58,110,0.88)", padding: "4px 10px", marginBottom: 4 }}>
                  <E v={p2Title} set={setP2Title} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
                </div>
                <BarChart width={w - 2} height={chartH} data={bars} margin={{ top: 12, right: 4, bottom: 30, left: -20 }}>
                  <defs>
                    <linearGradient id="bGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4a7ab5" /><stop offset="100%" stopColor="#1a3a6e" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#dbeafe" />
                  <XAxis dataKey="name" tick={{ fontSize: 7.5, fill: "#1a3a6e" }} angle={-30} textAnchor="end" height={38} />
                  <YAxis tick={{ fontSize: 7.5, fill: "#1a3a6e" }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="url(#bGrad)" radius={[3,3,0,0]} label={<BarTopLabel />}>
                    {bars.map((_,i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 2, paddingLeft: 2 }}>
                  {bars.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 2, background: "#eff6ff", borderRadius: 3, padding: "1px 5px", border: "1px dashed #93c5fd" }}>
                      <span style={{ fontSize: 7.5, color: "#1a3a6e", maxWidth: 52, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                      <input type="number" value={d.value} onChange={e => updBar(i, e.target.value)}
                        style={{ width: 26, fontSize: 8, border: "none", background: "transparent", color: "#1a3a6e", fontWeight: 700 }} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* TITLE PIE */}
        <DraggableWidget {...wProps("pie2", w2, upd2, del2, 100, 80)}>
          {(() => {
            const { w, h } = w2.pie2;
            const titleH = 28;
            const rowH   = h - titleH - 4;
            const pieW   = Math.round(w * 0.45);
            const pieH   = rowH;
            return (
              <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
                <div style={{ background: "rgba(26,58,110,0.88)", padding: "4px 10px", marginBottom: 4 }}>
                  <E v={p2TitleRight} set={setP2TitleRight} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
                </div>
                <div style={{ display: "flex", gap: 6, flex: 1, minHeight: 0 }}>
                  <div style={{ flexShrink: 0 }}>
                    <SvgPie data={pie2} colors={PIE2_COLORS} w={pieW} h={pieH} showLabels={pieW > 80} />
                  </div>
                  <div style={{ flex: 1, overflowY: "auto", paddingTop: 4 }}>
                    {pie2.map((d, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 3, marginBottom: 3 }}>
                        <div style={{ width: 8, height: 8, background: PIE2_COLORS[i%PIE2_COLORS.length], borderRadius: 1, flexShrink: 0 }} />
                        <span style={{ fontSize: 8, color: "#1a3a6e", flex: 1, lineHeight: 1.2 }}>{d.name}</span>
                        <input type="number" value={d.value} onChange={e => updP2(i, e.target.value)}
                          style={{ width: 24, fontSize: 8, border: "1px dashed #93c5fd", borderRadius: 2, padding: "0 1px", background: "#eff6ff", color: "#1a3a6e", fontWeight: 700 }} />
                        <span style={{ fontSize: 8, color: "#1a3a6e" }}>%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* FOOTER */}
        <DraggableWidget {...wProps("footer", w2, upd2, del2, 80, 14)}>
          <div style={{ display: "flex", alignItems: "center", height: "100%" }}>
            <E v={p2Footer} set={setP2Footer} style={{ fontSize: 10, color: "#1a3a6e", fontWeight: 600 }} />
          </div>
        </DraggableWidget>
      </div>

      <div style={{ height: 32 }} />
    </div>
  );
}
