import React, { useState, useRef, useEffect, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const PAGE_W = 794;
const PAGE_H = 626;
const WX = 285;
const WW = PAGE_W - WX - 4;

// ── Vivid palette ──────────────────────────────────────────────────────────────
const VIVID: string[] = [
  "#e74c3c","#e67e22","#f1c40f","#2ecc71","#1abc9c",
  "#3498db","#9b59b6","#e91e63","#00bcd4","#ff5722",
  "#8bc34a","#ff9800","#795548","#673ab7","#f06292",
  "#4db6ac","#ffb74d","#81c784","#64b5f6","#a78bfa",
];
const vc = (i: number) => VIVID[i % VIVID.length];

type PieEntry = { name: string; value: number };
type BarEntry  = { name: string; value: number };
type WS = { x: number; y: number; w: number; h: number; visible: boolean };

// ── Rich editable text — hover toolbar with bold + font size ───────────────────
function RE({ v, set, defaultFs = 11, style }: {
  v: string; set: (s: string) => void; defaultFs?: number; style?: React.CSSProperties;
}) {
  const [fs,      setFs]      = useState(defaultFs);
  const [bold,    setBold]    = useState(!!(style?.fontWeight && Number(style.fontWeight) >= 700));
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const showBar = (hovered || focused) && true;

  // extract fontSize from style so we can override it
  const { fontSize: _sfz, fontWeight: _sfw, ...restStyle } = style || {};

  return (
    <span style={{ position: "relative", display: "inline" }}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      {showBar && (
        <span onMouseDown={e => e.preventDefault()}
          style={{ position: "absolute", bottom: "100%", left: 0, zIndex: 200,
                   background: "#1e293b", borderRadius: 5, padding: "3px 5px",
                   display: "inline-flex", gap: 3, alignItems: "center",
                   marginBottom: 3, boxShadow: "0 3px 10px rgba(0,0,0,0.45)",
                   whiteSpace: "nowrap", pointerEvents: "auto" }}>
          <button onMouseDown={e => { e.preventDefault(); setBold(b => !b); }}
            style={{ background: bold ? "#6366f1" : "rgba(255,255,255,0.15)", color: "#fff",
                     border: "none", borderRadius: 3, padding: "0 5px", height: 17,
                     fontSize: 10, fontWeight: 900, cursor: "pointer" }}>B</button>
          <button onMouseDown={e => { e.preventDefault(); setFs(f => Math.max(6, f - 1)); }}
            style={{ background: "rgba(255,255,255,0.12)", color: "#fff", border: "none",
                     borderRadius: 3, padding: "0 4px", height: 17, fontSize: 12, cursor: "pointer" }}>−</button>
          <span style={{ color: "#94a3b8", fontSize: 9, minWidth: 20, textAlign: "center",
                         userSelect: "none" }}>{fs}</span>
          <button onMouseDown={e => { e.preventDefault(); setFs(f => Math.min(48, f + 1)); }}
            style={{ background: "rgba(255,255,255,0.12)", color: "#fff", border: "none",
                     borderRadius: 3, padding: "0 4px", height: 17, fontSize: 12, cursor: "pointer" }}>+</button>
        </span>
      )}
      <span contentEditable suppressContentEditableWarning
        onFocus={() => setFocused(true)}
        onBlur={e => { setFocused(false); set(e.currentTarget.innerText); }}
        style={{ outline: "none", cursor: "text", minWidth: 4,
                 fontSize: fs, fontWeight: bold ? 700 : (_sfw ?? "normal"),
                 ...restStyle }}
        dangerouslySetInnerHTML={{ __html: v }} />
    </span>
  );
}

// ── Custom SVG pie — labels inside slices, dark text ──────────────────────────
function SvgPie({ data, w, h, showLabels = true }: { data: PieEntry[]; w: number; h: number; showLabels?: boolean }) {
  const cx = w / 2, cy = h / 2;
  const r  = Math.max(10, Math.min(cx - 22, cy - 22));
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  let angle = 0;
  return (
    <svg width={w} height={h} style={{ display: "block", overflow: "visible", filter: "drop-shadow(2px 5px 5px rgba(0,0,0,0.2))" }}>
      {data.map((d, i) => {
        const sweep = (d.value / total) * 360;
        const sa = angle, ea = angle + sweep;
        const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
        const x1 = cx + r * Math.cos(toRad(sa)), y1 = cy + r * Math.sin(toRad(sa));
        const x2 = cx + r * Math.cos(toRad(ea)), y2 = cy + r * Math.sin(toRad(ea));
        const large = sweep > 180 ? 1 : 0;
        const mid = sa + sweep / 2;
        // label inside slice at 65% radius
        const lr = r * 0.65, lx = cx + lr * Math.cos(toRad(mid)), ly = cy + lr * Math.sin(toRad(mid));
        angle += sweep;
        return (
          <g key={i}>
            <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
              fill={vc(i)} stroke="#fff" strokeWidth={2} />
            {showLabels && sweep > 14 && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                fill="#fff" fontSize={Math.min(10, r * 0.18)} fontWeight="bold"
                style={{ textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>{d.value}%</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── DraggableWidget ────────────────────────────────────────────────────────────
function DraggableWidget({ ws, onUpdate, onDelete, children, minW = 60, minH = 40, printing }: {
  ws: WS; onUpdate: (p: Partial<WS>) => void; onDelete: () => void;
  children: React.ReactNode; minW?: number; minH?: number; printing: boolean;
}) {
  const [sel, setSel] = useState(false);
  const drag = useRef<any>(null);
  const rsz  = useRef<any>(null);
  const ref  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setSel(false); };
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
          style={{ position: "absolute", top: 0, left: 0, right: sel ? 22 : 0, height: 13,
                   cursor: "move", zIndex: 20, background: sel ? "rgba(99,102,241,0.12)" : "transparent",
                   display: "flex", alignItems: "center", paddingLeft: 4 }}>
          {sel && <span style={{ fontSize: 7.5, color: "#6366f1", userSelect: "none" }}>⠿ drag</span>}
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
                   background: "#6366f1", cursor: "nwse-resize", zIndex: 30,
                   borderRadius: "2px 0 2px 0", border: "2px solid #fff" }} />
      )}
    </div>
  );
}

const SmBtn = ({ label, onClick, bg = "#2ecc71", title }: { label: string; onClick: () => void; bg?: string; title?: string }) => (
  <button onClick={e => { e.stopPropagation(); onClick(); }} title={title}
    style={{ background: bg, color: "#fff", border: "none", borderRadius: 3, padding: "1px 6px",
             fontSize: 9.5, fontWeight: 700, cursor: "pointer", lineHeight: 1.5, flexShrink: 0 }}>
    {label}
  </button>
);
const DelBtn = ({ onClick }: { onClick: () => void }) => (
  <button onClick={e => { e.stopPropagation(); onClick(); }}
    style={{ width: 14, height: 14, borderRadius: "50%", background: "#fee2e2", color: "#dc2626",
             border: "none", fontSize: 10, cursor: "pointer", fontWeight: 900, padding: 0,
             lineHeight: 1, flexShrink: 0 }}>×</button>
);

function BarTopLabel(props: any) {
  const { x, y, width, value } = props;
  return <text x={x + width / 2} y={y - 3} textAnchor="middle" fill="#374151" fontSize={8} fontWeight="bold">{value}</text>;
}

// ── DEFAULT LAYOUT ─────────────────────────────────────────────────────────────
const INIT_P1: Record<string, WS> = {
  title:    { x: WX, y: 10,  w: WW,  h: 28,  visible: true  },
  pie:      { x: WX, y: 44,  w: WW,  h: 362, visible: true  },
  audience: { x: WX, y: 412, w: WW,  h: 192, visible: true  },
  footer:   { x: WX, y: 598, w: WW,  h: 20,  visible: false },
};
const INIT_P2: Record<string, WS> = {
  blurb:      { x: WX,       y: 10,  w: WW,  h: 46,  visible: true  },
  bar:        { x: WX,       y: 62,  w: 224, h: 416, visible: true  },
  barLegend:  { x: WX,       y: 482, w: 224, h: 112, visible: true  },
  pie2:       { x: WX + 230, y: 62,  w: 132, h: 532, visible: true  },
  pie2Legend: { x: WX + 368, y: 62,  w: 137, h: 532, visible: true  },
  footer:     { x: WX,       y: 598, w: WW,  h: 20,  visible: false },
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

  // ── Text state ──
  const [p1Title,  setP1Title]  = useState("READERSHIP BY COMPANY SIZE");
  const [p1AudH,   setP1AudH]   = useState("ELDERCARE OUTLOOK AUDIENCE");
  const [p1Buls,   setP1Buls]   = useState(["Print Circulation: 75,000","Digital Circulation: 150,000","Unique Visitors to the site: 250,000 per month","Pageviews to the site: 395,000 per month","Weekly Newsletter subscribers: 85,000"]);
  const [p2Title,      setP2Title]      = useState("READERSHIP BY INDUSTRY");
  const [p2TitleRight, setP2TitleRight] = useState("READERSHIP BY TITLE");
  const [p2Blurb,      setP2Blurb]      = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");

  // ── Chart data ──
  const [pie1, setPie1] = useState<PieEntry[]>([
    { name: "Less than 500 employees",    value: 20 },
    { name: "Greater than 500 employees", value: 20 },
    { name: "1000 - 10,000 employees",    value: 25 },
    { name: "10,000 plus employees",      value: 35 },
  ]);
  const [bars, setBars] = useState<BarEntry[]>([
    { name: "Manufacturing", value: 22 },{ name: "Retail",    value: 18 },
    { name: "Logistics",     value: 15 },{ name: "Fintech",   value: 20 },
    { name: "Banking",       value: 12 },{ name: "Insurance", value: 9  },
    { name: "Automotive",    value: 14 },{ name: "Utilities", value: 11 },
  ]);
  const [pie2, setPie2] = useState<PieEntry[]>([
    { name: "CEOs", value: 12 },{ name: "CFOs", value: 10 },{ name: "CIOs & CTOs", value: 9 },
    { name: "CPA & Controllers", value: 8 },{ name: "Accounting Teams", value: 7 },
    { name: "Finance Managers", value: 15 },{ name: "Legal Teams", value: 5 },
    { name: "IT Managers", value: 8 },{ name: "Treasurers", value: 4 },
    { name: "Investment Bankers", value: 7 },{ name: "Wealth Mgmt Teams", value: 8 },
    { name: "Fund Managers", value: 4 },{ name: "Venture Capitalists", value: 3 },
  ]);

  const [p1LegendFs, setP1LegendFs] = useState(10.5);

  // chart helpers
  const updP1N = (i: number, v: string) => setPie1(d => d.map((e,x)=> x===i?{...e,name:v}:e));
  const updP1V = (i: number, v: string) => setPie1(d => d.map((e,x)=> x===i?{...e,value:parseFloat(v)||0}:e));
  const delP1  = (i: number) => setPie1(d => d.filter((_,x)=>x!==i));
  const addP1  = () => setPie1(d => [...d,{name:"New Segment",value:10}]);

  const updBN = (i: number, v: string) => setBars(d => d.map((e,x)=> x===i?{...e,name:v}:e));
  const updBV = (i: number, v: string) => setBars(d => d.map((e,x)=> x===i?{...e,value:parseFloat(v)||0}:e));
  const delB  = (i: number) => setBars(d => d.filter((_,x)=>x!==i));
  const addB  = () => setBars(d => [...d,{name:"New Category",value:10}]);

  const updP2N = (i: number, v: string) => setPie2(d => d.map((e,x)=> x===i?{...e,name:v}:e));
  const updP2V = (i: number, v: string) => setPie2(d => d.map((e,x)=> x===i?{...e,value:parseFloat(v)||0}:e));
  const delP2  = (i: number) => setPie2(d => d.filter((_,x)=>x!==i));
  const addP2  = () => setPie2(d => [...d,{name:"New Title",value:5}]);

  const updBul = (i: number, v: string) => setP1Buls(p => p.map((x,idx)=> idx===i?v:x));
  const delBul = (i: number) => setP1Buls(p => p.filter((_,idx)=>idx!==i));
  const addBul = () => setP1Buls(p => [...p,"New bullet point"]);

  const resetPage = (page: 1|2) => { if (page===1) setW1(INIT_P1); else setW2(INIT_P2); };

  const download = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setSaving(true); setPrinting(true);
    await new Promise(r => setTimeout(r, 100));
    try {
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [PAGE_W * 0.75, PAGE_H * 0.75] });
      const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
      for (const [ref, first] of [[page1Ref,true],[page2Ref,false]] as any) {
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
  const wp = (k: string, ws: Record<string,WS>, upd: (k:string)=>(p:Partial<WS>)=>void, d: (k:string)=>()=>void, minW=80, minH=30) => ({
    ws: ws[k], onUpdate: upd(k), onDelete: d(k), printing, minW, minH,
  });

  // ── Pie 1 legend ──────────────────────────────────────────────────────────
  const Pie1Legend = () => (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", paddingLeft: 6, paddingTop: 2, boxSizing: "border-box" }}>
      {!printing && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 8.5, color: "#6b7280", fontWeight: 600 }}>Size:</span>
          <button onClick={() => setP1LegendFs(f => Math.max(7, f-1))} style={{ width:18,height:18,borderRadius:3,border:"1px solid #d1d5db",background:"#f8fafc",color:"#374151",fontSize:12,cursor:"pointer",fontWeight:700,padding:0 }}>−</button>
          <span style={{ fontSize:9,color:"#374151",fontWeight:700,minWidth:20,textAlign:"center" }}>{p1LegendFs.toFixed(0)}</span>
          <button onClick={() => setP1LegendFs(f => Math.min(22, f+1))} style={{ width:18,height:18,borderRadius:3,border:"1px solid #d1d5db",background:"#f8fafc",color:"#374151",fontSize:12,cursor:"pointer",fontWeight:700,padding:0 }}>+</button>
          <SmBtn label="+ Slice" onClick={addP1} bg="#10b981" />
        </div>
      )}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }}>
        {pie1.map((d, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: Math.max(2, p1LegendFs * 0.55) }}>
            <div style={{ width: Math.round(p1LegendFs), height: Math.round(p1LegendFs), background: vc(i), borderRadius: 2, flexShrink: 0, boxShadow: "0 1px 2px rgba(0,0,0,0.18)" }} />
            <RE v={d.name} set={v => updP1N(i,v)} defaultFs={p1LegendFs}
              style={{ color: "#1a3a6e", flex: 1, lineHeight: 1.3, fontWeight: 600 }} />
            <span contentEditable suppressContentEditableWarning
              onBlur={e => updP1V(i, e.currentTarget.innerText.replace('%','').trim())}
              style={{ fontSize: p1LegendFs * 0.9, color: "#374151", fontWeight: 700, outline: "none", cursor: "text", minWidth: 22, textAlign: "right" as const }}
            >{d.value}%</span>
            {!printing && pie1.length > 2 && <DelBtn onClick={() => delP1(i)} />}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", padding: "20px 0" }}>
      {/* Toolbar */}
      <div style={{ maxWidth: PAGE_W, margin: "0 auto 14px", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 700, color: "#1e293b", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 10, color: "#64748b", margin: "2px 0 0" }}>
            Select to drag/resize · Hover any text for bold &amp; font size · + buttons add data · × removes items
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => resetPage(1)} style={{ background:"#e2e8f0",color:"#1e293b",border:"1px solid #cbd5e1",borderRadius:6,padding:"7px 13px",fontWeight:600,fontSize:11,cursor:"pointer" }}>Reset P1</button>
          <button onClick={() => resetPage(2)} style={{ background:"#e2e8f0",color:"#1e293b",border:"1px solid #cbd5e1",borderRadius:6,padding:"7px 13px",fontWeight:600,fontSize:11,cursor:"pointer" }}>Reset P2</button>
          <button onClick={download} disabled={saving}
            style={{ background: saving?"#94a3b8":"#1e293b", color:"#fff", border:"none", borderRadius:8, padding:"9px 22px", fontWeight:700, fontSize:13, cursor: saving?"not-allowed":"pointer", boxShadow:"0 2px 10px rgba(0,0,0,0.25)" }}>
            {saving ? "Generating…" : "⬇ Download PDF"}
          </button>
        </div>
      </div>

      {/* ══════════ PAGE 1 ══════════ */}
      <div ref={page1Ref} style={pageStyle}>
        <img src={`${base}page1.png`} alt="" crossOrigin="anonymous"
          style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"fill",pointerEvents:"none" }} />

        {/* TITLE */}
        <DraggableWidget {...wp("title",w1,upd1,del1,120,22)}>
          <div style={{ background:"rgba(26,58,110,0.92)",padding:"5px 14px",height:"100%",boxSizing:"border-box",display:"flex",alignItems:"center" }}>
            <RE v={p1Title} set={setP1Title} defaultFs={13}
              style={{ color:"#fff",fontWeight:800,letterSpacing:1.4,display:"block" }} />
          </div>
        </DraggableWidget>

        {/* PIE — chart left, legend right */}
        <DraggableWidget {...wp("pie",w1,upd1,del1,180,100)}>
          {(() => {
            const { w, h } = w1.pie;
            const pieW = Math.round(w * 0.46);
            return (
              <div style={{ width:"100%",height:"100%",display:"flex" }}>
                <div style={{ width:pieW,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center" }}>
                  <SvgPie data={pie1} w={pieW} h={h} />
                </div>
                <div style={{ flex:1,overflow:"hidden" }}><Pie1Legend /></div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* AUDIENCE */}
        <DraggableWidget {...wp("audience",w1,upd1,del1,100,60)}>
          <div style={{ width:"100%",height:"100%",display:"flex",flexDirection:"column" }}>
            <div style={{ background:"rgba(26,58,110,0.9)",padding:"6px 10px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0 }}>
              <RE v={p1AudH} set={setP1AudH} defaultFs={11} style={{ color:"#fff",fontWeight:800,letterSpacing:0.5 }} />
              {!printing && <SmBtn label="+ Text" onClick={addBul} bg="#10b981" />}
            </div>
            <div style={{ paddingLeft:8,paddingTop:5,flex:1,overflowY:"auto" }}>
              {p1Buls.map((b,i) => (
                <div key={i} style={{ display:"flex",alignItems:"flex-start",gap:6,marginBottom:8 }}>
                  <div style={{ width:7,height:7,background:vc(i),borderRadius:"50%",marginTop:4,flexShrink:0 }} />
                  <RE v={b} set={v => updBul(i,v)} defaultFs={11} style={{ color:"#1a3a6e",lineHeight:1.6,flex:1 }} />
                  {!printing && p1Buls.length>1 && <DelBtn onClick={() => delBul(i)} />}
                </div>
              ))}
            </div>
          </div>
        </DraggableWidget>
      </div>

      <div style={{ height:28 }} />

      {/* ══════════ PAGE 2 ══════════ */}
      <div ref={page2Ref} style={pageStyle}>
        <img src={`${base}page2.png`} alt="" crossOrigin="anonymous"
          style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"fill",pointerEvents:"none" }} />

        {/* BLURB */}
        <DraggableWidget {...wp("blurb",w2,upd2,del2,120,28)}>
          <div style={{ border:"1px solid rgba(26,58,110,0.18)",borderRadius:4,padding:"5px 10px",background:"rgba(239,246,255,0.7)",height:"100%",boxSizing:"border-box",display:"flex",alignItems:"center" }}>
            <RE v={p2Blurb} set={setP2Blurb} defaultFs={9.5} style={{ color:"#1a3a6e",lineHeight:1.2,fontStyle:"italic",display:"block" }} />
          </div>
        </DraggableWidget>

        {/* BAR CHART (chart only — no inputs) */}
        <DraggableWidget {...wp("bar",w2,upd2,del2,120,60)}>
          {(() => {
            const { w, h } = w2.bar;
            const chartH = Math.max(40, h - 30);
            return (
              <div style={{ width:"100%",height:"100%",display:"flex",flexDirection:"column",overflow:"hidden" }}>
                <div style={{ background:"rgba(26,58,110,0.9)",padding:"4px 10px",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between" }}>
                  <RE v={p2Title} set={setP2Title} defaultFs={10} style={{ color:"#fff",fontWeight:700 }} />
                  {!printing && <SmBtn label="+ Bar" onClick={addB} bg="#10b981" />}
                </div>
                <div style={{ flex:1,overflow:"hidden" }}>
                  <BarChart width={w-2} height={chartH} data={bars} margin={{ top:14,right:4,bottom:34,left:-20 }}>
                    <CartesianGrid strokeDasharray="2 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize:7,fill:"#374151" }} angle={-32} textAnchor="end" height={42} />
                    <YAxis tick={{ fontSize:7.5,fill:"#374151" }} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[4,4,0,0]} label={<BarTopLabel />}>
                      {bars.map((_,i) => <Cell key={i} fill={vc(i)} />)}
                    </Bar>
                  </BarChart>
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* BAR LEGEND (separate movable widget) */}
        <DraggableWidget {...wp("barLegend",w2,upd2,del2,100,50)}>
          <div style={{ width:"100%",height:"100%",background:"rgba(255,255,255,0.92)",border:"1px solid #e2e8f0",borderRadius:4,padding:"4px 6px",boxSizing:"border-box",overflow:"hidden",display:"flex",flexDirection:"column" }}>
            <div style={{ fontSize:8.5,fontWeight:700,color:"#374151",marginBottom:3,flexShrink:0 }}>Bar Data</div>
            <div style={{ overflowY:"auto",flex:1 }}>
              <div style={{ display:"flex",flexWrap:"wrap",gap:"3px 8px" }}>
                {bars.map((d,i) => (
                  <div key={i} style={{ display:"flex",alignItems:"center",gap:3,minWidth:0 }}>
                    <div style={{ width:8,height:8,background:vc(i),borderRadius:1,flexShrink:0 }} />
                    <input value={d.name} onChange={e => updBN(i,e.target.value)}
                      style={{ width:60,fontSize:8,border:"none",background:"transparent",color:"#374151",fontWeight:600,outline:"none" }} />
                    <input type="number" value={d.value} onChange={e => updBV(i,e.target.value)}
                      style={{ width:24,fontSize:8,border:"none",background:"transparent",color:"#374151",fontWeight:700,outline:"none" }} />
                    {!printing && bars.length>2 && <DelBtn onClick={() => delB(i)} />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DraggableWidget>

        {/* PIE2 — chart only */}
        <DraggableWidget {...wp("pie2",w2,upd2,del2,80,80)}>
          {(() => {
            const { w, h } = w2.pie2;
            const titleH = 28;
            const chartH = h - titleH;
            return (
              <div style={{ width:"100%",height:"100%",display:"flex",flexDirection:"column",overflow:"hidden" }}>
                <div style={{ background:"rgba(26,58,110,0.9)",padding:"4px 10px",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between" }}>
                  <RE v={p2TitleRight} set={setP2TitleRight} defaultFs={10} style={{ color:"#fff",fontWeight:700 }} />
                  {!printing && <SmBtn label="+ Slice" onClick={addP2} bg="#10b981" />}
                </div>
                <div style={{ flex:1,display:"flex",alignItems:"center",justifyContent:"center" }}>
                  <SvgPie data={pie2} w={w} h={chartH} />
                </div>
              </div>
            );
          })()}
        </DraggableWidget>

        {/* PIE2 LEGEND — separate movable widget */}
        <DraggableWidget {...wp("pie2Legend",w2,upd2,del2,90,50)}>
          <div style={{ width:"100%",height:"100%",background:"rgba(255,255,255,0.93)",border:"1px solid #e2e8f0",borderRadius:4,padding:"4px 6px",boxSizing:"border-box",display:"flex",flexDirection:"column",overflow:"hidden" }}>
            <div style={{ fontSize:8,fontWeight:700,color:"#1a3a6e",marginBottom:3,flexShrink:0 }}>Legend</div>
            <div style={{ flex:1,overflowY:"auto" }}>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:"3px 5px" }}>
                {pie2.map((d,i) => (
                  <div key={i} style={{ display:"flex",alignItems:"flex-start",gap:3,minWidth:0 }}>
                    <div style={{ width:7,height:7,background:vc(i),borderRadius:1,marginTop:2,flexShrink:0,boxShadow:"0 1px 2px rgba(0,0,0,0.15)" }} />
                    <RE v={d.name} set={v => updP2N(i,v)} defaultFs={7.5}
                      style={{ color:"#1a3a6e",lineHeight:1.15,flex:1,minWidth:0,wordBreak:"break-word" as const }} />
                    <span contentEditable suppressContentEditableWarning
                      onBlur={e => updP2V(i, e.currentTarget.innerText.replace('%','').trim())}
                      style={{ fontSize:7.5,color:"#374151",fontWeight:700,outline:"none",cursor:"text",whiteSpace:"nowrap",flexShrink:0 }}>{d.value}%</span>
                    {!printing && pie2.length>2 && <DelBtn onClick={() => delP2(i)} />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DraggableWidget>
      </div>

      <div style={{ height:32 }} />
    </div>
  );
}
