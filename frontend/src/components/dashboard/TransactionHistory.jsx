import { useState, useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Calendar,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Filter,
  Download,
  Users,
  Package,
  Activity,
  CheckCircle2,
  XCircle,
  AlertCircle,
  BarChart3,
  ArrowRight,
  FileText,
  Zap,
  Award,
  Clock,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { usePagination } from "@/lib/usePagination";
import Pagination from "../other/Pagination";
import { useProductFilter } from "../../context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";

const T = {
  navy:        "#1B3A5C",
  navyLight:   "#234B73",
  blue:        "#0EA5E9",
  blueDark:    "#0284C7",
  cyan:        "#22D3EE",
  cyanSoft:    "#A5F3FC",
  skyBg:       "#E8F4FA",
  white:       "#FFFFFF",
  offWhite:    "#F0F7FB",
  textDark:    "#0F2A44",
  textMid:     "#4B6A8A",
  textLight:   "#8BAAC4",
  border:      "#D0E3F0",
  shadow:      "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:    "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

const Card3D = ({ children, className = "", style = {} }) => (
  <div
    className={`relative rounded-2xl transition-all duration-500 ${className}`}
    style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, ...style }}
    onMouseEnter={(e) => { e.currentTarget.style.boxShadow = T.shadowHover; e.currentTarget.style.transform = "perspective(1200px) rotateX(0.4deg) translateY(-3px)"; }}
    onMouseLeave={(e) => { e.currentTarget.style.boxShadow = T.shadow; e.currentTarget.style.transform = "perspective(1200px) rotateX(0deg) translateY(0)"; }}
  >
    {children}
  </div>
);

const Pill = ({ children, bg, color, borderColor }) => (
  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold" style={{ background: bg, color, border: `1px solid ${borderColor}` }}>
    {children}
  </span>
);

const STAT_THEMES = [
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Activity,    key: "totalTransactions",    label: "Total Transactions"  },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: Package,      key: "totalUnitsTransferred", label: "Units Transferred"  },
  { bg: "linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)", icon: ArrowUpRight, key: "uniqueSenders",        label: "Unique Senders"      },
  { bg: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)", icon: Users,        key: "uniqueReceivers",      label: "Unique Receivers"    },
];

const formatDate = (date, format = "short") => {
  if (!date) return "N/A";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "Invalid Date";
  if (format === "short") return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  if (format === "relative") {
    const diff = Date.now() - d;
    const m = Math.floor(diff / 60000);
    const h = Math.floor(m / 60);
    const dy = Math.floor(h / 24);
    if (m < 1)  return "Just now";
    if (m < 60) return `${m} min${m > 1 ? "s" : ""} ago`;
    if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
    if (dy < 30) return `${dy} day${dy > 1 ? "s" : ""} ago`;
    return `${Math.floor(dy / 30)} month${Math.floor(dy / 30) > 1 ? "s" : ""} ago`;
  }
  return d.toLocaleDateString();
};

const getRelevantDate = (txn) => {
  switch (txn.status?.toLowerCase()) {
    case "active":    return { date: txn.activatedDate || txn.createdDate, label: "Activated" };
    case "inactive":  return { date: txn.createdDate,                      label: "Created"   };
    case "upgraded":  return { date: txn.activatedDate,                    label: "Upgraded"  };
    case "expired":   return { date: txn.expiredDate,                      label: "Expired"   };
    case "queued":    return { date: txn.scheduledStartDate || txn.createdDate, label: "Queued" };
    case "suspended": return { date: txn.suspendedDate,                    label: "Suspended" };
    case "revoked":   return { date: txn.revokedDate,                      label: "Revoked"   };
    case "renewed":   return { date: txn.renewedDate,                      label: "Renewed"   };
    default:          return { date: txn.createdDate,                      label: "Created"   };
  }
};

