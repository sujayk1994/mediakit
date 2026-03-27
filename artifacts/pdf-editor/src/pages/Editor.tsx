import React, { useState, useRef, useCallback } from "react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend
} from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const PIE_COLORS_1 = ["#2d4a7a", "#5b8ecf", "#3a6bbf", "#1a3a6e"];
const PIE_COLORS_2 = ["#2d4a7a", "#c9b99a", "#e8e0d0", "#1a3a6e", "#5b8ecf", "#8ab0d8", "#a0522d", "#d4c5a0", "#4a7ab5", "#8fa8cc", "#6d9ec7", "#b8a080"];
const BAR_COLORS = ["#2d4a7a", "#5b8ecf", "#3a6bbf", "#1a3a6e", "#8ab0d8", "#c9b99a", "#a0b8d4", "#4a7ab5"];

function EditableText({
  value,
  onChange,
  className = "",
  style = {},
  tag: Tag = "span",
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  style?: React.CSSProperties;
  tag?: keyof JSX.IntrinsicElements;
}) {
  return (
    <Tag
      contentEditable
      suppressContentEditableWarning
      className={`editable ${className}`}
      style={style}
      onBlur={(e: React.FocusEvent<HTMLElement>) =>
        onChange(e.currentTarget.innerText)
      }
      dangerouslySetInnerHTML={{ __html: value }}
    />
  );
}

const RADIAN = Math.PI / 180;

function CustomPieLabel({
  cx, cy, midAngle, innerRadius, outerRadius, percent, value, name
}: any) {
  const radius = outerRadius + 28;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="#1a3a6e"
      textAnchor={x > cx ? "start" : "end"}
      dominantBaseline="central"
      fontSize={11}
      fontWeight="bold"
    >
      {`${value}%`}
    </text>
  );
}

function CustomBarLabel(props: any) {
  const { x, y, width, value } = props;
  return (
    <text x={x + width / 2} y={y - 4} fill="#1a3a6e" textAnchor="middle" fontSize={10} fontWeight="bold">
      {value}
    </text>
  );
}

interface PieEntry { name: string; value: number; }
interface BarEntry { name: string; value: number; }

