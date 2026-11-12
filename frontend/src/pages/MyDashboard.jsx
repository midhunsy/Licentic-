import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Settings2, KeyRound, Users, CalendarClock, Package, IndianRupee, Sparkles, GripVertical, Search, BarChart3, Handshake, Plus, Share2,
  Maximize2, RefreshCw, LayoutGrid, Check, TrendingUp, TrendingDown, Minus, Download, AlertTriangle, MapPin, Gauge, PieChart as PieIcon,
  LineChart as LineIcon, AreaChart as AreaIcon, BarChartHorizontal, CircleDot, Clock, ChevronRight, ChevronDown, X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { usePreferences } from "@/context/PreferencesContext";
import { canSee, canOpenLicenseExplorer, effectiveRole } from "@/lib/access";
import { backgroundStyle, istNow, contrastText, paletteColors } from "@/lib/theme";
import ChartView from "@/components/dashboard/home/ChartView";
import { inr, inrShort } from "@/lib/format";
import CustomizePanel from "@/components/dashboard/home/CustomizePanel";
import { widgetMeta, resolveLayout, SIZES, SIZE_CLASS, kpisFor, LAYOUT_PRESETS, presetLayout } from "@/components/dashboard/home/catalogue";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => `${MONTHS[Number(ym.split("-")[1]) - 1]} ${ym.slice(2, 4)}`;
const monthRange = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return { from: `${ym}-01`, to: `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}` };
};
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) : "—");
const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));
const STATUS_COLORS = { active: "#16A34A", queued: "#2563EB", suspended: "#F59E0B", expired: "#DC2626", revoked: "#6B7280", renewed: "#7C3AED", upgraded: "#8B5CF6", inactive: "#94A3B8" };
const EXPIRY_COLORS = ["#DC2626", "#F59E0B", "#0EA5E9", "#10B981"];
const CHART_ICONS = { bar: BarChart3, hbar: BarChartHorizontal, pie: PieIcon, donut: CircleDot, line: LineIcon, area: AreaIcon };
const CHART_NAMES = { bar: "Bar", hbar: "Horizontal bar", pie: "Pie", donut: "Donut", line: "Line", area: "Area" };
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);