const TYPE_COLORS = {
  allocation:   { bg: "#EFF6FF", color: "#1D4ED8", border: "#BFDBFE" },
  deallocation: { bg: "#FFF7ED", color: "#C2410C", border: "#FED7AA" },
  renewal:      { bg: "#F0FDF4", color: "#15803D", border: "#BBF7D0" },
  upgrade:      { bg: "#F5F3FF", color: "#6D28D9", border: "#DDD6FE" },
  default:      { bg: T.skyBg,   color: T.textMid, border: T.border  },
};

const STATUS_COLORS = {
  active:    { bg: "#ECFDF5", color: "#065F46", border: "#A7F3D0" },
  upgraded:  { bg: "#F5F3FF", color: "#5B21B6", border: "#DDD6FE" },
  inactive:  { bg: T.skyBg,   color: T.textMid, border: T.border  },
  queued:    { bg: "#FFFBEB", color: "#92400E", border: "#FDE68A" },
  suspended: { bg: "#FEF2F2", color: "#991B1B", border: "#FECACA" },
  expired:   { bg: "#FFF7ED", color: "#9A3412", border: "#FED7AA" },
  revoked:   { bg: "#FEF2F2", color: "#991B1B", border: "#FECACA" },
};

const getTypeStyle   = (t) => TYPE_COLORS[t]   || TYPE_COLORS.default;
const getStatusStyle = (s) => STATUS_COLORS[s] || STATUS_COLORS.inactive;

const getTypeIcon = (type) => {
  const s = { width: 13, height: 13 };
  switch (type) {
    case "allocation":   return <ArrowDownLeft style={s} />;
    case "deallocation": return <ArrowUpRight  style={s} />;
    case "upgrade":      return <Zap           style={s} />;
    case "renewal":      return <RefreshCw     style={s} />;
    default:             return <Activity      style={s} />;
  }
};

const getStatusIcon = (status) => {
  const s = { width: 12, height: 12 };
  switch (status) {
    case "active":    return <CheckCircle2 style={s} />;
    case "upgraded":  return <Zap         style={s} />;
    case "inactive":  return <XCircle     style={s} />;
    case "queued":    return <Clock       style={s} />;
    case "suspended": return <AlertCircle style={s} />;
    case "expired":   return <XCircle     style={s} />;
    default:          return <AlertCircle style={s} />;
  }
};

const getInitial  = (name) => (!name || typeof name !== "string") ? "D" : name.charAt(0).toUpperCase();
const displayName = (name) => (!name || typeof name !== "string") ? "Deleted User" : name;

const selStyle = {
  background: T.skyBg, border: `1px solid ${T.border}`, borderRadius: 12,
  color: T.textDark, fontSize: 14, outline: "none", height: 44,
  paddingLeft: 16, paddingRight: 16, width: "100%",
};

// Columns — no Validity, widths tuned to match screenshot layout
const COLS = [
  { key: "id",          label: "ID",           icon: FileText,      w: 110 },
  { key: "date",        label: "Date",          icon: Calendar,     w: 130 },
  { key: "type",        label: "Type",          icon: Activity,     w: 140 },
  { key: "from",        label: "From",          icon: ArrowUpRight, w: 160 },
  { key: "to",          label: "To",            icon: ArrowDownLeft,w: 160 },
  { key: "qty",         label: "QTY",           icon: Package,      w: 75  },
  { key: "licenseType", label: "License Type",  icon: Award,        w: 210 },
  { key: "status",      label: "Status",        icon: CheckCircle2, w: 130 },
  { key: "statusDate",  label: "Status Date",   icon: Clock,        w: 190 },
];

const MIN_TABLE_W = COLS.reduce((s, c) => s + c.w, 0); // ~1305px