export default function Editor() {
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);

  const [downloading, setDownloading] = useState(false);

  const [p1Title, setP1Title] = useState("READERSHIP BY COMPANY SIZE");
  const [p1Subtitle, setP1Subtitle] = useState("ELDERCARE OUTLOOK\nAUDIENCE");
  const [p1Bullet1, setP1Bullet1] = useState("Print Circulation: 75,000");
  const [p1Bullet2, setP1Bullet2] = useState("Digital Circulation: 150,000");
  const [p1Bullet3, setP1Bullet3] = useState("Unique Visitors to the site: 250,000 per month");
  const [p1Bullet4, setP1Bullet4] = useState("Pageviews to the site: 395,000 per month");
  const [p1Bullet5, setP1Bullet5] = useState("Weekly Newsletter subscribers: 85,000");
  const [p1Website, setP1Website] = useState("www.environmentalbusinessoutlook.com");
  const [p1PrintRun, setP1PrintRun] = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p1IndustryTitle, setP1IndustryTitle] = useState("READERSHIP BY INDUSTRY");
  const [p1TitleTitle, setP1TitleTitle] = useState("READERSHIP BY TITLE");
  const [p1Website2, setP1Website2] = useState("www.environmentalbusinessoutlook.com");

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
    { name: "Wealth Management Teams", value: 8 },
    { name: "Fund Managers", value: 4 },
    { name: "Venture Capitalists", value: 3 },
  ]);

  const [pieData2Legend] = useState([
    "CEOs", "CFOs", "CIOs & CTOs", "CPA & Controllers",
    "Accounting Teams", "Finance Managers", "Legal Teams",
    "IT Managers", "Treasurers", "Investment Bankers",
    "Wealth Management Teams", "Fund Managers", "Venture Capitalists"
  ]);

  const updatePieData1 = (idx: number, field: "name" | "value", val: string) => {
    setPieData1(prev => prev.map((d, i) => i === idx ? { ...d, [field]: field === "value" ? parseFloat(val) || 0 : val } : d));
  };

  const updateBarData = (idx: number, field: "name" | "value", val: string) => {
    setBarData(prev => prev.map((d, i) => i === idx ? { ...d, [field]: field === "value" ? parseFloat(val) || 0 : val } : d));
  };

  const updatePieData2 = (idx: number, field: "name" | "value", val: string) => {
    setPieData2(prev => prev.map((d, i) => i === idx ? { ...d, [field]: field === "value" ? parseFloat(val) || 0 : val } : d));
  };

  const downloadPDF = useCallback(async () => {
    if (!page1Ref.current || !page2Ref.current) return;
    setDownloading(true);
    try {
      const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();

      const canvas1 = await html2canvas(page1Ref.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const img1 = canvas1.toDataURL("image/jpeg", 0.95);
      const ratio1 = pdfW / canvas1.width;
      const h1 = canvas1.height * ratio1;
      pdf.addImage(img1, "JPEG", 0, 0, pdfW, Math.min(h1, pdfH));

      pdf.addPage();
      const canvas2 = await html2canvas(page2Ref.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const img2 = canvas2.toDataURL("image/jpeg", 0.95);
      const ratio2 = pdfW / canvas2.width;
      const h2 = canvas2.height * ratio2;
      pdf.addImage(img2, "JPEG", 0, 0, pdfW, Math.min(h2, pdfH));

      pdf.save("business-outlook-report.pdf");
    } finally {
      setDownloading(false);
    }
  }, []);

  const legendColors2 = [
    "#1a3a6e", "#2d4a7a", "#3a6bbf", "#5b8ecf",
    "#8ab0d8", "#c9b99a", "#a0522d", "#d4c5a0",
    "#4a7ab5", "#8fa8cc", "#6d9ec7", "#b8a080", "#e8e0d0"
  ];

  return (
    <div style={{ background: "#e5e7eb", minHeight: "100vh", padding: "32px 0" }}>
      <div className="no-print" style={{ maxWidth: 820, margin: "0 auto 24px auto", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 13px" }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1a3a6e", margin: 0 }}>PDF Report Editor</h1>
          <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>Click any text to edit it. Hover over chart values to update them.</p>
        </div>
        <button
          onClick={downloadPDF}
          disabled={downloading}
          style={{
            background: downloading ? "#94a3b8" : "#1a3a6e",
            color: "white",
            border: "none",
            borderRadius: 8,
            padding: "10px 24px",
            fontWeight: 600,
            fontSize: 14,
            cursor: downloading ? "not-allowed" : "pointer",
            boxShadow: "0 2px 8px rgba(26,58,110,0.3)"
          }}
        >
          {downloading ? "Generating PDF..." : "⬇ Download PDF"}
        </button>
      </div>

      <div className="no-print" style={{ maxWidth: 820, margin: "0 auto 12px auto", padding: "0 13px" }}>
        <div style={{ background: "#dbeafe", borderRadius: 8, padding: "8px 14px", fontSize: 12, color: "#1e40af" }}>
          <strong>Tip:</strong> You can also right-click any chart label/value and edit the numbers directly in the data table below each chart.
        </div>
      </div>

      {/* PAGE 1 */}
      <div ref={page1Ref} className="pdf-page" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        {/* Dark blue header strip */}
        <div style={{ background: "#1a3a6e", height: 8, width: "100%" }} />

        {/* Title bar */}
        <div style={{ background: "#2d4a7a", padding: "14px 32px" }}>
          <EditableText
            value={p1Title}
            onChange={setP1Title}
            style={{ color: "white", fontSize: 18, fontWeight: 700, letterSpacing: 2, display: "block" }}
          />
        </div>

        <div style={{ display: "flex", padding: "24px 32px 0", gap: 24 }}>
          {/* LEFT: Pie chart */}
          <div style={{ flex: "0 0 340px" }}>
            <div style={{ position: "relative", height: 280 }}>
              <PieChart width={320} height={280}>
                <defs>
                  <filter id="shadow3d" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="4" dy="6" stdDeviation="4" floodOpacity="0.35" />
                  </filter>
                </defs>
                <Pie
                  data={pieData1}
                  cx={160}
                  cy={140}
                  outerRadius={110}
                  innerRadius={0}
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={1}
                  dataKey="value"
                  labelLine={false}
                  label={CustomPieLabel}
                  style={{ filter: "url(#shadow3d)" }}
                >
                  {pieData1.map((_, i) => (
                    <Cell
                      key={i}
                      fill={PIE_COLORS_1[i % PIE_COLORS_1.length]}
                      stroke="white"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any) => `${v}%`} />
              </PieChart>
              {/* 3D base ellipse effect */}
              <div style={{
                position: "absolute",
                bottom: 12,
                left: "50%",
                transform: "translateX(-50%)",
                width: 200,
                height: 18,
                background: "rgba(26,58,110,0.12)",
                borderRadius: "50%",
                filter: "blur(6px)",
              }} />
            </div>

            {/* Pie legend */}
            <div style={{ marginTop: 8 }}>
              {pieData1.map((d, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <div style={{ width: 14, height: 14, background: PIE_COLORS_1[i % PIE_COLORS_1.length], borderRadius: 2, flexShrink: 0 }} />
                  <EditableText
                    value={d.name}
                    onChange={v => updatePieData1(i, "name", v)}
                    style={{ fontSize: 11, color: "#1a3a6e" }}
                  />
                  <input
                    type="number"
                    value={d.value}
                    onChange={e => updatePieData1(i, "value", e.target.value)}
                    style={{ width: 44, fontSize: 11, color: "#1a3a6e", fontWeight: 700, border: "1px dashed #93c5fd", borderRadius: 3, padding: "0 2px", background: "#eff6ff" }}
                    className="no-print"
                  />
                  <span style={{ fontSize: 11, color: "#1a3a6e", fontWeight: 700 }}>%</span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: audience info */}
          <div style={{ flex: 1 }}>
            <div style={{ background: "#1a3a6e", padding: "12px 18px", marginBottom: 16 }}>
              <EditableText
                value={p1Subtitle}
                onChange={setP1Subtitle}
                style={{ color: "white", fontSize: 14, fontWeight: 700, whiteSpace: "pre-line", display: "block" }}
              />
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {[
                [p1Bullet1, setP1Bullet1],
                [p1Bullet2, setP1Bullet2],
                [p1Bullet3, setP1Bullet3],
                [p1Bullet4, setP1Bullet4],
                [p1Bullet5, setP1Bullet5],
              ].map(([val, setter]: any, idx) => (
                <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 8, height: 8, background: "#1a3a6e", borderRadius: "50%", marginTop: 4, flexShrink: 0 }} />
                  <EditableText
                    value={val}
                    onChange={setter}
                    style={{ fontSize: 13, color: "#222", lineHeight: 1.5 }}
                  />
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 16, borderTop: "2px solid #1a3a6e", paddingTop: 10 }}>
              <EditableText
                value={p1Website}
                onChange={setP1Website}
                style={{ fontSize: 12, color: "#1a3a6e", fontWeight: 600 }}
              />
            </div>
          </div>
        </div>

        {/* Bottom section: bar chart + pie chart 2 */}
        <div style={{ padding: "20px 32px 0", display: "flex", gap: 16 }}>
          {/* Left: bar chart */}
          <div style={{ flex: "0 0 420px" }}>
            <div style={{ background: "#1a3a6e", display: "inline-block", padding: "6px 14px", marginBottom: 10 }}>
              <EditableText
                value={p1IndustryTitle}
                onChange={setP1IndustryTitle}
                style={{ color: "white", fontSize: 13, fontWeight: 700 }}
              />
            </div>
            <div style={{ position: "relative", height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 16, right: 10, bottom: 4, left: -20 }}>
                  <defs>
                    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5b8ecf" />
                      <stop offset="100%" stopColor="#1a3a6e" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e0e0e0" />
                  <XAxis dataKey="name" tick={{ fontSize: 8.5, fill: "#1a3a6e" }} angle={-25} textAnchor="end" height={42} />
                  <YAxis tick={{ fontSize: 10, fill: "#1a3a6e" }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="url(#barGrad)" radius={[3, 3, 0, 0]} label={<CustomBarLabel />}>
                    {barData.map((_, i) => (
                      <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Bar data editor */}
            <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
              {barData.map((d, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 3, background: "#eff6ff", borderRadius: 4, padding: "2px 6px", border: "1px dashed #93c5fd" }}>
                  <span style={{ fontSize: 9, color: "#1a3a6e", maxWidth: 60, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                  <input
                    type="number"
                    value={d.value}
                    onChange={e => updateBarData(i, "value", e.target.value)}
                    style={{ width: 36, fontSize: 10, border: "none", background: "transparent", color: "#1a3a6e", fontWeight: 700 }}
                  />
                </div>
              ))}
            </div>

            <div style={{ marginTop: 10 }}>
              <EditableText
                value={p1PrintRun}
                onChange={setP1PrintRun}
                style={{ fontSize: 11, color: "#1a3a6e", lineHeight: 1.5, fontStyle: "italic" }}
              />
            </div>
          </div>

          {/* Right: title pie chart */}
          <div style={{ flex: 1 }}>
            <div style={{ textAlign: "right", marginBottom: 6 }}>
              <div style={{ background: "#1a3a6e", display: "inline-block", padding: "6px 14px" }}>
                <EditableText
                  value={p1TitleTitle}
                  onChange={setP1TitleTitle}
                  style={{ color: "white", fontSize: 13, fontWeight: 700 }}
                />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
              <div style={{ flex: 1, height: 200, position: "relative" }}>
                <PieChart width={180} height={200}>
                  <defs>
                    <filter id="shadow3d2" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="3" dy="5" stdDeviation="3" floodOpacity="0.3" />
                    </filter>
                  </defs>
                  <Pie
                    data={pieData2}
                    cx={90}
                    cy={100}
                    outerRadius={80}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={0.5}
                    dataKey="value"
                    labelLine={false}
                    style={{ filter: "url(#shadow3d2)" }}
                  >
                    {pieData2.map((_, i) => (
                      <Cell
                        key={i}
                        fill={legendColors2[i % legendColors2.length]}
                        stroke="white"
                        strokeWidth={1.5}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any, name: any) => [`${v}%`, name]} />
                </PieChart>
                <div style={{
                  position: "absolute",
                  bottom: 2,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 160,
                  height: 14,
                  background: "rgba(26,58,110,0.1)",
                  borderRadius: "50%",
                  filter: "blur(5px)",
                }} />
              </div>

              {/* Legend */}
              <div style={{ width: 110 }}>
                {pieData2Legend.map((label, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 3 }}>
                    <div style={{ width: 10, height: 10, background: legendColors2[i % legendColors2.length], borderRadius: 1, flexShrink: 0 }} />
                    <span style={{ fontSize: 9, color: "#222", lineHeight: 1.2 }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pie2 value editor */}
            <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
              {pieData2.map((d, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 2, background: "#eff6ff", borderRadius: 3, padding: "1px 4px", border: "1px dashed #93c5fd" }}>
                  <span style={{ fontSize: 8, color: "#1a3a6e", maxWidth: 48, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name.split(" ")[0]}</span>
                  <input
                    type="number"
                    value={d.value}
                    onChange={e => updatePieData2(i, "value", e.target.value)}
                    style={{ width: 28, fontSize: 9, border: "none", background: "transparent", color: "#1a3a6e", fontWeight: 700 }}
                  />
                  <span style={{ fontSize: 8 }}>%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "#1a3a6e", padding: "8px 32px", display: "flex", justifyContent: "flex-end" }}>
          <EditableText
            value={p1Website2}
            onChange={setP1Website2}
            style={{ color: "white", fontSize: 11 }}
          />
        </div>
      </div>

      {/* Spacer */}
      <div style={{ height: 40 }} />

      {/* PAGE 2 - duplicate/second page placeholder — same layout variation */}
      <Page2
        page2Ref={page2Ref}
        pieData1={pieData1}
        updatePieData1={updatePieData1}
        barData={barData}
        updateBarData={updateBarData}
        pieData2={pieData2}
        updatePieData2={updatePieData2}
        pieData2Legend={pieData2Legend}
        legendColors2={legendColors2}
      />

      <div style={{ height: 40 }} />
    </div>
  );
}

function Page2({
  page2Ref, pieData1, updatePieData1, barData, updateBarData, pieData2, updatePieData2, pieData2Legend, legendColors2
}: any) {
  const [p2Title, setP2Title] = useState("READERSHIP BY COMPANY SIZE");
  const [p2Intro, setP2Intro] = useState("We are maintaining a print run of 75,000 copies and circulating to senior decision makers in a variety of industries including Cloud, IoT, and Medical to name a few.");
  const [p2IndustryTitle, setP2IndustryTitle] = useState("READERSHIP BY INDUSTRY");
  const [p2TitleTitle, setP2TitleTitle] = useState("READERSHIP BY TITLE");
  const [p2Website, setP2Website] = useState("www.environmentalbusinessoutlook.com");

  return (
    <div ref={page2Ref} className="pdf-page" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ background: "#1a3a6e", height: 8, width: "100%" }} />
      <div style={{ background: "#2d4a7a", padding: "14px 32px" }}>
        <EditableText
          value={p2Title}
          onChange={setP2Title}
          style={{ color: "white", fontSize: 18, fontWeight: 700, letterSpacing: 2, display: "block" }}
        />
      </div>

      <div style={{ padding: "24px 32px 0" }}>
        <EditableText
          value={p2Intro}
          onChange={setP2Intro}
          style={{ fontSize: 13, color: "#1a3a6e", lineHeight: 1.6, fontStyle: "italic", display: "block", marginBottom: 24 }}
        />

        <div style={{ display: "flex", gap: 24 }}>
          {/* Bar Chart */}
          <div style={{ flex: "0 0 420px" }}>
            <div style={{ background: "#1a3a6e", display: "inline-block", padding: "6px 14px", marginBottom: 10 }}>
              <EditableText
                value={p2IndustryTitle}
                onChange={setP2IndustryTitle}
                style={{ color: "white", fontSize: 13, fontWeight: 700 }}
              />
            </div>
            <div style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 16, right: 10, bottom: 8, left: -20 }}>
                  <defs>
                    <linearGradient id="barGrad2" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5b8ecf" />
                      <stop offset="100%" stopColor="#1a3a6e" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e0e0e0" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#1a3a6e" }} angle={-30} textAnchor="end" height={44} />
                  <YAxis tick={{ fontSize: 10, fill: "#1a3a6e" }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="url(#barGrad2)" radius={[4, 4, 0, 0]} label={<CustomBarLabel />}>
                    {barData.map((_, i: number) => (
                      <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Company Size pie */}
          <div style={{ flex: 1 }}>
            <div style={{ height: 240, position: "relative" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs>
                    <filter id="shadow3d3" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="4" dy="6" stdDeviation="4" floodOpacity="0.3" />
                    </filter>
                  </defs>
                  <Pie
                    data={pieData1}
                    cx="50%"
                    cy="50%"
                    outerRadius={88}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={1}
                    dataKey="value"
                    labelLine={false}
                    label={CustomPieLabel}
                    style={{ filter: "url(#shadow3d3)" }}
                  >
                    {pieData1.map((_: any, i: number) => (
                      <Cell key={i} fill={PIE_COLORS_1[i % PIE_COLORS_1.length]} stroke="white" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => `${v}%`} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{
                position: "absolute", bottom: 4, left: "50%",
                transform: "translateX(-50%)", width: 176, height: 16,
                background: "rgba(26,58,110,0.1)", borderRadius: "50%", filter: "blur(5px)",
              }} />
            </div>
            {pieData1.map((d: any, i: number) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <div style={{ width: 12, height: 12, background: PIE_COLORS_1[i % PIE_COLORS_1.length], borderRadius: 2, flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: "#1a3a6e" }}>{d.name}</span>
                <span style={{ fontSize: 11, color: "#1a3a6e", fontWeight: 700 }}>{d.value}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Title pie on page 2 */}
        <div style={{ marginTop: 24 }}>
          <div style={{ background: "#1a3a6e", display: "inline-block", padding: "6px 14px", marginBottom: 10 }}>
            <EditableText
              value={p2TitleTitle}
              onChange={setP2TitleTitle}
              style={{ color: "white", fontSize: 13, fontWeight: 700 }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
            <div style={{ flex: 1, height: 200, position: "relative" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs>
                    <filter id="shadow3d4" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="3" dy="5" stdDeviation="3" floodOpacity="0.3" />
                    </filter>
                  </defs>
                  <Pie
                    data={pieData2}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={0.5}
                    dataKey="value"
                    labelLine={false}
                    style={{ filter: "url(#shadow3d4)" }}
                  >
                    {pieData2.map((_: any, i: number) => (
                      <Cell key={i} fill={legendColors2[i % legendColors2.length]} stroke="white" strokeWidth={1.5} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any, name: any) => [`${v}%`, name]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{
                position: "absolute", bottom: 2, left: "50%",
                transform: "translateX(-50%)", width: 160, height: 14,
                background: "rgba(26,58,110,0.1)", borderRadius: "50%", filter: "blur(5px)",
              }} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxWidth: 300 }}>
              {pieData2Legend.map((label: string, i: number) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 140 }}>
                  <div style={{ width: 10, height: 10, background: legendColors2[i % legendColors2.length], borderRadius: 1, flexShrink: 0 }} />
                  <span style={{ fontSize: 10, color: "#222" }}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "#1a3a6e", padding: "8px 32px", display: "flex", justifyContent: "flex-end" }}>
        <EditableText
          value={p2Website}
          onChange={setP2Website}
          style={{ color: "white", fontSize: 11 }}
        />
      </div>
    </div>
  );
}