const downloadCsv = (name, rows) => {
  if (!rows?.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` });
  a.click();
  URL.revokeObjectURL(url);
};

// Short, actionable observations from the dashboard numbers
const buildInsights = (data) => {
  if (!data?.kpis) return [];
  const k = data.kpis;
  const out = [];
  if (k.expiring7) out.push({ tone: "critical", icon: AlertTriangle, text: `${k.expiring7} license${k.expiring7 === 1 ? "" : "s"} expire${k.expiring7 === 1 ? "s" : ""} within 7 days`, to: "/license-explorer?expiringInDays=7&ownerRole=customer" });
  const suspended = data.byStatus?.find((s) => s.name === "suspended")?.value || 0;
  if (suspended) out.push({ tone: "warning", icon: AlertTriangle, text: `${suspended} suspended license${suspended === 1 ? "" : "s"} waiting for a decision`, to: "/license-explorer?status=suspended" });
  const low = (data.stock || []).filter((s) => s.total > 0 && s.remaining / s.total < 0.1);
  if (low.length) out.push({ tone: "warning", icon: Package, text: `${low[0].product} ${low[0].plan} is low on stock: ${low[0].remaining} left${low.length > 1 ? ` (+${low.length - 1} more pools)` : ""}` });
  if (k.expiring30 > k.expiring7) out.push({ tone: "warning", icon: CalendarClock, text: `${k.expiring30} renewals due in the next 30 days`, to: "/license-explorer?expiringInDays=30&ownerRole=customer" });
  if (k.newThisMonth || k.newLastMonth) {
    const d = pct(k.newThisMonth, k.newLastMonth);
    out.push({ tone: d >= 0 ? "good" : "warning", icon: d >= 0 ? TrendingUp : TrendingDown, text: `${k.newThisMonth} new customer license${k.newThisMonth === 1 ? "" : "s"} this month, ${d >= 0 ? "up" : "down"} ${Math.abs(d)}% on last month` });
  }
  if (k.revenueThisMonth !== null && k.revenueThisMonth !== undefined && (k.revenueThisMonth || k.revenueLastMonth)) {
    const d = pct(k.revenueThisMonth, k.revenueLastMonth);
    out.push({ tone: d >= 0 ? "good" : "warning", icon: IndianRupee, text: `${inr(k.revenueThisMonth)} net revenue so far this month (${d >= 0 ? "+" : ""}${d}% vs last month)`, to: "/reports" });
  }
  const zones = (data.byZone || []).filter((z) => z.name !== "Unknown");
  const totalZone = (data.byZone || []).reduce((n, z) => n + z.value, 0);
  if (zones.length) out.push({ tone: "info", icon: MapPin, text: `${zones[0].name} zone leads with ${zones[0].value} active customers (${Math.round((zones[0].value / totalZone) * 100)}%)`, to: `/license-explorer?zone=${encodeURIComponent(zones[0].name)}&ownerRole=customer&status=active` });
  const unknown = (data.byZone || []).find((z) => z.name === "Unknown")?.value;
  if (unknown) out.push({ tone: "info", icon: MapPin, text: `${unknown} customer${unknown === 1 ? " has" : "s have"} no state yet, so they are missing from zone reports`, to: "/license-explorer?zone=Unknown&ownerRole=customer" });
  if (data.partners?.length) out.push({ tone: "info", icon: Handshake, text: `${data.partners[0].name} is your top partner with ${data.partners[0].value} active customers`, to: data.partners[0].id ? `/license-explorer?partnerId=${data.partners[0].id}` : undefined });
  if (!out.length) out.push({ tone: "good", icon: Check, text: "Nothing needs your attention right now." });
  return out;
};
const TONE = { critical: "text-red-600 bg-red-50", warning: "text-amber-700 bg-amber-50", good: "text-emerald-700 bg-emerald-50", info: "text-sky-700 bg-sky-50" };

// The IST greeting banner (also used on the customer and staff home pages)
export function Greeting({ name, role, scope, data, insight: override, chips = [] }) {
  const { prefs, uploadedBackground } = usePreferences();
  const [clock, setClock] = useState(istNow());
  useEffect(() => {
    const t = setInterval(() => setClock(istNow()), 30_000);
    return () => clearInterval(t);
  }, []);
  const g = prefs.greeting || {};
  const style = g.style || "gradient";
  const insight = override || (data ? buildInsights(data)[0]?.text : "Loading your numbers…");
  const who = (g.nickname || String(name || "there").split(" ")[0]).trim();
  const light = style === "glass" || style === "minimal";
  const fg = light ? "#0f172a" : style === "image" ? "#ffffff" : contrastText(prefs.accent);
  const bg = {
    gradient: { background: "linear-gradient(120deg, var(--accent), color-mix(in srgb, var(--accent) 50%, #0f172a))" },
    solid: { background: "var(--accent)" },
    glass: { background: "rgb(255 255 255 / .6)", backdropFilter: "blur(14px)", border: "1px solid rgb(255 255 255 / .8)", boxShadow: "0 8px 30px rgb(15 23 42 / .06)" },
    minimal: { background: "transparent" },
    image: { ...backgroundStyle(prefs.background, uploadedBackground), backgroundAttachment: "scroll" },
  }[style];
  return (
    <div className={`relative overflow-hidden rounded-2xl ${style === "minimal" ? "py-2" : "p-6 shadow-sm"}`} style={{ ...bg, color: fg }}>
      {style === "image" && <div className="absolute inset-0 bg-gradient-to-r from-slate-900/75 via-slate-900/45 to-slate-900/10" />}
      {(style === "gradient" || style === "solid") && (
        <>
          <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full opacity-15" style={{ background: fg }} />
          <div className="absolute right-28 -bottom-20 h-36 w-36 rounded-full opacity-10" style={{ background: fg }} />
        </>
      )}
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {g.showClock !== false && <div className="text-sm opacity-80 flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{clock.date} · {clock.time} IST</div>}
          <h1 className="text-2xl md:text-3xl font-semibold mt-1">{clock.greeting}, {who}</h1>
          {g.showInsight !== false && insight && <p className="mt-2 text-sm opacity-90 flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0" style={light ? { color: "var(--accent)" } : undefined} />{insight}</p>}
          <p className="mt-1 text-xs opacity-70">
            <span className="capitalize">{String(role).replace("_", " ")}</span>
            {scope ? ` · ${scope === "platform" ? "all organizations" : scope === "network" ? "your network" : "your organization"}` : ""}
          </p>
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <MaybeLink key={c.label} to={c.to} className="rounded-xl px-3 py-2 text-left transition hover:scale-[1.03]" style={{ background: light ? "white" : "rgb(255 255 255 / .16)", border: light ? "1px solid #e2e8f0" : "1px solid rgb(255 255 255 / .22)" }}>
                <div className="text-lg font-semibold leading-none">{c.value}</div>
                <div className="text-[0.6875rem] opacity-80 mt-1">{c.label}</div>
              </MaybeLink>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Trend({ now, before, money }) {
  if (!now && !before) return null;
  const d = pct(now, before);
  const Icon = d > 0 ? TrendingUp : d < 0 ? TrendingDown : Minus;
  const cls = d > 0 ? "text-emerald-700 bg-emerald-50" : d < 0 ? "text-red-600 bg-red-50" : "text-gray-600 bg-gray-100";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${cls}`} title={`Last month: ${money ? inr(before) : before}`}>
      <Icon className="h-3 w-3" />{d > 0 ? "+" : ""}{d}%
    </span>
  );
}

