import React, { useState, useRef, useEffect, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const PAGE_W = 794;
const PAGE_H = 626;
const WX = 285;
const WW = PAGE_W - WX - 4;

// ── Vivid, distinct color palette ─────────────────────────────────────────────
const VIVID: string[] = [
  "#e74c3c","#e67e22","#f1c40f","#2ecc71","#1abc9c",
  "#3498db","#9b59b6","#e91e63","#00bcd4","#ff5722",
  "#8bc34a","#ff9800","#795548","#673ab7","#f06292",
  "#4db6ac","#ffb74d","#81c784","#64b5f6","#a78bfa",
];
const color = (i: number) => VIVID[i % VIVID.length];

type PieEntry = { name: string; value: number };
type BarEntry  = { name: string; value: number };
type WS = { x: number; y: number; w: number; h: number; visible: boolean };

// ── Editable inline text ───────────────────────────────────────────────────────
function E({ v, set, style }: { v: string; set: (s: string) => void; style?: React.CSSProperties }) {
  return (
    <span contentEditable suppressContentEditableWarning
      onBlur={e => set(e.currentTarget.innerText)}
      style={{ outline: "none", cursor: "text", minWidth: 4, ...style }}
      dangerouslySetInnerHTML={{ __html: v }} />
  );
}

// ── Tiny icon buttons ──────────────────────────────────────────────────────────
const Btn = ({ label, onClick, color: bg = "#6b7280", title }: { label: string; onClick: () => void; color?: string; title?: string }) => (
  <button onClick={e => { e.stopPropagation(); onClick(); }} title={title}
    style={{ background: bg, color: "#fff", border: "none", borderRadius: 3, padding: "1px 5px",
             fontSize: 10, fontWeight: 700, cursor: "pointer", lineHeight: 1.4, flexShrink: 0 }}>
    {label}
  </button>
);

// ── Custom SVG pie ─────────────────────────────────────────────────────────────
function SvgPie({ data, w, h, showLabels = true }: {
  data: PieEntry[]; w: number; h: number; showLabels?: boolean;
}) {
  const cx = w / 2, cy = h / 2;
  const r  = Math.max(10, Math.min(cx - 22, cy - 22));
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  let angle = 0;
  return (
    <svg width={w} height={h} style={{ display: "block", overflow: "visible", filter: "drop-shadow(3px 6px 6px rgba(0,0,0,0.22))" }}>
      {data.map((d, i) => {
        const sweep = (d.value / total) * 360;
        const sa = angle, ea = angle + sweep;
        const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
        const x1 = cx + r * Math.cos(toRad(sa)), y1 = cy + r * Math.sin(toRad(sa));
        const x2 = cx + r * Math.cos(toRad(ea)), y2 = cy + r * Math.sin(toRad(ea));
        const large = sweep > 180 ? 1 : 0;
        const mid = sa + sweep / 2;
        const lr = r + 17, lx = cx + lr * Math.cos(toRad(mid)), ly = cy + lr * Math.sin(toRad(mid));
        angle += sweep;
        return (
          <g key={i}>
            <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
              fill={color(i)} stroke="#fff" strokeWidth={2} />
            {showLabels && sweep > 10 && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                fill="#fff" fontSize={9} fontWeight="bold"
                style={{ textShadow: "0 1px 2px rgba(0,0,0,0.6)" }}>{d.value}%</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── Draggable / resizable / deletable widget ───────────────────────────────────
function DraggableWidget({ ws, onUpdate, onDelete, children, minW = 60, minH = 40, printing }: {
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
      onUpdate({ x: drag.current.ox + me.clientX - drag.current.sx, y: drag.current.oy + me.clientY - drag.current.sy });
    };
    const up = () => { drag.current = null; window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    rsz.current = { sx: e.clientX, sy: e.clientY, ow: ws.w, oh: ws.h };
    const move = (me: MouseEvent) => {
      if (!rsz.current) return;
      onUpdate({ w: Math.max(minW, rsz.current.ow + me.clientX - rsz.current.sx), h: Math.max(minH, rsz.current.oh + me.clientY - rsz.current.sy) });
    };
    const up = () => { rsz.current = null; window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };

  if (!ws.visible) return null;
  return (
    <div ref={ref}
      style={{ position: "absolute", left: ws.x, top: ws.y, width: ws.w, height: ws.h,
               boxSizing: "border-box", outline: sel && !printing ? "2px dashed #6366f1" : "none", zIndex: sel ? 10 : 1 }}
      onClick={e => { e.stopPropagation(); setSel(true); }}>
      <div style={{ width: "100%", height: "100%", overflow: "hidden", position: "relative" }}>{children}</div>
      {!printing && (
        <div onMouseDown={startDrag}
          style={{ position: "absolute", top: 0, left: 0, right: sel ? 22 : 0, height: 14,
                   cursor: "move", zIndex: 20, background: sel ? "rgba(99,102,241,0.12)" : "transparent",
                   display: "flex", alignItems: "center", paddingLeft: 5 }}>
          {sel && <span style={{ fontSize: 8, color: "#6366f1", userSelect: "none" }}>⠿ drag</span>}
        </div>
      )}
      {sel && !printing && (
        <button onClick={e => { e.stopPropagation(); onDelete(); }}
          style={{ position: "absolute", top: -8, right: -8, width: 20, height: 20, borderRadius: "50%",
                   background: "#dc2626", color: "#fff", border: "2px solid #fff", fontSize: 13,
                   cursor: "pointer", fontWeight: 900, zIndex: 30, lineHeight: 1, padding: 0,
                   display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
      )}
      {sel && !printing && (
        <div onMouseDown={startResize}
          style={{ position: "absolute", right: -5, bottom: -5, width: 14, height: 14,
                   background: "#6366f1", cursor: "nwse-resize", zIndex: 30, borderRadius: "2px 0 2px 0", border: "2px solid #fff" }} />
      )}
    </div>
  );
}

function BarTopLabel(props: any) {
  const { x, y, width, value } = props;
  return <text x={x + width / 2} y={y - 3} textAnchor="middle" fill="#374151" fontSize={8} fontWeight="bold">{value}</text>;
}

// ── INITIAL WIDGET POSITIONS ───────────────────────────────────────────────────
const INIT_P1: Record<string, WS> = {
  title:    { x: WX, y: 10,  w: WW,  h: 30,  visible: true },
  pie:      { x: WX, y: 46,  w: WW,  h: 370, visible: true },
  audience: { x: WX, y: 422, w: WW,  h: 168, visible: true },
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

  const [w1, setW1] = useState<Record<string, WS>>(INIT_P1);
  const [w2, setW2] = useState<Record<string, WS>>(INIT_P2);
  const upd1 = (k: string) => (p: Partial<WS>) => setW1(prev => ({ ...prev, [k]: { ...prev[k], ...p } }));
  const del1 = (k: string) => () => setW1(prev => ({ ...prev, [k]: { ...prev[k], visible: false } }));
  const upd2 = (k: string) => (p: Partial<WS>) => setW2(prev => ({ ...prev, [k]: { ...prev[k], ...p } }));
  const del2 = (k: string) => () => setW2(prev => ({ ...prev, [k]: { ...prev[k], visible: false } }));

  // ── Page 1 text ──
  const [p1Title,  setP1Title]  = useState("READERSHIP BY COMPANY SIZE");
  const [p1AudH,   setP1AudH]   = useState("ELDERCARE OUTLOOK AUDIENCE");
  const [p1Buls,   setP1Buls]   = useState([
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
    { name: "CEOs",                    value: 12 },
    { name: "CFOs",                    value: 10 },
    { name: "CIOs & CTOs",             value: 9  },
    { name: "CPA & Controllers",       value: 8  },
    { name: "Accounting Teams",        value: 7  },
    { name: "Finance Managers",        value: 15 },
    { name: "Legal Teams",             value: 5  },
    { name: "IT Managers",             value: 8  },
    { name: "Treasurers",              value: 4  },
    { name: "Investment Bankers",      value: 7  },
    { name: "Wealth Management Teams", value: 8  },
    { name: "Fund Managers",           value: 4  },
    { name: "Venture Capitalists",     value: 3  },
  ]);

  // ── Pie 1 helpers ──
  const updP1Name  = (i: number, v: string) => setPie1(d => d.map((e, idx) => idx === i ? { ...e, name: v } : e));
  const updP1Val   = (i: number, v: string) => setPie1(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));
  const delP1Slice = (i: number) => setPie1(d => d.filter((_, idx) => idx !== i));
  const addP1Slice = () => setPie1(d => [...d, { name: "New Segment", value: 10 }]);

  // ── Bar helpers ──
  const updBarName = (i: number, v: string) => setBars(d => d.map((e, idx) => idx === i ? { ...e, name: v } : e));
  const updBarVal  = (i: number, v: string) => setBars(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));
  const delBar     = (i: number) => setBars(d => d.filter((_, idx) => idx !== i));
  const addBar     = () => setBars(d => [...d, { name: "New Category", value: 10 }]);

  // ── Pie 2 helpers ──
  const updP2Val   = (i: number, v: string) => setPie2(d => d.map((e, idx) => idx === i ? { ...e, value: parseFloat(v)||0 } : e));
  const updP2Name  = (i: number, v: string) => setPie2(d => d.map((e, idx) => idx === i ? { ...e, name: v } : e));
  const delP2Slice = (i: number) => setPie2(d => d.filter((_, idx) => idx !== i));
  const addP2Slice = () => setPie2(d => [...d, { name: "New Title", value: 5 }]);

  // ── Audience bullet helpers ──
  const updBul = (i: number, v: string) => setP1Buls(prev => prev.map((x, idx) => idx === i ? v : x));
  const delBul = (i: number) => setP1Buls(prev => prev.filter((_, idx) => idx !== i));
  const addBul = () => setP1Buls(prev => [...prev, "New bullet point"]);

  // ── Font size for pie legend ──
  const [p1LegendFs, setP1LegendFs] = useState(10.5);

  // ── Reset ──
  const resetPage = (page: 1 | 2) => { if (page === 1) setW1(INIT_P1); else setW2(INIT_P2); };

  // ── Download ──────────────────────────────────────────────────────────────
  const download = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setSaving(true); setPrinting(true);
    await new Promise(r => setTimeout(r, 100));
    try {
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [PAGE_W * 0.75, PAGE_H * 0.75] });
      const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
      for (const [ref, first] of [[page1Ref, true], [page2Ref, false]] as any) {
        if (!first) pdf.addPage();
        const c = await html2canvas(ref.current, { scale: 2, useCORS: true, backgroundColor: "#fff", allowTaint: true });
        pdf.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, W, H);
      }
      pdf.save("business-outlook-report.pdf");
    } finally { setSaving(false); setPrinting(false); }
  }, []);

  const base = import.meta.env.BASE_URL;
  const pageStyle: React.CSSProperties = {
    position: "relative", width: PAGE_W, height: PAGE_H, overflow: "visible",
    boxShadow: "0 6px 28px rgba(0,0,0,0.2)", margin: "0 auto",
    background: "#fff", fontFamily: "Arial,Helvetica,sans-serif",
  };
  const wProps = (key: string, ws: Record<string,WS>, upd: (k:string)=>(p:Partial<WS>)=>void, del_: (k:string)=>()=>void, minW=80, minH=30) => ({
    ws: ws[key], onUpdate: upd(key), onDelete: del_(key), printing, minW, minH,
  });

  // ── PIE 1 LEGEND ──────────────────────────────────────────────────────────
  const Pie1Legend = () => (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", paddingLeft: 8, paddingTop: 4, boxSizing: "border-box" }}>
      {!printing && (
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 9, color: "#6b7280", fontWeight: 600 }}>Font:</span>
          <button onClick={() => setP1LegendFs(f => Math.max(7, f - 0.5))}
            style={{ width: 20, height: 20, borderRadius: 4, border: "1px solid #cbd5e1", background: "#f1f5f9", color: "#374151", fontSize: 13, cursor: "pointer", fontWeight: 700, padding: 0 }}>−</button>
          <span style={{ fontSize: 10, color: "#374151", fontWeight: 700, minWidth: 26, textAlign: "center" }}>{p1LegendFs.toFixed(1)}</span>
          <button onClick={() => setP1LegendFs(f => Math.min(22, f + 0.5))}
            style={{ width: 20, height: 20, borderRadius: 4, border: "1px solid #cbd5e1", background: "#f1f5f9", color: "#374151", fontSize: 13, cursor: "pointer", fontWeight: 700, padding: 0 }}>+</button>
          <Btn label="+ Slice" onClick={addP1Slice} color="#2ecc71" title="Add new pie slice" />
        </div>
      )}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {pie1.map((d, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: Math.max(3, p1LegendFs * 0.7) }}>
            <div style={{ width: Math.round(p1LegendFs * 1.1), height: Math.round(p1LegendFs * 1.1), background: color(i), borderRadius: 2, flexShrink: 0, boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
            <E v={d.name} set={v => updP1Name(i, v)} style={{ fontSize: p1LegendFs, color: "#1a3a6e", flex: 1, lineHeight: 1.3, fontWeight: 600 }} />
            <input type="number" value={d.value} onChange={e => updP1Val(i, e.target.value)}
              style={{ width: 32, fontSize: 9, border: "1px dashed #d1d5db", borderRadius: 3, padding: "0 2px", background: "#f9fafb", color: "#374151", fontWeight: 700 }} />
            <span style={{ fontSize: 9, color: "#374151" }}>%</span>
            {!printing && pie1.length > 2 && (
              <button onClick={() => delP1Slice(i)}
                style={{ width: 15, height: 15, borderRadius: "50%", background: "#fee2e2", color: "#dc2626", border: "none", fontSize: 11, cursor: "pointer", fontWeight: 900, padding: 0, lineHeight: 1, flexShrink: 0 }}>×</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", padding: "20px 0" }}>

      {/* ── Toolbar ── */}
      <div style={{ maxWidth: PAGE_W, margin: "0 auto 14px", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, color: "#1e293b", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 10.5, color: "#64748b", margin: "2px 0 0" }}>
            Click to select · Drag blue bar to move · Blue corner to resize · × to delete widget · Use + buttons to add data
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => resetPage(1)} style={{ background: "#e2e8f0", color: "#1e293b", border: "1px solid #cbd5e1", borderRadius: 6, padding: "7px 14px", fontWeight: 600, fontSize: 11, cursor: "pointer" }}>Reset P1</button>
          <button onClick={() => resetPage(2)} style={{ background: "#e2e8f0", color: "#1e293b", border: "1px solid #cbd5e1", borderRadius: 6, padding: "7px 14px", fontWeight: 600, fontSize: 11, cursor: "pointer" }}>Reset P2</button>
          <button onClick={download} disabled={saving}
            style={{ background: saving ? "#94a3b8" : "#1e293b", color: "#fff", border: "none", borderRadius: 8, padding: "9px 22px", fontWeight: 700, fontSize: 13, cursor: saving ? "not-allowed" : "pointer", boxShadow: "0 2px 10px rgba(0,0,0,0.25)" }}>
            {saving ? "Generating…" : "⬇ Download PDF"}
          </button>
        </div>
      </div>

      {/* ══════════════════ PAGE 1 ══════════════════ */}
      <div ref={page1Ref} style={pageStyle}>
        <img src={`${base}page1.png`} alt="" crossOrigin="anonymous"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }} />

        {/* TITLE */}
        <DraggableWidget {...wProps("title", w1, upd1, del1, 120, 22)}>
          <div style={{ background: "rgba(26,58,110,0.92)", padding: "6px 14px", height: "100%", boxSizing: "border-box", display: "flex", alignItems: "center" }}>
            <E v={p1Title} set={setP1Title} style={{ color: "#fff", fontSize: 13, fontWeight: 800, letterSpacing: 1.5 }} />
          </div>
        </DraggableWidget>

        {/* PIE CHART — pie left, legend right */}
        <DraggableWidget {...wProps("pie", w1, upd1, del1, 180, 100)}>
          {(() => {
            const { w, h } = w1.pie;
            const pieColW = Math.round(w * 0.46);
            const legColW = w - pieColW;
            return (
              <div style={{ width: "100%", height: "100%", display: "flex" }}>
                <div style={{ width: pieColW, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <SvgPie data={pie1} w={pieColW} h={h} />
                </div>
                <div style={{ width: legColW, flexShrink: 0 }}>
                  <Pie1Legend />
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* AUDIENCE BOX */}
        <DraggableWidget {...wProps("audience", w1, upd1, del1, 100, 60)}>
          <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
            <div style={{ background: "rgba(26,58,110,0.9)", padding: "7px 10px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <E v={p1AudH} set={setP1AudH} style={{ color: "#fff", fontSize: 11, fontWeight: 800, letterSpacing: 0.5 }} />
              {!printing && <Btn label="+ Text" onClick={addBul} color="#2ecc71" title="Add bullet" />}
            </div>
            <div style={{ paddingLeft: 8, paddingTop: 6, flex: 1 }}>
              {p1Buls.map((b, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 8 }}>
                  <div style={{ width: 7, height: 7, background: color(i), borderRadius: "50%", marginTop: 4, flexShrink: 0 }} />
                  <E v={b} set={v => updBul(i, v)} style={{ fontSize: 11, color: "#1a3a6e", lineHeight: 1.6, flex: 1 }} />
                  {!printing && p1Buls.length > 1 && (
                    <button onClick={() => delBul(i)}
                      style={{ width: 15, height: 15, borderRadius: "50%", background: "#fee2e2", color: "#dc2626", border: "none", fontSize: 11, cursor: "pointer", fontWeight: 900, padding: 0, lineHeight: 1, marginTop: 3, flexShrink: 0 }}>×</button>
                  )}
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
          <div style={{ border: "1px solid rgba(26,58,110,0.2)", borderRadius: 4, padding: "5px 10px", background: "rgba(239,246,255,0.7)", height: "100%", boxSizing: "border-box", display: "flex", alignItems: "center" }}>
            <E v={p2Blurb} set={setP2Blurb} style={{ fontSize: 9.5, color: "#1a3a6e", lineHeight: 1.6, fontStyle: "italic", display: "block" }} />
          </div>
        </DraggableWidget>

        {/* BAR CHART */}
        <DraggableWidget {...wProps("bar", w2, upd2, del2, 120, 80)}>
          {(() => {
            const { w, h } = w2.bar;
            const inputsH = bars.length > 6 ? 44 : 32;
            const titleH  = 28;
            const chartH  = Math.max(40, h - titleH - inputsH - 10);
            return (
              <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
                <div style={{ background: "rgba(26,58,110,0.9)", padding: "4px 10px", marginBottom: 4, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <E v={p2Title} set={setP2Title} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
                  {!printing && <Btn label="+ Bar" onClick={addBar} color="#2ecc71" title="Add bar" />}
                </div>
                <BarChart width={w - 2} height={chartH} data={bars} margin={{ top: 14, right: 4, bottom: 34, left: -20 }}>
                  <CartesianGrid strokeDasharray="2 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 7, fill: "#374151" }} angle={-32} textAnchor="end" height={40} />
                  <YAxis tick={{ fontSize: 7.5, fill: "#374151" }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[4,4,0,0]} label={<BarTopLabel />}>
                    {bars.map((_,i) => <Cell key={i} fill={color(i)} />)}
                  </Bar>
                </BarChart>
                {/* Editable bar inputs */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 3, paddingLeft: 2, marginTop: 2 }}>
                  {bars.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 2, background: "#f9fafb", borderRadius: 3, padding: "2px 5px", border: `1.5px solid ${color(i)}40` }}>
                      <div style={{ width: 7, height: 7, background: color(i), borderRadius: 1, flexShrink: 0 }} />
                      <input value={d.name} onChange={e => updBarName(i, e.target.value)}
                        style={{ width: 58, fontSize: 7.5, border: "none", background: "transparent", color: "#374151", fontWeight: 600 }} />
                      <input type="number" value={d.value} onChange={e => updBarVal(i, e.target.value)}
                        style={{ width: 26, fontSize: 8, border: "none", background: "transparent", color: "#374151", fontWeight: 700 }} />
                      {!printing && bars.length > 2 && (
                        <button onClick={() => delBar(i)}
                          style={{ width: 13, height: 13, borderRadius: "50%", background: "#fee2e2", color: "#dc2626", border: "none", fontSize: 10, cursor: "pointer", fontWeight: 900, padding: 0, lineHeight: 1, flexShrink: 0 }}>×</button>
                      )}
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
            const pieW   = Math.round(w * 0.44);
            return (
              <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
                <div style={{ background: "rgba(26,58,110,0.9)", padding: "4px 10px", marginBottom: 4, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <E v={p2TitleRight} set={setP2TitleRight} style={{ color: "#fff", fontSize: 10, fontWeight: 700 }} />
                  {!printing && <Btn label="+ Slice" onClick={addP2Slice} color="#2ecc71" title="Add slice" />}
                </div>
                <div style={{ display: "flex", gap: 5, height: rowH, minHeight: 0 }}>
                  <div style={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
                    <SvgPie data={pie2} w={pieW} h={rowH} showLabels={pieW > 90} />
                  </div>
                  <div style={{ flex: 1, overflowY: "auto", paddingTop: 2 }}>
                    {pie2.map((d, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 3, marginBottom: 4 }}>
                        <div style={{ width: 8, height: 8, background: color(i), borderRadius: 1, flexShrink: 0, boxShadow: "0 1px 2px rgba(0,0,0,0.2)" }} />
                        <E v={d.name} set={v => updP2Name(i, v)} style={{ fontSize: 8, color: "#1a3a6e", flex: 1, lineHeight: 1.2 }} />
                        <input type="number" value={d.value} onChange={e => updP2Val(i, e.target.value)}
                          style={{ width: 24, fontSize: 8, border: "1px dashed #d1d5db", borderRadius: 2, padding: "0 1px", background: "#f9fafb", color: "#374151", fontWeight: 700 }} />
                        <span style={{ fontSize: 8, color: "#374151" }}>%</span>
                        {!printing && pie2.length > 2 && (
                          <button onClick={() => delP2Slice(i)}
                            style={{ width: 13, height: 13, borderRadius: "50%", background: "#fee2e2", color: "#dc2626", border: "none", fontSize: 10, cursor: "pointer", fontWeight: 900, padding: 0, lineHeight: 1, flexShrink: 0 }}>×</button>
                        )}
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
