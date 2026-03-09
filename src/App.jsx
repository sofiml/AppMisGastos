import { useState, useEffect } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;0,700;0,800;0,900;1,400&display=swap');`;
const FONT_PRIMARY = `'Google Sans', 'Product Sans', 'Montserrat', sans-serif`;
const FONT_SECONDARY = `'Montserrat', sans-serif`;

const MODEL = "claude-sonnet-4-20250514";

const CATEGORY_COLORS = {
  "Comida": "#16a34a", "Transporte": "#0891b2", "Entretenimiento": "#7c3aed",
  "Salud": "#dc2626", "Ropa": "#d97706", "Hogar": "#9333ea",
  "Educación": "#0284c7", "Tecnología": "#475569", "Servicios": "#b45309", "Otros": "#6b7280",
};
const getColor = (cat) => CATEGORY_COLORS[cat] || "#15803d";

function formatARS(n) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
}
function getMonthKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
}
function getMonthLabel(k) {
  const [y, m] = k.split("-");
  return `${["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"][+m - 1]} ${y}`;
}

async function classifyExpense(desc, amount, existing) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 50,
      messages: [{
        role: "user",
        content: `Clasifica este gasto personal en Argentina en UNA categoría (máx 2 palabras, español). ${existing.length ? `Categorías existentes: ${existing.join(", ")}.` : ""} Si encaja en una existente, úsala. Si no, crea una nueva. Solo responde el nombre de la categoría, sin puntuación.\nGasto: "${desc}" por $${amount}`,
      }],
    }),
  });
  const data = await res.json();
  return (data.content?.[0]?.text || "Otros").trim().replace(/[""".,]/g, "");
}

async function generateComparison(currentMonth, currentTotals, currentTotal, prevMonth, prevTotals, prevTotal) {
  const diff = currentTotal - prevTotal;
  const catDiffs = {};
  const allCats = new Set([...Object.keys(currentTotals), ...Object.keys(prevTotals)]);
  allCats.forEach(cat => {
    catDiffs[cat] = (currentTotals[cat] || 0) - (prevTotals[cat] || 0);
  });
  const topIncrease = Object.entries(catDiffs).sort((a, b) => b[1] - a[1])[0];
  const topDecrease = Object.entries(catDiffs).sort((a, b) => a[1] - b[1])[0];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 300,
      messages: [{
        role: "user",
        content: `Sos un asistente financiero personal amigable en Argentina. Analizá la comparativa de gastos entre dos meses y generá un reporte breve, cálido y motivador en español rioplatense (tuteá).

Mes actual: ${getMonthLabel(currentMonth)} — Total: $${currentTotal.toFixed(0)}
Mes anterior: ${getMonthLabel(prevMonth)} — Total: $${prevTotal.toFixed(0)}
Diferencia total: ${diff >= 0 ? "+" : ""}$${diff.toFixed(0)}

Gastos por categoría este mes: ${JSON.stringify(currentTotals)}
Gastos por categoría mes anterior: ${JSON.stringify(prevTotals)}

Categoría con mayor aumento: ${topIncrease ? `${topIncrease[0]} (+$${topIncrease[1].toFixed(0)})` : "ninguna"}
Categoría con mayor reducción: ${topDecrease && topDecrease[1] < 0 ? `${topDecrease[0]} (-$${Math.abs(topDecrease[1]).toFixed(0)})` : "ninguna"}

Generá un análisis de 3 a 4 oraciones que incluya:
1. Si gastaste más o menos que el mes anterior y cuánto
2. En qué categoría bajaste más (si aplica) — mencionalo como logro
3. En qué categoría subiste más (si aplica) — dalo como dato, no como crítica
4. Un consejo o reflexión corta y alentadora

Respondé SOLO el texto del análisis, sin títulos ni bullets.`,
      }],
    }),
  });
  const data = await res.json();
  return (data.content?.[0]?.text || "").trim();
}

// Returns true if date is a weekend (Sat/Sun)
function isWeekend(d) { const day = d.getDay(); return day === 0 || day === 6; }

// Returns all business days of a given year/month
function getBusinessDays(year, month) {
  const days = [];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    if (!isWeekend(date)) days.push(date);
  }
  return days;
}

// Returns the second-to-last business day of a given year/month
function getSecondToLastBusinessDay(year, month) {
  const bdays = getBusinessDays(year, month);
  return bdays.length >= 2 ? bdays[bdays.length - 2] : bdays[bdays.length - 1];
}

// Returns the last business day of a given year/month
function getLastBusinessDay(year, month) {
  const bdays = getBusinessDays(year, month);
  return bdays[bdays.length - 1];
}

// Check if today is >= second-to-last business day of the month
function shouldAutoClose() {
  const today = new Date();
  const cutoff = getSecondToLastBusinessDay(today.getFullYear(), today.getMonth());
  return today.getDate() >= cutoff.getDate();
}

// Check if today is >= last business day (new cycle starts)
function isNewCycleDay() {
  const today = new Date();
  const lastBDay = getLastBusinessDay(today.getFullYear(), today.getMonth());
  return today.getDate() >= lastBDay.getDate();
}

// Get the active cycle month key: if new cycle started, it's next month; otherwise current month
function getActiveCycleMonthKey() {
  const today = new Date();
  if (isNewCycleDay()) {
    // New cycle: next month
    const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    return getMonthKey(next);
  }
  return getMonthKey(today);
}

// Credit card closing day rule based on days in month:
// 31 days → day 26 | 30 → 25 | 29 → 24 | 28 → 23
function getCardClosingDay(year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return daysInMonth - 5;
}

// Given a purchase date, return the Date of the first day of the billing month.
// If day of purchase > closing day → first cuota falls in NEXT month.
// If day of purchase <= closing day → first cuota falls in THIS month.
function getFirstCuotaStartDate(purchaseDate) {
  const d = new Date(purchaseDate);
  const year = d.getFullYear();
  const month = d.getMonth();
  const day = d.getDate();
  const closingDay = getCardClosingDay(year, month);
  if (day > closingDay) {
    return new Date(year, month + 1, 1);
  }
  return new Date(year, month, 1);
}

const G = "#16a34a";
const G2 = "#22c55e";
const GL = "#dcfce7";
const BG = "#ffffff";
const CARD = "#ffffff";
const TEXT = "#14532d";
const MUTED = "#6b7280";
const BORDER = "#bbf7d0";

const PROFILES = {
  personal: { key: "personal", label: "Personal", emoji: "👤", color: "#16a34a", colorLight: "#dcfce7", colorBorder: "#bbf7d0" },
  loppi:    { key: "loppi",    label: "Loppi",    emoji: "🛍️", color: "#7c3aed", colorLight: "#ede9fe", colorBorder: "#c4b5fd" },
};

export default function App() {
  const [profile, setProfile] = useState(() => localStorage.getItem("mg_profile") || "personal");

  const P = PROFILES[profile];
  const storageKey = `mg_exp_${profile}`;
  const closedKey  = `mg_closed_${profile}`;

  const [expenses, setExpenses] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
  });
  const [closed, setClosed] = useState(() => {
    try { return JSON.parse(localStorage.getItem(closedKey) || "[]"); } catch { return []; }
  });
  const [screen, setScreen] = useState("home");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState(null);
  const [selMonth, setSelMonth] = useState(getMonthKey(new Date()));
  const [comparison, setComparison] = useState(null);
  const [compLoading, setCompLoading] = useState(false);

  // Reload data when profile switches
  useEffect(() => {
    localStorage.setItem("mg_profile", profile);
    try { setExpenses(JSON.parse(localStorage.getItem(`mg_exp_${profile}`) || "[]")); } catch { setExpenses([]); }
    try { setClosed(JSON.parse(localStorage.getItem(`mg_closed_${profile}`) || "[]")); } catch { setClosed([]); }
    setScreen("home"); setAmount(""); setDesc(""); setFlash(null); setComparison(null);
    setSelMonth(getMonthKey(new Date()));
  }, [profile]);

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(expenses)); }, [expenses]);
  useEffect(() => { localStorage.setItem(closedKey, JSON.stringify(closed)); }, [closed]);

  // Auto-close: on mount and daily, check if current month should be closed
  useEffect(() => {
    const today = new Date();
    const currentMonthKey = getMonthKey(today);
    if (shouldAutoClose() && !closed.includes(currentMonthKey)) {
      setClosed(p => {
        if (p.includes(currentMonthKey)) return p;
        return [...p, currentMonthKey];
      });
    }
  }, []);

  // Active cycle: last business day starts new month cycle
  const activeCycleMonth = getActiveCycleMonthKey();
  const today = new Date();
  const secondToLast = getSecondToLastBusinessDay(today.getFullYear(), today.getMonth());
  const lastBDay = getLastBusinessDay(today.getFullYear(), today.getMonth());
  const daysUntilClose = secondToLast.getDate() - today.getDate();
  const cycleStartedToday = isNewCycleDay() && today.getDate() === lastBDay.getDate();

  const allCats = [...new Set(expenses.map(e => e.category))];
  const allMonths = [...new Set(expenses.map(e => getMonthKey(e.date)))].sort().reverse();
  const thisMonth = getMonthKey(new Date());
  const activeCycleTotal = expenses.filter(e => getMonthKey(e.date) === activeCycleMonth).reduce((s, e) => s + e.amount, 0);

  const [isCuotas, setIsCuotas] = useState(false);
  const [cuotas, setCuotas] = useState("3");
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));

  const handleAdd = async () => {
    const num = parseFloat(amount.replace(",", "."));
    if (!desc.trim() || isNaN(num) || num <= 0) return;
    setLoading(true);
    try {
      const totalAmount = num;
      const numCuotas = isCuotas ? Math.max(1, parseInt(cuotas) || 1) : 1;
      const cuotaAmount = parseFloat((totalAmount / numCuotas).toFixed(2));
      const category = await classifyExpense(desc, totalAmount, allCats);

      // Determine starting month using card closing day rule
      const firstMonthStart = isCuotas
        ? getFirstCuotaStartDate(purchaseDate)
        : new Date(purchaseDate);

      const newExps = Array.from({ length: numCuotas }, (_, i) => {
        const d = isCuotas
          ? new Date(firstMonthStart.getFullYear(), firstMonthStart.getMonth() + i, 15)
          : new Date(purchaseDate);
        return {
          id: Date.now() + i,
          description: numCuotas > 1 ? `${desc.trim()} (cuota ${i + 1}/${numCuotas})` : desc.trim(),
          amount: cuotaAmount,
          category,
          date: d.toISOString(),
          isCuota: numCuotas > 1,
          cuotaTotal: numCuotas,
          cuotaNum: i + 1,
        };
      });

      setExpenses(p => [...newExps, ...p]);
      setFlash({ ...newExps[0], description: desc.trim(), amount: totalAmount, cuotaAmount, numCuotas, firstMonth: firstMonthStart });
      setTimeout(() => setFlash(null), 4000);
      setAmount(""); setDesc(""); setIsCuotas(false); setCuotas("3");
      setPurchaseDate(new Date().toISOString().slice(0, 10));
    } catch {
      alert("Error al conectar con IA. Revisá tu conexión.");
    }
    setLoading(false);
  };

  const monthExp = expenses.filter(e => getMonthKey(e.date) === selMonth);
  const catTotals = monthExp.reduce((a, e) => { a[e.category] = (a[e.category] || 0) + e.amount; return a; }, {});
  const totalM = monthExp.reduce((s, e) => s + e.amount, 0);
  const pieData = Object.entries(catTotals).map(([name, value]) => ({ name, value }));
  const monthlyBar = [...new Set(expenses.map(e => getMonthKey(e.date)))].sort().slice(-5).map(m => ({
    mes: getMonthLabel(m).slice(0, 3),
    total: expenses.filter(e => getMonthKey(e.date) === m).reduce((s, e) => s + e.amount, 0),
  }));

  // Previous month calculation
  const sortedMonths = [...new Set(expenses.map(e => getMonthKey(e.date)))].sort();
  const selMonthIdx = sortedMonths.indexOf(selMonth);
  const prevMonth = selMonthIdx > 0 ? sortedMonths[selMonthIdx - 1] : null;
  const prevMonthExp = prevMonth ? expenses.filter(e => getMonthKey(e.date) === prevMonth) : [];
  const prevCatTotals = prevMonthExp.reduce((a, e) => { a[e.category] = (a[e.category] || 0) + e.amount; return a; }, {});
  const prevTotal = prevMonthExp.reduce((s, e) => s + e.amount, 0);
  const totalDiff = prevMonth ? totalM - prevTotal : null;

  const handleGenerateComparison = async () => {
    if (!prevMonth || monthExp.length === 0) return;
    setCompLoading(true);
    setComparison(null);
    try {
      const text = await generateComparison(selMonth, catTotals, totalM, prevMonth, prevCatTotals, prevTotal);
      setComparison(text);
    } catch {
      setComparison("No se pudo generar el análisis. Revisá tu conexión.");
    }
    setCompLoading(false);
  };

  const CTIP = ({ active, payload }) => active && payload?.length ? (
    <div style={{ background: CARD, border: `1px solid ${P.colorBorder}`, borderRadius: 10, padding: "8px 14px", boxShadow: "0 4px 16px rgba(0,0,0,0.1)" }}>
      <p style={{ color: TEXT, margin: 0, fontSize: 12, fontWeight: 700 }}>{payload[0].name || "Total"}</p>
      <p style={{ color: P.color, margin: 0, fontWeight: 800 }}>{formatARS(payload[0].value)}</p>
    </div>
  ) : null;

  const ProfileBar = () => (
    <div style={{ position: "fixed", top: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 430, zIndex: 200, background: CARD, borderBottom: `1.5px solid #f3f4f6`, padding: "10px 20px", display: "flex", gap: 8, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
      {Object.values(PROFILES).map(prof => (
        <button key={prof.key} onClick={() => setProfile(prof.key)} style={{
          flex: 1, padding: "9px 0", border: `1.5px solid ${profile === prof.key ? prof.color : "#e5e7eb"}`,
          borderRadius: 12, background: profile === prof.key ? prof.color : "#f9fafb",
          color: profile === prof.key ? "#fff" : MUTED,
          fontSize: 13, fontWeight: 800, cursor: "pointer", transition: "all 0.2s",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          boxShadow: profile === prof.key ? `0 3px 12px ${prof.color}40` : "none",
        }}>
          <span>{prof.emoji}</span> {prof.label}
        </button>
      ))}
    </div>
  );

  const Nav = () => (
    <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 430, background: CARD, borderTop: `1.5px solid ${P.colorBorder}`, display: "flex", zIndex: 100, boxShadow: "0 -4px 24px rgba(0,0,0,0.06)" }}>
      {[{ id: "home", icon: "＋", label: "Agregar" }, { id: "list", icon: "≡", label: "Gastos" }, { id: "reports", icon: "◎", label: "Reportes" }].map(t => (
        <button key={t.id} onClick={() => setScreen(t.id)} style={{ flex: 1, padding: "12px 0 10px", border: "none", background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
          <span style={{ fontSize: 20, color: screen === t.id ? P.color : "#9ca3af", fontWeight: 900 }}>{t.icon}</span>
          <span style={{ fontSize: 10, fontWeight: 800, color: screen === t.id ? P.color : "#9ca3af", textTransform: "uppercase", letterSpacing: 0.5 }}>{t.label}</span>
          {screen === t.id && <div style={{ width: 24, height: 3, background: P.color, borderRadius: 2 }} />}
        </button>
      ))}
    </div>
  );

  // ── HOME ──
  if (screen === "home") return (
    <div style={{ minHeight: "100vh", background: BG, maxWidth: 430, margin: "0 auto", fontFamily: FONT_PRIMARY, paddingBottom: 80, paddingTop: 58 }}>
      <ProfileBar />

      {/* Header */}
      <div style={{ padding: "28px 28px 0" }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 1.5 }}>
          {profile === "loppi" ? "Loppi 🛍️ — Gastos del emprendimiento" : "Financieramente responsable 💵"}
        </p>
        <p style={{ margin: "5px 0 0", fontSize: 12, color: MUTED }}>
          {new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <p style={{ margin: "5px 0 0", fontSize: 13, fontWeight: 700, color: P.color }}>
          Ciclo activo: {getMonthLabel(activeCycleMonth).split(" ")[0]}
        </p>
      </div>

      {/* Cycle status banner */}
      {cycleStartedToday ? (
        <div style={{ margin: "16px 28px 0", background: P.colorLight, border: `1.5px solid #86efac`, borderRadius: 14, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>🎉</span>
          <div>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: P.color }}>¡Nuevo ciclo iniciado!</p>
            <p style={{ margin: "2px 0 0", fontSize: 11, color: MUTED }}>El mes anterior se cerró automáticamente</p>
          </div>
        </div>
      ) : daysUntilClose === 0 ? (
        <div style={{ margin: "16px 28px 0", background: "#fffbeb", border: `1.5px solid #fcd34d`, borderRadius: 14, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>⏳</span>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: "#92400e" }}>El ciclo cierra hoy</p>
            <p style={{ margin: "2px 0 0", fontSize: 11, color: "#a16207" }}>Mañana inicia el nuevo ciclo</p>
          </div>
        </div>
      ) : daysUntilClose > 0 && daysUntilClose <= 3 ? (
        <div style={{ margin: "16px 28px 0", background: "#fff7ed", border: `1.5px solid #fed7aa`, borderRadius: 14, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>📅</span>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: "#9a3412" }}>Cierre en {daysUntilClose} día{daysUntilClose > 1 ? "s" : ""}</p>
            <p style={{ margin: "2px 0 0", fontSize: 11, color: "#c2410c" }}>El {secondToLast.toLocaleDateString("es-AR", { weekday: "long", day: "numeric" })} se cierra el ciclo</p>
          </div>
        </div>
      ) : null}

      {/* Flash confirmación */}
      {flash && (
        <div style={{ margin: "20px 28px 0", background: P.colorLight, border: `1px solid #86efac`, borderRadius: 14, padding: "14px 18px", animation: "fadeIn 0.3s ease" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <p style={{ margin: "0 0 5px", fontSize: 13, fontWeight: 700, color: TEXT }}>{flash.description}</p>
              <span style={{ fontSize: 11, background: getColor(flash.category) + "22", color: getColor(flash.category), padding: "2px 9px", borderRadius: 10, fontWeight: 700 }}>{flash.category}</span>
            </div>
            <p style={{ margin: 0, fontWeight: 900, color: P.color, fontSize: 19 }}>{formatARS(flash.amount)}</p>
          </div>
          {flash.numCuotas > 1 && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid #86efac`, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 14 }}>📅</span>
              <p style={{ margin: 0, fontSize: 12, color: TEXT }}>
                <strong>{flash.numCuotas} cuotas</strong> de <strong>{formatARS(flash.cuotaAmount)}</strong>/mes
                {flash.firstMonth && <> · Primera en <strong>{getMonthLabel(getMonthKey(flash.firstMonth))}</strong></>}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Formulario principal */}
      <div style={{ padding: "32px 28px 0" }}>

        {/* Monto */}
        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 1 }}>Monto</p>
        <div style={{ position: "relative", marginBottom: 16 }}>
          <span style={{ position: "absolute", left: 20, top: "50%", transform: "translateY(-50%)", fontSize: 28, fontWeight: 900, color: amount ? TEXT : "#d1d5db", pointerEvents: "none" }}>$</span>
          <input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="0"
            style={{
              width: "100%",
              padding: "22px 20px 22px 48px",
              background: CARD,
              border: `2px solid ${amount ? P.color : P.colorBorder}`,
              borderRadius: 18,
              color: TEXT,
              fontSize: 36,
              fontWeight: 900,
              outline: "none",
              boxSizing: "border-box",
              fontFamily: FONT_PRIMARY,
              boxShadow: amount ? `0 0 0 4px ${P.colorLight}` : "0 2px 12px rgba(0,0,0,0.04)",
              transition: "all 0.2s",
              appearance: "none",
              MozAppearance: "textfield",
            }}
          />
        </div>

        {/* Descripción */}
        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 1 }}>¿En qué gastaste?</p>
        <textarea
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder="Ej: almuerzo con compañeros, Uber al aeropuerto, zapatillas..."
          rows={3}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleAdd(); } }}
          style={{
            width: "100%",
            padding: "18px 20px",
            background: CARD,
            border: `2px solid ${desc ? P.color : P.colorBorder}`,
            borderRadius: 18,
            color: TEXT,
            fontSize: 16,
            outline: "none",
            resize: "none",
            boxSizing: "border-box",
            fontFamily: FONT_SECONDARY,
            lineHeight: 1.6,
            boxShadow: desc ? `0 0 0 4px ${P.colorLight}` : "0 2px 12px rgba(0,0,0,0.04)",
            transition: "all 0.2s",
          }}
        />

        {/* Cuotas toggle */}
        <div style={{ marginTop: 14, marginBottom: 4 }}>
          <button
            onClick={() => setIsCuotas(p => !p)}
            style={{
              display: "flex", alignItems: "center", gap: 10,
              background: isCuotas ? GL : "#f9fafb",
              border: `1.5px solid ${isCuotas ? "#86efac" : "#e5e7eb"}`,
              borderRadius: 14, padding: "12px 16px", cursor: "pointer",
              width: "100%", transition: "all 0.2s",
            }}
          >
            <div style={{
              width: 38, height: 22, borderRadius: 11,
              background: isCuotas ? P.color : "#d1d5db",
              position: "relative", transition: "background 0.2s", flexShrink: 0,
            }}>
              <div style={{
                position: "absolute", top: 3, left: isCuotas ? 19 : 3,
                width: 16, height: 16, borderRadius: "50%", background: "#fff",
                transition: "left 0.2s", boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
              }} />
            </div>
            <div style={{ textAlign: "left" }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: isCuotas ? P.color : MUTED }}>Pago en cuotas</p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>El monto se divide por mes automáticamente</p>
            </div>
          </button>

          {isCuotas && (
            <div style={{ marginTop: 10, background: P.colorLight, border: `1.5px solid #86efac`, borderRadius: 14, padding: "14px 16px" }}>
              <p style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 0.5 }}>Cantidad de cuotas</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                {["2","3","6","9","12","18","24"].map(n => (
                  <button key={n} onClick={() => setCuotas(n)} style={{
                    padding: "10px 16px", border: `1.5px solid ${cuotas === n ? P.color : P.colorBorder}`,
                    borderRadius: 10, background: cuotas === n ? P.color : CARD,
                    color: cuotas === n ? "#fff" : TEXT,
                    fontSize: 14, fontWeight: 800, cursor: "pointer", transition: "all 0.15s",
                  }}>{n}x</button>
                ))}
              </div>

              <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 0.5 }}>Fecha de compra</p>
              <input
                type="date"
                value={purchaseDate}
                onChange={e => setPurchaseDate(e.target.value)}
                style={{
                  width: "100%", padding: "10px 14px", background: CARD,
                  border: `1.5px solid #86efac`, borderRadius: 10,
                  color: TEXT, fontSize: 14, fontWeight: 600, outline: "none",
                  boxSizing: "border-box", marginBottom: 12,
                }}
              />

              {/* Preview: closing day + which month first cuota lands */}
              {purchaseDate && (() => {
                const pd = new Date(purchaseDate);
                const closingDay = getCardClosingDay(pd.getFullYear(), pd.getMonth());
                const firstStart = getFirstCuotaStartDate(purchaseDate);
                const afterClosing = pd.getDate() > closingDay;
                return (
                  <div style={{ background: CARD, borderRadius: 10, padding: "10px 14px", marginBottom: 12 }}>
                    <p style={{ margin: "0 0 4px", fontSize: 11, color: MUTED }}>
                      Cierre de este mes: día <strong>{closingDay}</strong>
                      {" · "}Compraste el día <strong>{pd.getDate()}</strong>
                      {" · "}
                      <span style={{ color: afterClosing ? "#d97706" : P.color, fontWeight: 700 }}>
                        {afterClosing ? "después del cierre" : "antes del cierre"}
                      </span>
                    </p>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: TEXT }}>
                      Primera cuota: <span style={{ color: P.color }}>{getMonthLabel(getMonthKey(firstStart))}</span>
                    </p>
                  </div>
                );
              })()}

              {amount && parseFloat(amount) > 0 && (
                <div style={{ padding: "10px 14px", background: CARD, borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <p style={{ margin: 0, fontSize: 12, color: MUTED }}>Cuota mensual</p>
                  <p style={{ margin: 0, fontSize: 18, fontWeight: 900, color: P.color }}>
                    {formatARS(parseFloat(amount.replace(",",".")) / parseInt(cuotas || 1))}/mes
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Botón */}
        <button
          onClick={handleAdd}
          disabled={loading || !desc.trim() || !amount || parseFloat(amount) <= 0}
          style={{
            width: "100%",
            marginTop: 16,
            padding: "20px",
            background: desc.trim() && amount && parseFloat(amount) > 0 && !loading
              ? `linear-gradient(135deg, ${P.color}, ${P.color}cc)`
              : "#e9f5ec",
            border: "none",
            borderRadius: 18,
            color: desc.trim() && amount && parseFloat(amount) > 0 && !loading ? "#fff" : "#9ca3af",
            fontSize: 17,
            fontWeight: 800,
            cursor: desc.trim() && amount && parseFloat(amount) > 0 && !loading ? "pointer" : "not-allowed",
            boxShadow: desc.trim() && amount ? "0 6px 24px rgba(22,163,74,0.3)" : "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            transition: "all 0.2s",
            letterSpacing: 0.3,
          }}
        >
          {loading
            ? <><span style={{ animation: "spin 0.8s linear infinite", display: "inline-block", fontSize: 18 }}>◌</span> Categorizando con IA...</>
            : isCuotas ? `✓  Registrar ${cuotas} cuotas` : "✓  Registrar gasto"
          }
        </button>

        <p style={{ textAlign: "center", margin: "12px 0 0", fontSize: 11, color: "#9ca3af" }}>
          La IA va a categorizar tu gasto automáticamente
        </p>
      </div>

      <Nav />
      <style>{`
        ${FONT_IMPORT}
        @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
        textarea::placeholder, input::placeholder { color: #d1d5db; }
        input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; font-family: ${FONT_PRIMARY}; }
        h1,h2,h3,p,span,button,input,textarea,select { font-family: ${FONT_PRIMARY}; }
      `}</style>
    </div>
  );

  // ── LIST ──
  if (screen === "list") return (
    <div style={{ minHeight: "100vh", background: BG, maxWidth: 430, margin: "0 auto", fontFamily: FONT_PRIMARY, paddingBottom: 80, paddingTop: 58 }}>
      <ProfileBar />
      <div style={{ padding: "28px 24px 16px" }}>
        <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 900, color: TEXT }}>
          {profile === "loppi" ? "Loppi 🛍️" : "Financieramente responsable 💵"}
        </h2>

        <select value={selMonth} onChange={e => setSelMonth(e.target.value)} style={{ width: "100%", padding: "13px 16px", background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 12, color: TEXT, fontSize: 14, fontWeight: 700, outline: "none", marginBottom: 16, cursor: "pointer" }}>
          {(allMonths.length ? allMonths : [thisMonth]).map(m => <option key={m} value={m}>{getMonthLabel(m)}</option>)}
        </select>

        <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 16, padding: "16px 20px", marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <p style={{ margin: 0, fontSize: 10, color: MUTED, textTransform: "uppercase", letterSpacing: 1 }}>Total {getMonthLabel(selMonth).split(" ")[0]}</p>
            <p style={{ margin: "3px 0 0", fontSize: 30, fontWeight: 900, color: TEXT }}>{formatARS(monthExp.reduce((s, e) => s + e.amount, 0))}</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ margin: 0, fontSize: 12, color: MUTED }}>{monthExp.length} gastos</p>
            <p style={{ margin: "2px 0 0", fontSize: 15, color: P.color, fontWeight: 800 }}>{[...new Set(monthExp.map(e => e.category))].length} categorías</p>
          </div>
        </div>

        {monthExp.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: MUTED }}>
            <p style={{ fontSize: 48, margin: "0 0 12px" }}>🌿</p>
            <p style={{ fontSize: 15 }}>Sin gastos este mes</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {monthExp.map(e => (
              <div key={e.id} style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 14, padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: "0 0 5px", fontWeight: 700, fontSize: 14, color: TEXT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.description}</p>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ background: getColor(e.category) + "18", color: getColor(e.category), padding: "2px 9px", borderRadius: 10, fontSize: 11, fontWeight: 700 }}>{e.category}</span>
                    <span style={{ fontSize: 11, color: "#9ca3af" }}>{new Date(e.date).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontWeight: 900, color: TEXT, fontSize: 16, whiteSpace: "nowrap" }}>{formatARS(e.amount)}</span>
                  <button onClick={() => setExpenses(p => p.filter(x => x.id !== e.id))} style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, color: "#dc2626", width: 28, height: 28, cursor: "pointer", fontSize: 15, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Nav />
      <style>{`${FONT_IMPORT} * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; font-family: ${FONT_PRIMARY}; } select option { background: #fff; color: #14532d; font-family: ${FONT_SECONDARY}; }`}</style>
    </div>
  );

  // ── REPORTS ──
  if (screen === "reports") {
    const isClosed = closed.includes(selMonth);
    return (
      <div style={{ minHeight: "100vh", background: BG, maxWidth: 430, margin: "0 auto", fontFamily: FONT_PRIMARY, paddingBottom: 80, paddingTop: 58 }}>
        <ProfileBar />
        <div style={{ padding: "28px 24px 16px" }}>
          <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 900, color: TEXT }}>
            Reportes {profile === "loppi" ? "· Loppi 🛍️" : "· Personal 👤"}
          </h2>

          <select value={selMonth} onChange={e => { setSelMonth(e.target.value); setComparison(null); }} style={{ width: "100%", padding: "13px 16px", background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 12, color: TEXT, fontSize: 14, fontWeight: 700, outline: "none", marginBottom: 16, cursor: "pointer" }}>
            {(allMonths.length ? allMonths : [thisMonth]).map(m => <option key={m} value={m}>{getMonthLabel(m)}</option>)}
          </select>

          {/* Hero */}
          <div style={{ background: `linear-gradient(135deg, ${P.color}, ${P.color}cc)`, borderRadius: 20, padding: "24px 24px 22px", marginBottom: 16, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -24, right: -24, width: 110, height: 110, background: "rgba(255,255,255,0.08)", borderRadius: "50%" }} />
            <p style={{ margin: "0 0 4px", color: "rgba(255,255,255,0.7)", fontSize: 11, textTransform: "uppercase", letterSpacing: 1.5 }}>{getMonthLabel(selMonth)}</p>
            <p style={{ margin: "0 0 14px", fontSize: 40, fontWeight: 900, color: "#fff", letterSpacing: -1 }}>{formatARS(totalM)}</p>
            <div style={{ display: "flex", gap: 20 }}>
              <div><p style={{ margin: 0, color: "rgba(255,255,255,0.65)", fontSize: 10, textTransform: "uppercase" }}>Gastos</p><p style={{ margin: 0, color: "#fff", fontWeight: 800, fontSize: 18 }}>{monthExp.length}</p></div>
              <div><p style={{ margin: 0, color: "rgba(255,255,255,0.65)", fontSize: 10, textTransform: "uppercase" }}>Categorías</p><p style={{ margin: 0, color: "#fff", fontWeight: 800, fontSize: 18 }}>{Object.keys(catTotals).length}</p></div>
            </div>
            <span style={{ position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.2)", color: "#fff", padding: "5px 14px", borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
              {isClosed ? "✓ Cerrado" : "● Activo"}
            </span>
          </div>

          {monthExp.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 0", color: MUTED }}>
              <p style={{ fontSize: 48, margin: "0 0 12px" }}>📊</p>
              <p>Sin datos para este mes</p>
            </div>
          ) : (<>

            {/* ── COMPARATIVA IA ── */}
            {prevMonth && (
              <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 18, padding: 20, marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: 800, fontSize: 15, color: TEXT }}>Comparativa mensual</p>
                    <p style={{ margin: "2px 0 0", fontSize: 11, color: MUTED }}>vs. {getMonthLabel(prevMonth)}</p>
                  </div>
                  <div style={{
                    background: totalDiff <= 0 ? GL : "#fef2f2",
                    border: `1px solid ${totalDiff <= 0 ? "#86efac" : "#fecaca"}`,
                    borderRadius: 10, padding: "6px 12px", textAlign: "center",
                  }}>
                    <p style={{ margin: 0, fontSize: 11, color: totalDiff <= 0 ? P.color : "#dc2626", fontWeight: 800 }}>
                      {totalDiff <= 0 ? "▼" : "▲"} {formatARS(Math.abs(totalDiff))}
                    </p>
                    <p style={{ margin: 0, fontSize: 10, color: MUTED }}>{totalDiff <= 0 ? "menos" : "más"}</p>
                  </div>
                </div>

                {/* Mini bar comparison */}
                <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                  {[
                    { label: getMonthLabel(prevMonth).split(" ")[0], value: prevTotal, color: "#d1fae5" },
                    { label: getMonthLabel(selMonth).split(" ")[0], value: totalM, color: P.color },
                  ].map(b => {
                    const maxVal = Math.max(prevTotal, totalM) || 1;
                    return (
                      <div key={b.label} style={{ flex: 1 }}>
                        <div style={{ background: "#f3f4f6", borderRadius: 8, height: 48, position: "relative", overflow: "hidden", marginBottom: 5 }}>
                          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: `${(b.value / maxVal) * 100}%`, background: b.color, borderRadius: 8, transition: "height 0.6s ease" }} />
                        </div>
                        <p style={{ margin: 0, fontSize: 10, color: MUTED, textAlign: "center" }}>{b.label}</p>
                        <p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: TEXT, textAlign: "center" }}>{formatARS(b.value)}</p>
                      </div>
                    );
                  })}
                </div>

                {/* AI analysis */}
                {comparison ? (
                  <div style={{ background: P.colorLight, borderRadius: 12, padding: "14px 16px" }}>
                    <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 800, color: P.color, textTransform: "uppercase", letterSpacing: 1 }}>✦ Análisis IA</p>
                    <p style={{ margin: 0, fontSize: 13, color: TEXT, lineHeight: 1.7 }}>{comparison}</p>
                  </div>
                ) : (
                  <button onClick={handleGenerateComparison} disabled={compLoading} style={{
                    width: "100%", padding: "13px",
                    background: compLoading ? "#e9f5ec" : `linear-gradient(135deg, ${P.color}, ${P.color}cc)`,
                    border: "none", borderRadius: 12,
                    color: compLoading ? MUTED : "#fff",
                    fontSize: 13, fontWeight: 800, cursor: compLoading ? "not-allowed" : "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    boxShadow: compLoading ? "none" : "0 4px 16px rgba(22,163,74,0.25)",
                  }}>
                    {compLoading
                      ? <><span style={{ animation: "spin 0.8s linear infinite", display: "inline-block" }}>◌</span> Analizando...</>
                      : "✦ Generar análisis con IA"
                    }
                  </button>
                )}
              </div>
            )}
            <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 18, padding: 20, marginBottom: 14 }}>
              <p style={{ margin: "0 0 12px", fontWeight: 800, fontSize: 15, color: TEXT }}>Por categoría</p>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={44} outerRadius={80} paddingAngle={3} dataKey="value">
                    {pieData.map((e, i) => <Cell key={i} fill={getColor(e.name)} />)}
                  </Pie>
                  <Tooltip content={<CTIP />} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                {pieData.map(d => (
                  <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: getColor(d.name) }} />
                    <span style={{ fontSize: 11, color: MUTED }}>{d.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 18, padding: 20, marginBottom: 14 }}>
              <p style={{ margin: "0 0 14px", fontWeight: 800, fontSize: 15, color: TEXT }}>Detalle por categoría</p>
              {Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([cat, tot]) => {
                const pct = Math.round((tot / totalM) * 100);
                return (
                  <div key={cat} style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: TEXT, display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: getColor(cat), display: "inline-block" }} />{cat}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: getColor(cat) }}>{formatARS(tot)}</span>
                    </div>
                    <div style={{ background: "#f3f4f6", borderRadius: 4, height: 7, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: getColor(cat), borderRadius: 4, transition: "width 0.5s" }} />
                    </div>
                    <span style={{ fontSize: 10, color: "#9ca3af" }}>{pct}% del total</span>
                  </div>
                );
              })}
            </div>

            {monthlyBar.length > 1 && (
              <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 18, padding: 20, marginBottom: 14 }}>
                <p style={{ margin: "0 0 14px", fontWeight: 800, fontSize: 15, color: TEXT }}>Evolución mensual</p>
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart data={monthlyBar} barSize={28}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fill: MUTED, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip content={<CTIP />} />
                    <Bar dataKey="total" fill={P.color} radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div style={{ background: CARD, border: `1.5px solid ${P.colorBorder}`, borderRadius: 18, padding: 20 }}>
              <p style={{ margin: "0 0 14px", fontWeight: 800, fontSize: 15, color: TEXT }}>Listado completo</p>
              {monthExp.map((e, i) => (
                <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, marginBottom: 12, borderBottom: i < monthExp.length - 1 ? `1px solid ${P.colorBorder}` : "none" }}>
                  <div>
                    <p style={{ margin: "0 0 3px", fontSize: 13, fontWeight: 700, color: TEXT }}>{e.description}</p>
                    <span style={{ background: getColor(e.category) + "18", color: getColor(e.category), padding: "1px 8px", borderRadius: 10, fontSize: 10, fontWeight: 700 }}>{e.category}</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ margin: "0 0 2px", fontWeight: 900, color: TEXT, fontSize: 14 }}>{formatARS(e.amount)}</p>
                    <p style={{ margin: 0, color: "#9ca3af", fontSize: 10 }}>{new Date(e.date).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</p>
                  </div>
                </div>
              ))}
            </div>
          </>)}
        </div>
        <Nav />
        <style>{`${FONT_IMPORT} * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; font-family: ${FONT_PRIMARY}; } select option { background: #fff; color: #14532d; font-family: ${FONT_SECONDARY}; }`}</style>
      </div>
    );
  }
}