// ────────────────────────────────────────────────────────────
export default function TransactionHistory2() {
  const [transactions, setTransactions] = useState([]);
  const [summary,      setSummary]      = useState(null);
  const { selectedProduct }             = useProductFilter();
  const [searchQuery,  setSearchQuery]  = useState("");
  const [filterType,   setFilterType]   = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [activeTab,    setActiveTab]    = useState("timeline");
  const [relation,     setRelation]     = useState("all");
  const [fromDate,     setFromDate]     = useState("");
  const [toDate,       setToDate]       = useState("");
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);
  const [showFilters,  setShowFilters]  = useState(true);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const query = new URLSearchParams({
        ...(relation !== "all" && { relation }),
        ...(fromDate && { fromDate }),
        ...(toDate   && { toDate }),
        ...(selectedProduct && { productId: selectedProduct._id }),
      }).toString();
      const res = await API.get(`/api/license/transaction-history2?${query}`);
      const mapped = (res.data.transactions || []).map((txn) => ({ id: txn.transactionId, ...txn }));
      setSummary(res.data.summary);
      setTransactions(mapped);
    } catch {
      setError("Failed to fetch transactions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTransactions(); }, [relation, fromDate, toDate, selectedProduct]);

  const filtered = transactions.filter((txn) => {
    const matchSearch = [txn.id, txn.from, txn.to, txn.type, txn.licenseType, txn.status, txn.date, txn.quantity?.toString()]
      .some((f) => f?.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchSearch && (filterType === "all" || txn.type === filterType) && (filterStatus === "all" || txn.status === filterStatus);
  });

  const { currentItems, currentPage, setCurrentPage, totalPages, indexOfFirstItem, indexOfLastItem, totalItems, itemsPerPage, setItemsPerPage } =
    usePagination(filtered, 6);

  const clearFilters = () => { setSearchQuery(""); setFilterType("all"); setFilterStatus("all"); setRelation("all"); setFromDate(""); setToDate(""); };
  const hasActiveFilters = searchQuery || filterType !== "all" || filterStatus !== "all" || relation !== "all" || fromDate || toDate;

  const exportToCSV = () => {
    const headers = ["ID","Date","Type","From","To","Quantity","License Type","Status","Status Date"];
    const rows = filtered.map((txn) => {
      const rd = getRelevantDate(txn);
      return [txn.id||"", txn.date||"", txn.type||"", displayName(txn.from), displayName(txn.to), txn.quantity||0, txn.licenseType||"", txn.status||"", rd.date ? formatDate(rd.date) : "N/A"];
    });
    const csv = [headers.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `transactions_${new Date().toISOString().split("T")[0]}.csv`;
    link.style.visibility = "hidden";
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[0,1,2,3].map((i) => (
            <div key={i} className="rounded-2xl animate-pulse" style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, padding: 24 }}>
              <div className="h-4 rounded-lg mb-3" style={{ background: T.skyBg, width: "60%" }} />
              <div className="h-8 rounded-lg" style={{ background: T.skyBg, width: "40%" }} />
            </div>
          ))}
        </div>
        <div className="rounded-2xl animate-pulse" style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, padding: 24, height: 256 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
        <Card3D style={{ padding: 32 }}>
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: "#FEF2F2", border: "1px solid #FECACA" }}>
              <XCircle style={{ color: "#EF4444", width: 28, height: 28 }} />
            </div>
            <h3 className="text-lg font-bold mb-2" style={{ color: T.textDark }}>Error Loading Transactions</h3>
            <p className="text-sm mb-4" style={{ color: T.textMid }}>{error}</p>
            <button onClick={fetchTransactions} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: `linear-gradient(135deg, ${T.blue}, ${T.blueDark})`, color: T.white }}>
              <RefreshCw style={{ width: 16, height: 16 }} /> Try Again
            </button>
          </div>
        </Card3D>
      </div>
    );
  }

  return (
    <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
      <ActiveProductFilter />

      {/* Header */}
      <div className="rounded-2xl p-6" style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, boxShadow: T.shadowLg }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>Transaction History</h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>
              {selectedProduct ? `Complete audit trail for ${selectedProduct.name} license transactions` : "Complete audit trail of license transactions"}
            </p>
          </div>
          <button onClick={fetchTransactions} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300"
            style={{ background: "rgba(255,255,255,0.15)", color: T.white, border: "1px solid rgba(255,255,255,0.25)" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.25)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.15)"; }}>
            <RefreshCw style={{ width: 16, height: 16 }} /> Refresh Data
          </button>
        </div>
      </div>

      {/* Stat cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STAT_THEMES.map((s, i) => {
            const Icon = s.icon;
            return (
              <Card3D key={i}>
                <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: s.bg }} />
                <div className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>{s.label}</span>
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: s.bg }}>
                      <Icon style={{ color: T.white, width: 18, height: 18 }} />
                    </div>
                  </div>
                  <p className="text-3xl font-bold" style={{ color: T.textDark }}>{summary[s.key]}</p>
                </div>
              </Card3D>
            );
          })}
        </div>
      )}

      {/* Filters */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-bold" style={{ color: T.textDark }}>Filters</h2>
              <p className="text-xs mt-0.5" style={{ color: T.textMid }}>Refine your search with advanced filters</p>
            </div>
            <div className="flex items-center gap-3">
              {hasActiveFilters && (
                <button onClick={clearFilters} className="text-xs font-semibold" style={{ color: T.blue }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = T.blueDark; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = T.blue; }}>
                  Clear All
                </button>
              )}
              <button onClick={() => setShowFilters(!showFilters)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
                style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
                onMouseEnter={(e) => { e.currentTarget.style.background = T.border; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = T.skyBg; }}>
                <Filter style={{ width: 14, height: 14 }} />
                {showFilters ? "Hide" : "Show"} Filters
              </button>
            </div>
          </div>
          {showFilters && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>Search Transactions</label>
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T.textLight }} />
                    <input placeholder="Search by ID, user, type, status..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ ...selStyle, paddingLeft: 40 }} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>Relation</label>
                  <Select value={relation} onValueChange={setRelation}>
                    <SelectTrigger style={selStyle}><SelectValue placeholder="All Relations" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Relations</SelectItem>
                      <SelectItem value="company-distributor">Company → Distributor</SelectItem>
                      <SelectItem value="company-channel_partner">Company → Channel Partner</SelectItem>
                      <SelectItem value="company-customer">Company → Customer</SelectItem>
                      <SelectItem value="distributor-channel_partner">Distributor → Channel Partner</SelectItem>
                      <SelectItem value="channel_partner-customer">Channel Partner → Customer</SelectItem>
                      <SelectItem value="distributor-customer">Distributor → Customer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>Transaction Type</label>
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger style={selStyle}><SelectValue placeholder="All Types" /></SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "all",          label: "All Types",    icon: Activity,      color: T.textMid  },
                        { value: "allocation",   label: "Allocation",   icon: ArrowDownLeft, color: "#1D4ED8"  },
                        { value: "deallocation", label: "Deallocation", icon: ArrowUpRight,  color: "#C2410C"  },
                        { value: "renewal",      label: "Renewal",      icon: RefreshCw,     color: "#15803D"  },
                        { value: "upgrade",      label: "Upgrade",      icon: Zap,           color: "#6D28D9"  },
                      ].map((t) => {
                        const Icon = t.icon;
                        return (
                          <SelectItem key={t.value} value={t.value}>
                            <div className="flex items-center gap-2">
                              <Icon style={{ width: 14, height: 14, color: t.color, flexShrink: 0 }} />
                              {t.label}
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>Status</label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger style={selStyle}><SelectValue placeholder="All Status" /></SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "all",       dot: "#94A3B8", label: "All Status"  },
                        { value: "active",    dot: "#10B981", label: "Active"      },
                        { value: "upgraded",  dot: "#7C3AED", label: "Upgraded"    },
                        { value: "inactive",  dot: "#94A3B8", label: "Inactive"    },
                        { value: "queued",    dot: "#F59E0B", label: "Queued"      },
                        { value: "suspended", dot: "#EF4444", label: "Suspended"   },
                        { value: "expired",   dot: "#F97316", label: "Expired"     },
                        { value: "revoked",   dot: "#DC2626", label: "Revoked"     },
                      ].map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          <div className="flex items-center gap-2">
                            <div style={{ width: 8, height: 8, borderRadius: "50%", background: s.dot, flexShrink: 0 }} />
                            {s.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>From Date</label>
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={selStyle} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>To Date</label>
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={selStyle} />
                </div>
              </div>
              {hasActiveFilters && (
                <div className="flex items-center gap-2 flex-wrap pt-4" style={{ borderTop: `1px solid ${T.border}` }}>
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>Active Filters:</span>
                  <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>{filtered.length} results</Pill>
                  {searchQuery            && <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>Search: &ldquo;{searchQuery}&rdquo;</Pill>}
                  {filterType !== "all"   && <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>Type: {filterType}</Pill>}
                  {filterStatus !== "all" && <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>Status: {filterStatus}</Pill>}
                  {relation !== "all"     && <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>{relation.replace(/-/g, " → ")}</Pill>}
                </div>
              )}
            </div>
          )}
        </div>
      </Card3D>

      {/* Tabs + Content */}
      <Card3D style={{ overflow: "hidden" }}>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.navy}, ${T.blue})` }} />

        {/* Tab bar */}
        <div className="flex items-center gap-2 p-4" style={{ borderBottom: `1px solid ${T.border}` }}>
          {[
            { value: "timeline", icon: Activity,  label: "Timeline View" },
            { value: "table",    icon: BarChart3,  label: "Table View"   },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.value;
            return (
              <button key={tab.value} onClick={() => setActiveTab(tab.value)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300"
                style={{
                  background: isActive ? `linear-gradient(135deg, ${T.blue}, ${T.blueDark})` : T.skyBg,
                  color: isActive ? T.white : T.textMid,
                  border: `1px solid ${isActive ? T.blue : T.border}`,
                  boxShadow: isActive ? "0 4px 14px rgba(14,165,233,0.35)" : "none",
                }}>
                <Icon style={{ width: 16, height: 16 }} />
                {tab.label}
              </button>
            );
          })}
          <div className="ml-auto">
            <button onClick={exportToCSV}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: `linear-gradient(135deg, ${T.navy}, ${T.navyLight})`, color: T.white, boxShadow: "0 4px 14px rgba(27,58,92,0.3)" }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}>
              <Download style={{ width: 16, height: 16 }} /> Export CSV
            </button>
          </div>
        </div>

        {/* ── Timeline View ── */}
        {activeTab === "timeline" && (
          <div style={{ overflowY: "auto", maxHeight: itemsPerPage > 10 ? "70vh" : "none" }}>
            <div className="p-6">
              {currentItems.length === 0 ? <EmptyState /> : (
                <div className="space-y-4">
                  {currentItems.map((txn, i) => {
                    const rd   = getRelevantDate(txn);
                    const tCol = getTypeStyle(txn.type);
                    const sCol = getStatusStyle(txn.status);
                    return (
                      <div key={txn.id} className="flex gap-4 group">
                        <div className="flex flex-col items-center">
                          <div className="w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-200 group-hover:scale-110"
                            style={{ background: tCol.bg, border: `1px solid ${tCol.border}`, color: tCol.color }}>
                            {getTypeIcon(txn.type)}
                          </div>
                          {i < currentItems.length - 1 && <div className="w-0.5 flex-1 mt-2 min-h-[40px]" style={{ background: T.border }} />}
                        </div>
                        <div className="flex-1 pb-4">
                          <div className="rounded-xl p-5 transition-all duration-200"
                            style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: "0 2px 8px rgba(27,58,92,0.06)" }}
                            onMouseEnter={(e) => { e.currentTarget.style.borderColor = T.blue; e.currentTarget.style.boxShadow = "0 4px 16px rgba(14,165,233,0.12)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.boxShadow = "0 2px 8px rgba(27,58,92,0.06)"; }}>
                            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-3 mb-2">
                                  <span className="text-base font-bold capitalize" style={{ color: T.textDark }}>{txn.type || "Unknown"}</span>
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                                    style={{ background: sCol.bg, color: sCol.color, border: `1px solid ${sCol.border}` }}>
                                    {getStatusIcon(txn.status)}
                                    <span className="capitalize">{txn.status || "unknown"}</span>
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-sm flex-wrap">
                                  <span className="font-semibold" style={{ color: txn.from ? T.textDark : T.textLight }}>{displayName(txn.from)}</span>
                                  <ArrowRight style={{ width: 16, height: 16, color: T.blue }} />
                                  <span className="font-semibold" style={{ color: txn.to ? T.textDark : T.textLight }}>{displayName(txn.to)}</span>
                                </div>
                              </div>
                              <div className="rounded-xl p-3 text-center" style={{ background: T.skyBg, border: `1px solid ${T.border}`, minWidth: 72 }}>
                                <div className="text-2xl font-bold" style={{ color: T.textDark }}>{txn.quantity || 0}</div>
                                <div className="text-xs" style={{ color: T.textLight }}>licenses</div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-4 text-xs pt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                              <div className="flex items-center gap-1.5" style={{ color: T.textMid }}>
                                <Package style={{ width: 14, height: 14, color: T.blue }} />
                                <span className="font-semibold">{txn.licenseType || "N/A"}</span>
                              </div>
                              {rd.date && (
                                <div className="flex items-center gap-1.5" style={{ color: T.textMid }}>
                                  <Clock style={{ width: 14, height: 14, color: "#7C3AED" }} />
                                  <span><span className="font-semibold">{rd.label}:</span> {formatDate(rd.date)}</span>
                                </div>
                              )}
                              <div className="flex items-center gap-1.5" style={{ color: T.textMid }}>
                                <Calendar style={{ width: 14, height: 14 }} />{txn.date || "N/A"}
                              </div>
                              <div className="flex items-center gap-1.5" style={{ color: T.textLight }}>
                                <FileText style={{ width: 14, height: 14 }} />
                                <span className="font-mono">{txn.id || "N/A"}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Table View ── */}
        {activeTab === "table" && (
          currentItems.length === 0 ? (
            <div className="p-6"><EmptyState /></div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", minWidth: MIN_TABLE_W, width: "100%" }}>

                {/* Header */}
                <thead>
                  <tr style={{ background: T.offWhite, borderBottom: `2px solid ${T.border}` }}>
                    {COLS.map((col) => {
                      const Icon = col.icon;
                      return (
                        <th key={col.key} style={{
                          width: col.w, minWidth: col.w,
                          padding: "13px 20px",
                          textAlign: "left",
                          whiteSpace: "nowrap",
                          position: "sticky", top: 0, background: T.offWhite, zIndex: 5,
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            {Icon && <Icon style={{ width: 13, height: 13, color: T.textLight }} />}
                            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: T.textMid }}>
                              {col.label}
                            </span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                {/* Body */}
                <tbody>
                  {currentItems.map((txn, index) => {
                    const rd   = getRelevantDate(txn);
                    const tCol = getTypeStyle(txn.type);
                    const sCol = getStatusStyle(txn.status);
                    const isEven = index % 2 === 0;

                    // Flat cell — no box border on right, just bottom separator
                    const cell = {
                      padding: "16px 20px",
                      borderBottom: `1px solid ${T.border}`,
                      verticalAlign: "middle",
                      whiteSpace: "nowrap",
                      background: "transparent",
                    };

                    return (
                      <tr key={txn.id}
                        style={{ background: isEven ? T.white : T.offWhite, transition: "background 0.12s" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "#dbeef8"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = isEven ? T.white : T.offWhite; }}>

                        {/* ID — pill style like screenshot */}
                        <td style={cell}>
                          <span style={{
                            fontFamily: "monospace", fontSize: 12, fontWeight: 700,
                            color: T.textMid,
                            background: T.skyBg, border: `1px solid ${T.border}`,
                            borderRadius: 20, padding: "4px 12px",
                            letterSpacing: "0.02em",
                          }}>
                            {txn.id || "N/A"}
                          </span>
                        </td>

                        {/* Date */}
                        <td style={cell}>
                          <span style={{ fontSize: 13, color: T.textDark, fontWeight: 500 }}>{txn.date || "N/A"}</span>
                        </td>

                        {/* Type */}
                        <td style={cell}>
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: 5,
                            padding: "5px 12px", borderRadius: 8,
                            background: tCol.bg, color: tCol.color, border: `1px solid ${tCol.border}`,
                            fontSize: 12, fontWeight: 600,
                          }}>
                            {getTypeIcon(txn.type)}
                            <span style={{ textTransform: "capitalize" }}>{txn.type || "unknown"}</span>
                          </span>
                        </td>

                        {/* From — avatar + name, no box */}
                        <td style={cell}>
                          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                            <div style={{
                              width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              background: txn.from ? T.skyBg : T.offWhite,
                              color: txn.from ? T.blue : T.textLight,
                              fontSize: 12, fontWeight: 700,
                              border: `1.5px solid ${txn.from ? T.blue + "50" : T.border}`,
                            }}>
                              {getInitial(txn.from)}
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 600, color: txn.from ? T.textDark : T.textLight }}>
                              {displayName(txn.from)}
                            </span>
                          </div>
                        </td>

                        {/* To — avatar + name, no box */}
                        <td style={cell}>
                          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                            <div style={{
                              width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              background: txn.to ? "#ECFDF5" : T.offWhite,
                              color: txn.to ? "#059669" : T.textLight,
                              fontSize: 12, fontWeight: 700,
                              border: `1.5px solid ${txn.to ? "#A7F3D0" : T.border}`,
                            }}>
                              {getInitial(txn.to)}
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 600, color: txn.to ? T.textDark : T.textLight }}>
                              {displayName(txn.to)}
                            </span>
                          </div>
                        </td>

                        {/* QTY — simple circle like screenshot */}
                        <td style={cell}>
                          <div style={{
                            width: 32, height: 32, borderRadius: "50%",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            background: T.skyBg, border: `1px solid ${T.border}`,
                            fontSize: 13, fontWeight: 700, color: T.textDark,
                          }}>
                            {txn.quantity ?? 0}
                          </div>
                        </td>

                        {/* License Type — plain text with icon */}
                        <td style={cell}>
                          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                            <Package style={{ width: 14, height: 14, color: T.textLight, flexShrink: 0 }} />
                            <span style={{ fontSize: 13, color: T.textDark, fontWeight: 500 }} title={txn.licenseType}>
                              {txn.licenseType || "N/A"}
                            </span>
                          </div>
                        </td>

                        {/* Status — pill */}
                        <td style={cell}>
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: 5,
                            padding: "5px 12px", borderRadius: 20,
                            background: sCol.bg, color: sCol.color, border: `1px solid ${sCol.border}`,
                            fontSize: 12, fontWeight: 600,
                          }}>
                            {getStatusIcon(txn.status)}
                            <span style={{ textTransform: "capitalize" }}>{txn.status || "unknown"}</span>
                          </span>
                        </td>

                        {/* Status Date — label on top, date bold, relative small — matching screenshot */}
                        <td style={cell}>
                          {rd.date ? (
                            <div>
                              <div style={{ fontSize: 11, color: T.textLight, fontWeight: 600, marginBottom: 2, textTransform: "capitalize" }}>
                                {rd.label}
                              </div>
                              <div style={{ fontSize: 14, color: T.textDark, fontWeight: 700, lineHeight: 1.2 }}>
                                {formatDate(rd.date)}
                              </div>
                              <div style={{ fontSize: 11, color: T.textLight, marginTop: 2 }}>
                                {formatDate(rd.date, "relative")}
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: T.textLight }}>N/A</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </Card3D>

      {/* Pagination */}
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        startIndex={indexOfFirstItem}
        endIndex={indexOfLastItem}
        totalItems={totalItems}
        itemsPerPage={itemsPerPage}
        onItemsPerPageChange={setItemsPerPage}
        pageSizeOptions={[5, 10, 20, 50]}
      />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-16">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
        <FileText style={{ color: T.textLight, width: 28, height: 28 }} />
      </div>
      <h3 className="font-semibold text-base" style={{ color: T.textDark }}>No transactions found</h3>
      <p className="text-sm mt-1" style={{ color: T.textMid }}>Try adjusting your filters</p>
    </div>
  );
}