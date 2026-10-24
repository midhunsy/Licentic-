// What the personal dashboard can show: widgets, key numbers and ready-made layouts

const ALL = "all";
const SELLERS = ["admin", "company"];

// size: s = a third, m = half, l = two thirds, xl = full width (on large screens)
export const WIDGETS = [
  { id: "kpis", title: "Key numbers", roles: ALL, size: "xl", fixed: true },
  { id: "quick-actions", title: "Quick actions", roles: ALL, size: "xl", fixed: true },
  { id: "status-chart", title: "License health", subtitle: "Customer licenses by status", roles: ALL, chart: ["donut", "pie", "bar", "hbar"], defaultChart: "donut", size: "s" },
  { id: "zone-chart", title: "Customers by zone", subtitle: "Active customers, from their state", roles: ALL, chart: ["donut", "pie", "bar", "hbar"], defaultChart: "donut", size: "s" },
  { id: "expiry-chart", title: "Upcoming expiries", subtitle: "Next 90 days", roles: ALL, chart: ["bar", "hbar", "pie", "line"], defaultChart: "bar", size: "s" },
  { id: "monthly-chart", title: "New customer licenses", subtitle: "Per month", roles: ALL, chart: ["area", "line", "bar"], defaultChart: "area", size: "l", ranged: true },
  { id: "product-chart", title: "Licenses by product", subtitle: "Active customer licenses", roles: ALL, chart: ["hbar", "bar", "donut", "pie"], defaultChart: "hbar", size: "s" },
  { id: "revenue-chart", title: "Net revenue", subtitle: "Per month, after refunds", roles: SELLERS, chart: ["bar", "area", "line"], defaultChart: "bar", size: "l", ranged: true, money: true },
  { id: "partners-chart", title: "Top partners", subtitle: "By active customers", roles: [...SELLERS, "distributor"], chart: ["hbar", "bar", "pie", "donut"], defaultChart: "hbar", size: "s" },
  { id: "state-table", title: "Top states", subtitle: "Active customers", roles: ALL, size: "s" },
  { id: "stock", title: "License stock", subtitle: "Lowest pools first", roles: ALL, size: "s" },
  { id: "expiring-list", title: "Expiring in 30 days", subtitle: "Reach out before they lapse", roles: ALL, size: "s" },
  { id: "insights", title: "Insights", subtitle: "What needs your attention", roles: ALL, size: "m" },
  { id: "recent-list", title: "Recently issued", subtitle: "Latest licenses", roles: ALL, size: "m" },
];

export const SIZES = [
  { id: "s", label: "S", title: "A third of the row" },
  { id: "m", label: "M", title: "Half the row" },
  { id: "l", label: "L", title: "Two thirds of the row" },
  { id: "xl", label: "XL", title: "Full width" },
];

// Literal class names so Tailwind keeps them
export const SIZE_CLASS = {
  s: "col-span-1 lg:col-span-4",
  m: "col-span-1 lg:col-span-6",
  l: "col-span-1 md:col-span-2 lg:col-span-8",
  xl: "col-span-1 md:col-span-2 lg:col-span-12",
};

export const KPIS = [
  { id: "active", label: "Active licenses" },
  { id: "customers", label: "Active customers" },
  { id: "new", label: "New this month" },
  { id: "expiring", label: "Expiring in 30 days" },
  { id: "stock", label: "Units available" },
  { id: "utilization", label: "Stock used" },
  { id: "revenue", label: "Net revenue this month", roles: SELLERS },
];

const allowed = (item, role) => item.roles === undefined || item.roles === ALL || item.roles.includes(role);
export const widgetsFor = (role) => WIDGETS.filter((w) => allowed(w, role));
export const kpisFor = (role) => KPIS.filter((k) => allowed(k, role));
export const widgetMeta = (id) => WIDGETS.find((w) => w.id === id);

// The saved layout merged with the catalogue: unknown widgets dropped, new ones appended
export const resolveLayout = (saved, role) => {
  const available = widgetsFor(role);
  const base = (saved || available.map((w) => ({ id: w.id, visible: true }))).filter((s) => available.some((w) => w.id === s.id));
  const missing = available.filter((w) => !base.some((b) => b.id === w.id)).map((w) => ({ id: w.id, visible: true }));
  return [...base, ...missing].map((w) => ({ ...w, size: w.size || widgetMeta(w.id).size }));
};

// Ready-made layouts; widgets not listed are hidden, ones the role can't see are skipped
export const LAYOUT_PRESETS = [
  {
    id: "overview",
    label: "Complete overview",
    description: "Everything, balanced in rows of three",
    widgets: [["kpis", "xl"], ["quick-actions", "xl"], ["status-chart", "s"], ["zone-chart", "s"], ["expiry-chart", "s"], ["monthly-chart", "l"], ["product-chart", "s"], ["revenue-chart", "l"], ["partners-chart", "s"], ["state-table", "s"], ["stock", "s"], ["expiring-list", "s"], ["insights", "m"], ["recent-list", "m"]],
  },
  {
    id: "executive",
    label: "Executive",
    description: "Growth, revenue and where customers are",
    widgets: [["kpis", "xl"], ["insights", "m"], ["zone-chart", "m"], ["revenue-chart", "xl"], ["monthly-chart", "l"], ["partners-chart", "s"]],
  },
  {
    id: "operations",
    label: "Renewals and operations",
    description: "Expiries, stock and what to act on today",
    widgets: [["kpis", "xl"], ["quick-actions", "xl"], ["expiring-list", "m"], ["expiry-chart", "m"], ["status-chart", "s"], ["stock", "s"], ["insights", "s"], ["recent-list", "xl"]],
  },
  {
    id: "channel",
    label: "Partner channel",
    description: "Partners, zones and states",
    widgets: [["kpis", "xl"], ["partners-chart", "m"], ["zone-chart", "m"], ["state-table", "s"], ["product-chart", "s"], ["stock", "s"], ["monthly-chart", "xl"]],
  },
  {
    id: "minimal",
    label: "Minimal",
    description: "Just the numbers and one trend",
    widgets: [["kpis", "xl"], ["monthly-chart", "l"], ["insights", "s"]],
  },
];

export const presetLayout = (preset, role) => {
  const available = widgetsFor(role);
  const shown = preset.widgets.filter(([id]) => available.some((w) => w.id === id)).map(([id, size]) => ({ id, size, visible: true }));
  const hidden = available.filter((w) => !shown.some((s) => s.id === w.id)).map((w) => ({ id: w.id, size: w.size, visible: false }));
  return [...shown, ...hidden];
};