function KpiTile({ icon: Icon, label, value, hint, to, trend, progress, tone }) {
  const body = (
    <Card className="h-full gap-0 py-4 px-4 hover:-translate-y-0.5 transition-transform">
      <div className="flex items-center justify-between gap-2">
        <span className="p-2 rounded-xl" style={{ background: tone ? `${tone}1a` : "color-mix(in srgb, var(--accent) 12%, white)", color: tone || "var(--accent)" }}><Icon className="h-4 w-4" /></span>
        {trend}
      </div>
      <div className="mt-3 text-[0.8125rem] leading-tight text-gray-500 line-clamp-2 min-h-[2.1em]">{label}</div>
      <div className="text-2xl font-semibold text-gray-900 tracking-tight">{value}</div>
      {progress !== undefined && <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, progress)}%`, background: "var(--accent)" }} /></div>}
      {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
    </Card>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

// A link when there is somewhere to go, plain content otherwise
function MaybeLink({ to, children, ...rest }) {
  return to ? <Link to={to} {...rest}>{children}</Link> : <div {...rest}>{children}</div>;
}

// One small button showing the current chart type; opens the list of types
function ChartTypeMenu({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const Current = CHART_ICONS[value] || BarChart3;
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-0.5 rounded-lg border bg-white/80 px-1.5 py-1 text-gray-600 hover:text-gray-900" title="Change chart type" aria-haspopup="menu" aria-expanded={open}>
        <Current className="h-3.5 w-3.5" /><ChevronDown className="h-3 w-3" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 mt-1 z-40 w-44 rounded-xl border bg-white shadow-xl p-1">
            {options.map((c) => {
              const Icon = CHART_ICONS[c];
              return (
                <button key={c} role="menuitemradio" aria-checked={value === c} onClick={() => { onChange(c); setOpen(false); }} className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm hover:bg-gray-50" style={value === c ? { color: "var(--accent)", fontWeight: 600 } : undefined}>
                  <Icon className="h-4 w-4" />{CHART_NAMES[c]} chart{value === c && <Check className="h-3.5 w-3.5 ml-auto" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// A dashboard card: title, chart-type switch, expand; drag, size and hide controls in edit mode
function WidgetCard({ meta, size, editing, chartType, onChartType, onExpand, onHide, onSize, dragProps, isOver, children }) {
  return (
    <div className={`${SIZE_CLASS[size]} ${isOver ? "ring-2 ring-offset-2 ring-[color:var(--accent)] rounded-2xl" : ""}`} {...dragProps}>
      <Card className={`h-full gap-3 py-4 ${editing ? "cursor-grab active:cursor-grabbing border-dashed" : ""}`}>
        <div className="px-4 flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-start gap-2">
            {editing && <GripVertical className="h-4 w-4 mt-0.5 text-gray-400 shrink-0" />}
            <div className="min-w-0">
              <h3 className="text-[0.9375rem] font-semibold text-gray-900 truncate">{meta.title}</h3>
              {meta.subtitle && <p className="text-xs text-gray-500 truncate">{meta.subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {editing ? (
              <>
                <div className="flex rounded-md border overflow-hidden">
                  {SIZES.map((s) => (
                    <button key={s.id} title={s.title} onClick={() => onSize(s.id)} className={`px-1.5 py-0.5 text-[0.6875rem] ${size === s.id ? "text-white" : "text-gray-500 hover:bg-gray-50 bg-white"}`} style={size === s.id ? { background: "var(--accent)" } : undefined}>{s.label}</button>
                  ))}
                </div>
                <button className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="Hide widget" onClick={onHide}><X className="h-4 w-4" /></button>
              </>
            ) : (
              <>
                {meta.chart && <ChartTypeMenu options={meta.chart} value={chartType} onChange={onChartType} />}
                {onExpand && <button className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100" title="Expand with data" aria-label="Expand with data" onClick={onExpand}><Maximize2 className="h-3.5 w-3.5" /></button>}
              </>
            )}
          </div>
        </div>
        <div className="px-4 flex-1 min-h-0">{children}</div>
      </Card>
    </div>
  );
}

const EmptyList = ({ icon: Icon = Check, text }) => (
  <div className="h-[250px] flex flex-col items-center justify-center text-sm text-gray-400 gap-2 text-center"><Icon className="h-8 w-8 opacity-40" />{text}</div>
);

// Personal, customizable home for admins, organizations, staff, distributors and channel partners
export default function MyDashboard() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const { prefs, update } = usePreferences();
  const navigate = useNavigate();
  // Numbers and charts link into License Explorer (and Reports) only for people who can open
  // them; for the rest (e.g. staff without the Licenses section) they are plain text
  const canExplore = canOpenLicenseExplorer(user);
  const canReports = canSee(user, ["admin", "company"], "/reports");
  const linkTo = useCallback(
    (to) => {
      if (!to) return undefined;
      if (to.startsWith("/license-explorer")) return canExplore ? to : undefined;
      if (to.startsWith("/reports")) return canReports ? to : undefined;
      if (to.startsWith("/create-license")) return canSee(user, ["company"], "/create-license") ? to : undefined;
      if (to.startsWith("/license-allocation")) return canSee(user, ["company", "distributor", "channel_partner"], "/license-allocation") ? to : undefined;
      return to;
    },
    [canExplore, canReports, user]
  );
  const go = useCallback((to) => {
    const target = linkTo(to);
    if (target) navigate(target);
  }, [linkTo, navigate]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [productId, setProductId] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [products, setProducts] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const range = prefs.range || 6;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ months: String(range) });
      if (productId) q.set("productId", productId);
      if (organizationId) q.set("organizationId", organizationId);
      const { data: d } = await API.get(`/api/reports/dashboard?${q}`);
      setData(d);
    } catch (err) {
      setData((cur) => cur || { error: true });
      toast.error(err.response?.data?.message || "Could not load your dashboard");
    } finally {
      setLoading(false);
    }
  }, [range, productId, organizationId]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60 * 1000); // keeps a wall-mounted dashboard fresh
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    // Partners have no product list of their own (the filter hides when empty)
    if (!["distributor", "channel_partner"].includes(role)) API.get("/api/product").then(({ data: d }) => setProducts(d.products || [])).catch(() => {});
    if (role === "admin") API.get("/api/organizations").then(({ data: d }) => setOrganizations(d.organizations || [])).catch(() => {});
  }, [role]);

  const layout = useMemo(() => resolveLayout(prefs.widgets, role), [prefs.widgets, role]);
  const visible = layout.filter((w) => w.visible);
  const hidden = layout.filter((w) => !w.visible);
  const palette = paletteColors(prefs.chartPalette, prefs.accent);
  const chartOpts = prefs.chartOptions;
  const chartType = (id) => prefs.charts?.[id] || widgetMeta(id)?.defaultChart || "bar";
  const setChart = (id, type) => update({ charts: { ...prefs.charts, [id]: type } });
  const setLayout = (next) => update({ widgets: next });
  const hide = (id) => setLayout(layout.map((x) => (x.id === id ? { ...x, visible: false } : x)));
  const isPartner = ["distributor", "channel_partner"].includes(role);
  const k = data?.kpis;
  const st = data?.stockTotals;

  const reorder = (fromId, toId) => {
    if (!fromId || fromId === toId) return;
    const next = layout.filter((w) => w.id !== fromId);
    next.splice(next.findIndex((w) => w.id === toId), 0, layout.find((w) => w.id === fromId));
    setLayout(next);
  };

  const quickActions = [
    { to: "/license-explorer", label: "Find a license", icon: Search, roles: ["admin", "company", "distributor", "channel_partner"] },
    { to: "/license-allocation", label: "Allocate licenses", icon: Share2, roles: ["company", "distributor", "channel_partner"] },
    { to: "/create-license", label: "Add a license pool", icon: Plus, roles: ["company"] },
    { to: "/reports", label: "Reports", icon: BarChart3, roles: ["company", "admin"] },
    { to: "/partners-overview", label: "Partners overview", icon: Handshake, roles: ["company", "admin"] },
    { to: "/partner-program", label: "Partner applications", icon: Users, roles: ["company", "distributor"] },
  ].filter((a) => canSee(user, a.roles, a.to));

  // Chart rows per widget, plus where a click on a bar or slice leads
  const series = useMemo(() => {
    if (!data || data.error) return {};
    return {
      "status-chart": { rows: data.byStatus, colorOf: (d) => STATUS_COLORS[d.name] || "#94A3B8", pick: (d) => go(`/license-explorer?status=${d.name}&ownerRole=customer`) },
      "zone-chart": { rows: data.byZone, pick: (d) => go(`/license-explorer?zone=${encodeURIComponent(d.name)}&ownerRole=customer&status=active`) },
      "expiry-chart": { rows: data.expiry, colorOf: (d, i) => EXPIRY_COLORS[i], pick: (d) => go(`/license-explorer?expiringInDays=${{ "0-7 days": 7, "8-30 days": 30, "31-60 days": 60, "61-90 days": 90 }[d.name] || 30}&ownerRole=customer`) },
      "monthly-chart": { rows: (data.monthlyNew || []).map((m) => ({ name: monthLabel(m.month), value: m.value, month: m.month })), single: true, pick: (d) => d?.month && go(`/license-explorer?ownerRole=customer&createdFrom=${monthRange(d.month).from}&createdTo=${monthRange(d.month).to}`) },
      "product-chart": { rows: data.byProduct, pick: (d) => d.id && go(`/license-explorer?productId=${d.id}&ownerRole=customer&status=active`) },
      "revenue-chart": { rows: (data.revenue || []).map((m) => ({ name: monthLabel(m.month), value: m.net })), single: true, pick: () => go("/reports") },
      "partners-chart": { rows: data.partners, pick: (d) => d.id && go(`/license-explorer?partnerId=${d.id}`) },
    };
  }, [data, go]);

  // Where the stock tiles lead: pools for the organization, allocation for partners
  const stockTo = isPartner ? "/license-allocation" : "/create-license";
  const thisMonth = data?.monthlyNew?.at(-1)?.month;
  const kpiTiles = useMemo(() => {
    if (!k) return [];
    const all = {
      active: { icon: KeyRound, label: "Active licenses", value: k.activeLicenses.toLocaleString("en-IN"), hint: "Held by customers", to: "/license-explorer?status=active&ownerRole=customer" },
      customers: { icon: Users, label: "Active customers", value: k.activeCustomers.toLocaleString("en-IN"), hint: isPartner ? "In your network" : "With at least one license", to: "/license-explorer?status=active&ownerRole=customer" },
      new: { icon: Sparkles, label: "New this month", value: k.newThisMonth.toLocaleString("en-IN"), hint: `${k.newLastMonth} last month`, trend: <Trend now={k.newThisMonth} before={k.newLastMonth} />, to: thisMonth ? `/license-explorer?ownerRole=customer&createdFrom=${monthRange(thisMonth).from}&createdTo=${monthRange(thisMonth).to}` : undefined },
      expiring: { icon: CalendarClock, label: "Expiring in 30 days", value: k.expiring30, hint: `${k.expiring7} within 7 days`, to: "/license-explorer?expiringInDays=30&ownerRole=customer", tone: k.expiring7 ? "#DC2626" : k.expiring30 ? "#D97706" : undefined },
      stock: { icon: Package, label: isPartner ? "Your stock" : "Units available", value: (st?.remaining ?? k.stockRemaining).toLocaleString("en-IN"), hint: st ? `of ${st.total.toLocaleString("en-IN")} in ${st.pools} pool${st.pools === 1 ? "" : "s"}` : "Ready to allocate", to: stockTo },
      utilization: { icon: Gauge, label: "Stock used", value: `${st?.total ? Math.round((st.allocated / st.total) * 100) : 0}%`, progress: st?.total ? (st.allocated / st.total) * 100 : 0, hint: st ? `${st.allocated.toLocaleString("en-IN")} units allocated` : undefined, to: stockTo },
      revenue: k.revenueThisMonth === null || k.revenueThisMonth === undefined ? null : { icon: IndianRupee, label: "Net revenue this month", value: inrShort(k.revenueThisMonth), hint: `${inr(k.revenueLastMonth)} last month`, to: "/reports", trend: <Trend now={k.revenueThisMonth} before={k.revenueLastMonth} money /> },
    };
    const allowed = kpisFor(role).map((x) => x.id);
    return (prefs.kpis || allowed).filter((id) => allowed.includes(id) && all[id]).map((id) => ({ id, ...all[id], to: linkTo(all[id].to) }));
  }, [k, st, isPartner, prefs.kpis, role, linkTo, thisMonth, stockTo]);

  const insights = useMemo(() => buildInsights(data).map((i) => ({ ...i, to: linkTo(i.to) })), [data, linkTo]);
  const greetingChips = k
    ? [
        { label: "expiring this week", value: k.expiring7, to: "/license-explorer?expiringInDays=7&ownerRole=customer" },
        { label: "active customers", value: k.activeCustomers.toLocaleString("en-IN"), to: "/license-explorer?status=active&ownerRole=customer" },
        ...(k.revenueThisMonth !== null && k.revenueThisMonth !== undefined ? [{ label: "revenue this month", value: inrShort(k.revenueThisMonth), to: "/reports" }] : []),
      ].map((c) => ({ ...c, to: linkTo(c.to) }))
    : [];

  const renderBody = (id) => {
    const s = series[id];
    if (s) {
      const meta = widgetMeta(id);
      return <ChartView data={s.rows} type={chartType(id)} palette={s.single ? [prefs.accent] : palette} colorOf={s.colorOf} onPick={s.pick} money={meta.money} options={chartOpts} accent={prefs.accent} />;
    }
    switch (id) {
      case "kpis":
        return (
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,108px),1fr))]">
            {kpiTiles.map(({ id: key, ...t }) => <KpiTile key={key} {...t} />)}
            {!kpiTiles.length && <p className="text-sm text-gray-500">No key numbers picked. Choose some in Customize, Widgets.</p>}
          </div>
        );
      case "quick-actions":
        return (
          <div className="flex flex-wrap gap-2">
            {quickActions.map((a) => (
              <Link key={a.to} to={a.to} className="group inline-flex items-center gap-2 rounded-full border bg-white/90 px-4 py-2 text-sm shadow-sm hover:shadow transition hover:-translate-y-0.5">
                <a.icon className="h-4 w-4" style={{ color: "var(--accent)" }} />{a.label}<ChevronRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-gray-500" />
              </Link>
            ))}
          </div>
        );
      case "state-table": {
        const rows = data?.byState || [];
        if (!rows.length) return <EmptyList icon={MapPin} text="No customer locations yet. They come from GSTINs and billing details." />;
        const max = rows[0].value || 1;
        return (
          <div className="h-[250px] overflow-y-auto pr-1 space-y-2.5">
            {rows.map((r, i) => (
              <button key={r.name} onClick={() => r.code && go(`/license-explorer?state=${r.code}&ownerRole=customer&status=active`)} className="w-full text-left group">
                <div className="flex justify-between text-sm"><span className="group-hover:underline">{i + 1}. {r.name}</span><span className="text-gray-500 tabular-nums">{r.value}</span></div>
                <div className="h-2 rounded-full bg-gray-100 mt-1 overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${Math.round((r.value / max) * 100)}%`, background: palette[i % palette.length] }} /></div>
              </button>
            ))}
          </div>
        );
      }
      case "stock": {
        const rows = data?.stock || [];
        if (!rows.length) return <EmptyList icon={Package} text="No stock to allocate." />;
        return (
          <div className="h-[250px] overflow-y-auto pr-1 space-y-3">
            {rows.map((r) => {
              const used = r.total ? Math.round((r.allocated / r.total) * 100) : 0;
              const low = r.total > 0 && r.remaining / r.total < 0.1;
              return (
                <div key={r.id}>
                  <div className="flex justify-between gap-2 text-sm"><span className="truncate">{r.product} · {r.plan}</span><span className={`tabular-nums whitespace-nowrap ${low ? "text-red-600 font-medium" : "text-gray-500"}`}>{r.remaining}/{r.total} left</span></div>
                  <div className="h-2 rounded-full bg-gray-100 mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${used}%`, background: low ? "#DC2626" : "var(--accent)" }} /></div>
                </div>
              );
            })}
          </div>
        );
      }
      case "expiring-list": {
        const rows = data?.expiringSoon || [];
        if (!rows.length) return <EmptyList text="Nothing expires in the next 30 days." />;
        return (
          <ul className="h-[250px] overflow-y-auto pr-1 divide-y">
            {rows.map((l) => {
              const left = daysLeft(l.endDate);
              return (
                <li key={l.id}>
                  <MaybeLink to={linkTo(`/license-explorer?q=${encodeURIComponent(l.licenseKey || l.id)}`)} className="flex items-center justify-between gap-3 py-2 hover:bg-gray-50/80 rounded px-1">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">{l.owner || "—"}</span>
                      <span className="block text-xs text-gray-500 truncate">{l.product}</span>
                    </span>
                    <span className={`text-xs whitespace-nowrap rounded-full px-2 py-0.5 ${left <= 7 ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}>{left === 0 ? "today" : `${left}d`} · {fmtDate(l.endDate)}</span>
                  </MaybeLink>
                </li>
              );
            })}
          </ul>
        );
      }
      case "recent-list": {
        const rows = data?.recent || [];
        if (!rows.length) return <EmptyList text="No licenses issued yet." />;
        return (
          <ul className="h-[250px] overflow-y-auto pr-1 divide-y">
            {rows.map((l) => (
              <li key={l.id}>
                <MaybeLink to={linkTo(`/license-explorer?q=${encodeURIComponent(l.licenseKey || l.id)}`)} className="flex items-center justify-between gap-3 py-2 hover:bg-gray-50/80 rounded px-1">
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0" style={{ background: "color-mix(in srgb, var(--accent) 14%, white)", color: "var(--accent)" }}>{(l.owner || "?").split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">{l.owner || "—"} <span className="text-xs font-normal text-gray-400 capitalize">{l.role?.replace("_", " ")}</span></span>
                      <span className="block text-xs text-gray-500 truncate">{l.product}</span>
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-xs capitalize" style={{ color: STATUS_COLORS[l.status] || "#64748b" }}>{l.status}</span>
                    <span className="block text-xs text-gray-400">{fmtDate(l.createdAt)}</span>
                  </span>
                </MaybeLink>
              </li>
            ))}
          </ul>
        );
      }
      case "insights":
        return (
          <ul className="h-[250px] overflow-y-auto pr-1 space-y-1.5">
            {insights.map((i, n) => {
              const inner = (
                <span className="flex items-start gap-3 rounded-xl px-2.5 py-2 hover:bg-gray-50 transition">
                  <span className={`p-1.5 rounded-lg shrink-0 ${TONE[i.tone]}`}><i.icon className="h-4 w-4" /></span>
                  <span className="text-sm text-gray-700 flex-1">{i.text}</span>
                  {i.to && <ChevronRight className="h-4 w-4 text-gray-300 mt-0.5" />}
                </span>
              );
              return <li key={n}>{i.to ? <Link to={i.to}>{inner}</Link> : inner}</li>;
            })}
          </ul>
        );
      default:
        return null;
    }
  };

  const expandedMeta = expanded ? widgetMeta(expanded) : null;
  const expandedRows = expanded ? series[expanded]?.rows || [] : [];
  const expandedTotal = expandedRows.reduce((n, r) => n + Number(r.value || 0), 0);

  return (
    <div className={prefs.density === "compact" ? "space-y-3" : prefs.density === "spacious" ? "space-y-7" : "space-y-5"}>
      {prefs.showGreeting !== false && <Greeting name={user?.name} role={role} scope={data?.scope} data={data} chips={greetingChips} />}

      {/* Toolbar: time range, filters, refresh, layout and look */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-white/90 p-0.5 shadow-sm" role="group" aria-label="Time range">
            {[3, 6, 12].map((m) => (
              <button key={m} onClick={() => update({ range: m })} className={`px-3 py-1.5 text-xs rounded-md transition ${range === m ? "font-medium" : "text-gray-600 hover:text-gray-900"}`} style={range === m ? { background: "var(--accent)", color: contrastText(prefs.accent) } : undefined}>
                {m} months
              </button>
            ))}
          </div>
          {products.length > 1 && (
            <select className="h-8 rounded-lg border bg-white/90 px-2 text-sm shadow-sm" value={productId} onChange={(e) => setProductId(e.target.value)} aria-label="Product">
              <option value="">All products</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          )}
          {role === "admin" && organizations.length > 0 && (
            <select className="h-8 rounded-lg border bg-white/90 px-2 text-sm shadow-sm" value={organizationId} onChange={(e) => setOrganizationId(e.target.value)} aria-label="Organization">
              <option value="">All organizations</option>
              {organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </select>
          )}
          <button onClick={load} className="inline-flex items-center gap-1.5 h-8 rounded-lg border bg-white/90 px-2.5 text-xs text-gray-600 shadow-sm hover:text-gray-900" title="Refresh now (also refreshes every 5 minutes)">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {data?.generatedAt ? `Updated ${new Date(data.generatedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}` : "Refresh"}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant={editing ? "default" : "outline"} onClick={() => setEditing((v) => !v)} style={editing ? { background: "var(--accent)", color: contrastText(prefs.accent) } : undefined}>
            {editing ? <><Check /> Done</> : <><LayoutGrid /> Edit layout</>}
          </Button>
          <Button variant="outline" onClick={() => setCustomizing(true)}><Settings2 /> Customize</Button>
        </div>
      </div>

      {editing && (
        <div className="rounded-xl border border-dashed px-4 py-3 bg-white/85 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: "var(--accent)" }}>
          <p className="text-sm text-gray-700"><strong>Editing layout:</strong> drag cards to reorder, pick a size (S, M, L, XL) or hide them. Changes save automatically.</p>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Button size="sm" variant="outline" onClick={() => setAddOpen((v) => !v)} disabled={!hidden.length}><Plus /> Add widget{hidden.length ? ` (${hidden.length})` : ""}</Button>
              {addOpen && hidden.length > 0 && (
                <div className="absolute right-0 mt-1 z-30 w-64 rounded-xl border bg-white shadow-xl p-1">
                  {hidden.map((w) => (
                    <button key={w.id} onClick={() => { setLayout(layout.map((x) => (x.id === w.id ? { ...x, visible: true } : x))); setAddOpen(false); }} className="w-full text-left rounded-lg px-3 py-2 hover:bg-gray-50">
                      <div className="text-sm">{widgetMeta(w.id).title}</div>
                      {widgetMeta(w.id).subtitle && <div className="text-xs text-gray-500">{widgetMeta(w.id).subtitle}</div>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <select className="h-8 rounded-md border bg-white px-2 text-sm" value="" onChange={(e) => { const p = LAYOUT_PRESETS.find((x) => x.id === e.target.value); if (p) { setLayout(presetLayout(p, role)); toast.success(`${p.label} layout applied`, { autoClose: 1500 }); } }} aria-label="Apply a ready-made layout">
              <option value="">Ready-made layouts…</option>
              {LAYOUT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
        </div>
      )}

      {!data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
          {[12, 4, 4, 4, 8, 4].map((s, i) => <div key={i} className={`${s === 12 ? "md:col-span-2 lg:col-span-12 h-28" : s === 8 ? "md:col-span-2 lg:col-span-8 h-80" : "lg:col-span-4 h-80"} rounded-2xl bg-white/60 animate-pulse`} />)}
        </div>
      ) : data.error ? (
        <Card className="p-8 text-center text-sm text-gray-500">The dashboard could not load. <Button variant="link" onClick={load}>Try again</Button></Card>
      ) : (
        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 grid-flow-row-dense ${prefs.density === "compact" ? "gap-3" : prefs.density === "spacious" ? "gap-6" : "gap-4"} ${loading ? "opacity-70 transition-opacity" : ""}`}>
          {visible.map((w) => {
            const meta = widgetMeta(w.id);
            const dragProps = editing
              ? {
                  draggable: true,
                  onDragStart: (e) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; },
                  onDragOver: (e) => { e.preventDefault(); if (overId !== w.id) setOverId(w.id); },
                  onDragLeave: () => setOverId((o) => (o === w.id ? null : o)),
                  onDrop: (e) => { e.preventDefault(); reorder(dragId, w.id); setDragId(null); setOverId(null); },
                  onDragEnd: () => { setDragId(null); setOverId(null); },
                }
              : {};
            if (meta.fixed) {
              return (
                <div key={w.id} className={`${SIZE_CLASS.xl} ${editing ? "relative rounded-2xl outline-2 outline-dashed outline-offset-4 outline-gray-300 cursor-grab" : ""} ${overId === w.id && dragId !== w.id ? "ring-2 ring-[color:var(--accent)] rounded-2xl" : ""}`} {...dragProps}>
                  {editing && (
                    <div className="absolute -top-3 right-2 z-10 flex items-center gap-1 rounded-full bg-white border shadow px-2 py-0.5 text-xs text-gray-600">
                      <GripVertical className="h-3 w-3" />{meta.title}
                      <button className="ml-1 text-gray-400 hover:text-red-600" title="Hide" onClick={() => hide(w.id)}><X className="h-3 w-3" /></button>
                    </div>
                  )}
                  {renderBody(w.id)}
                </div>
              );
            }
            return (
              <WidgetCard
                key={w.id}
                meta={meta}
                size={w.size}
                editing={editing}
                isOver={overId === w.id && dragId !== w.id}
                dragProps={dragProps}
                chartType={chartType(w.id)}
                onChartType={(t) => setChart(w.id, t)}
                onExpand={series[w.id] ? () => setExpanded(w.id) : undefined}
                onHide={() => hide(w.id)}
                onSize={(size) => setLayout(layout.map((x) => (x.id === w.id ? { ...x, size } : x)))}
              >
                {renderBody(w.id)}
              </WidgetCard>
            );
          })}
        </div>
      )}

      {/* Expanded chart with its numbers and a CSV download */}
      <Dialog open={!!expanded} onOpenChange={(o) => !o && setExpanded(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto" style={{ "--accent": prefs.accent }}>
          {expandedMeta && (
            <>
              <DialogHeader>
                <DialogTitle>{expandedMeta.title}</DialogTitle>
                <DialogDescription>{expandedMeta.subtitle}{expandedMeta.ranged ? ` · last ${range} months` : ""}. Click a bar or slice to open the matching licenses.</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex rounded-lg border p-0.5">
                  {expandedMeta.chart.map((c) => {
                    const Icon = CHART_ICONS[c];
                    return <button key={c} onClick={() => setChart(expanded, c)} className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs ${chartType(expanded) === c ? "text-white" : "text-gray-600"}`} style={chartType(expanded) === c ? { background: "var(--accent)" } : undefined}><Icon className="h-3.5 w-3.5" />{CHART_NAMES[c]}</button>;
                  })}
                </div>
                <Button size="sm" variant="outline" onClick={() => downloadCsv(expanded, expandedRows.map((r) => ({ [expandedMeta.ranged ? "month" : "name"]: r.name, [expandedMeta.money ? "net_revenue_inr" : "count"]: r.value })))}><Download /> Download CSV</Button>
              </div>
              <ChartView data={expandedRows} type={chartType(expanded)} palette={series[expanded]?.single ? [prefs.accent] : palette} colorOf={series[expanded]?.colorOf} onPick={(d) => { setExpanded(null); series[expanded]?.pick?.(d); }} money={expandedMeta.money} options={{ ...chartOpts, legend: true }} accent={prefs.accent} height={380} />
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-gray-500 text-xs"><tr><th className="text-left px-3 py-2">{expandedMeta.ranged ? "Month" : "Name"}</th><th className="text-right px-3 py-2">{expandedMeta.money ? "Net revenue" : "Count"}</th><th className="text-right px-3 py-2">Share</th></tr></thead>
                  <tbody>
                    {expandedRows.map((r) => (
                      <tr key={r.name} className="border-t">
                        <td className="px-3 py-1.5 capitalize">{r.name}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{expandedMeta.money ? inr(r.value) : Number(r.value).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">{expandedTotal ? `${Math.round((r.value / expandedTotal) * 100)}%` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <CustomizePanel open={customizing} onClose={() => setCustomizing(false)} role={role} />
      {addOpen && <div className="fixed inset-0 z-20" onClick={() => setAddOpen(false)} />}
    </div>
  );
}
