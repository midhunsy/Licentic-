import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Users, Calendar, MapPin, Filter, X, Eye, Building,
  Phone, Globe, Mail, Briefcase, TrendingUp, UserCheck,
  Clock, CheckCircle2, XCircle, AlertCircle, RefreshCw, Send, Package,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import { useAuth } from "@/context/AuthContext";
import { useProductFilter } from "@/context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import { effectiveRole } from "@/lib/access";

// ============================================================
// THEME PALETTE — mirrors PendingRequests exactly
// ============================================================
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

// 3D-lift card wrapper
const Card3D = ({ children, className = "", style = {}, onClick, delay = 0 }) => (
  <div
    onClick={onClick}
    className={`relative rounded-2xl transition-all duration-500 ${onClick ? "cursor-pointer" : ""} ${className}`}
    style={{
      background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow,
      transform: "perspective(800px) rotateX(0deg)", animationDelay: `${delay}ms`, ...style,
    }}
    onMouseEnter={(e) => { e.currentTarget.style.boxShadow = T.shadowHover; e.currentTarget.style.transform = "perspective(800px) rotateX(1.5deg) translateY(-6px)"; }}
    onMouseLeave={(e) => { e.currentTarget.style.boxShadow = T.shadow; e.currentTarget.style.transform = "perspective(800px) rotateX(0deg) translateY(0)"; }}
  >
    {children}
  </div>
);

// Themed pill badge
const Pill = ({ children, bg, color, borderColor, icon: Icon }) => (
  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor}` }}>
    {Icon && <Icon className="w-3 h-3" />}
    {children}
  </span>
);

// Stat card themes
const STAT_THEMES = [
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Users,        key: "total",    label: "Total"    },
  { bg: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)", icon: Clock,        key: "pending",  label: "Pending"  },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: CheckCircle2, key: "accepted", label: "Accepted" },
  { bg: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)", icon: XCircle,      key: "rejected", label: "Rejected" },
];

// Shared select style
const selStyle = {
  background: T.skyBg, border: `1px solid ${T.border}`, borderRadius: 10,
  color: T.textDark, fontSize: 13, outline: "none", height: 40,
  paddingLeft: 12, paddingRight: 12, width: "100%", cursor: "pointer",
};

export default function PartnerProgram() {
  // ── All original state & logic untouched ──────────────────
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [distributors, setDistributors] = useState([]);
  const [selectedDistributorByApp, setSelectedDistributorByApp] = useState({});
  const { selectedProduct } = useProductFilter();
  const [selectedApp, setSelectedApp] = useState(null);
  const [filters, setFilters] = useState({ distributorStatus: "all", companyStatus: "all", joinAs: "all" });
  const [activeStatFilter, setActiveStatFilter] = useState(null);
  const { user } = useAuth();
  const userRole = effectiveRole(user);

  const fetchApplications = async () => {
    try {
      setRefreshing(true);
      const query = new URLSearchParams({ ...(selectedProduct && { productId: selectedProduct._id }) }).toString();
      const res = await API.get(`/api/partner-program${query ? `?${query}` : ""}`);
      setApplications(res.data.partnerPrograms || []);
    } catch { toast.error("Failed to load partner applications"); }
    finally { setLoading(false); setRefreshing(false); }
  };

  const fetchDistributors = async () => {
    try {
      const res = await API.get("/api/auth/get-distributors");
      setDistributors(res.data.distributors || []);
    } catch { toast.error("Failed to load distributors"); }
  };

  useEffect(() => { fetchApplications(); }, [selectedProduct]);
  useEffect(() => { if (userRole === "company" || userRole === "admin") fetchDistributors(); }, [userRole]);

  const getStatus = (app, type) => app.approval?.[type]?.status || "pending";

  const getStatusStyle = (status) => {
    switch (status) {
      case "accepted": case "approved": return { bg: "#ECFDF5", color: "#065F46", border: "#A7F3D0" };
      case "rejected":   return { bg: "#FEF2F2", color: "#991B1B", border: "#FECACA" };
      case "not_required": return { bg: T.skyBg, color: T.textMid, border: T.border };
      default:           return { bg: "#FFFBEB", color: "#92400E", border: "#FDE68A" };
    }
  };

  const getStatusIcon = (status) => {
    const p = { style: { width: 13, height: 13 } };
    switch (status) {
      case "accepted": case "approved": return <CheckCircle2 {...p} />;
      case "rejected":   return <XCircle   {...p} />;
      case "not_required": return <AlertCircle {...p} />;
      default:           return <Clock     {...p} />;
    }
  };

  const filteredApplications = applications.filter((app) => {
    const pt = app.partnershipDetails?.joinAs;
    const ds = getStatus(app, "distributor");
    const cs = getStatus(app, "company");
    if (filters.joinAs !== "all" && pt !== filters.joinAs) return false;
    if (filters.distributorStatus !== "all") {
      if (filters.distributorStatus === "pending") {
        if (pt === "channel_partner") { if (ds !== "pending") return false; } else return false;
      } else { if (ds !== filters.distributorStatus) return false; }
    }
    if (filters.companyStatus !== "all") {
      if (filters.companyStatus === "pending") { if (cs !== "pending") return false; }
      else { if (cs !== filters.companyStatus) return false; }
    }
    return true;
  });

  const resetFilters = () => { setFilters({ distributorStatus: "all", companyStatus: "all", joinAs: "all" }); setActiveStatFilter(null); };

  const updateStatus = async (id, status, remarks = "") => {
    try {
      await API.patch(`/api/partner-program/update-status/${id}`, { status, remarks });
      toast.success(`Application ${status} successfully`);
      fetchApplications();
    } catch (err) { toast.error(err.response?.data?.message || "Update failed"); }
  };

  const assignDistributor = async (appId) => {
    const sel = selectedDistributorByApp[appId];
    if (!sel) return toast.error("Please select a distributor");
    try {
      await API.patch(`/api/partner-program/assign-distributor/${appId}`, { distributorId: sel });
      toast.success("Distributor assigned successfully");
      setSelectedDistributorByApp((prev) => { const u = { ...prev }; delete u[appId]; return u; });
      fetchApplications();
    } catch (err) { toast.error(err.response?.data?.message || "Assignment failed"); }
  };

  const resendCredentials = async (appId) => {
    try {
      const { data } = await API.post(`/api/partner-program/resend-credentials/${appId}`);
      if (data.invite?.url && navigator.clipboard) await navigator.clipboard.writeText(data.invite.url).catch(() => {});
      toast.success(data.invite?.emailed ? "Invitation sent again (link also copied)" : "Invitation link copied: share it with the partner");
    } catch (err) { toast.error(err.response?.data?.message || "Failed to resend the invitation"); }
  };

  const stats = {
    total: applications.length,
    pending: applications.filter((app) => {
      const pt = app.partnershipDetails?.joinAs; const cs = getStatus(app, "company"); const ds = getStatus(app, "distributor");
      return pt === "distributor" ? cs === "pending" : cs === "pending" || (cs === "accepted" && ds === "pending");
    }).length,
    accepted: applications.filter((app) => {
      const pt = app.partnershipDetails?.joinAs; const cs = getStatus(app, "company"); const ds = getStatus(app, "distributor");
      return pt === "distributor" ? cs === "accepted" : ds === "accepted" && cs === "accepted";
    }).length,
    rejected: applications.filter((app) => getStatus(app, "distributor") === "rejected" || getStatus(app, "company") === "rejected").length,
  };

  const handleStatCardClick = (statType) => {
    setFilters({ distributorStatus: "all", companyStatus: "all", joinAs: "all" });
    setActiveStatFilter(statType);
    setTimeout(() => { document.querySelector(".applications-grid")?.scrollIntoView({ behavior: "smooth", block: "start" }); }, 100);
  };

  const displayApplications = (() => {
    const hasDropdown = filters.distributorStatus !== "all" || filters.companyStatus !== "all" || filters.joinAs !== "all";
    if (hasDropdown) return filteredApplications;
    if (activeStatFilter) {
      return applications.filter((app) => {
        const pt = app.partnershipDetails?.joinAs; const cs = getStatus(app, "company"); const ds = getStatus(app, "distributor");
        switch (activeStatFilter) {
          case "total":    return true;
          case "pending":  return pt === "distributor" ? cs === "pending" : cs === "pending" || (cs === "accepted" && ds === "pending");
          case "accepted": return pt === "distributor" ? cs === "accepted" : ds === "accepted" && cs === "accepted";
          case "rejected": return ds === "rejected" || cs === "rejected";
          default:         return true;
        }
      });
    }
    return applications;
  })();

  useEffect(() => {
    const hasDropdown = filters.distributorStatus !== "all" || filters.companyStatus !== "all" || filters.joinAs !== "all";
    if (hasDropdown && activeStatFilter) setActiveStatFilter(null);
  }, [filters, activeStatFilter]);

  const canTakeAction = (app, actionType) => {
    const pt = app.partnershipDetails?.joinAs; const ds = getStatus(app, "distributor");
    const cs = getStatus(app, "company"); const ad = app.approval?.distributor?.distributorId;
    if (actionType === "distributor") {
      if (pt !== "channel_partner" || userRole !== "distributor" || ad?._id !== user?._id || ds !== "pending" || cs !== "accepted") return false;
      return true;
    }
    if (actionType === "company") { if (userRole !== "company" && userRole !== "admin") return false; if (cs !== "pending") return false; return true; }
    return false;
  };

  const needsDistributorAssignment = (app) => {
    if (app.partnershipDetails?.joinAs !== "channel_partner") return false;
    const cs = getStatus(app, "company"); const ad = app.approval?.distributor?.distributorId; const ds = getStatus(app, "distributor");
    return cs === "accepted" && (!ad || ds === "rejected");
  };

  // ── Loading skeleton ─────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[0,1,2,3].map((i) => (
            <div key={i} className="rounded-2xl animate-pulse" style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, padding: 24 }}>
              <div className="h-4 rounded-lg mb-3" style={{ background: T.skyBg, width: "60%" }} />
              <div className="h-8 rounded-lg" style={{ background: T.skyBg, width: "40%" }} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0,1,2].map((i) => (
            <div key={i} className="rounded-2xl animate-pulse" style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, height: 280 }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
      <ActiveProductFilter />

      {/* ── Header banner ── */}
      <div className="rounded-2xl p-6" style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, boxShadow: T.shadowLg }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>Partner Applications</h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>
              {selectedProduct ? `Manage ${selectedProduct.name} partnership requests` : "Manage and review partnership requests"}
            </p>
          </div>
          <button
            onClick={fetchApplications} disabled={refreshing}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
            style={{ background: "rgba(255,255,255,0.15)", color: T.white, border: "1px solid rgba(255,255,255,0.25)", backdropFilter: "blur(10px)", cursor: "pointer" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.25)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.15)"; }}
          >
            <RefreshCw style={{ width: 16, height: 16 }} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {STAT_THEMES.map((s, i) => {
          const Icon = s.icon;
          const isActive = activeStatFilter === s.key;
          return (
            <Card3D key={i} delay={i * 80} onClick={() => handleStatCardClick(s.key)}
              style={{ cursor: "pointer", ...(isActive ? { border: `2px solid ${T.blue}`, boxShadow: `0 0 0 4px rgba(14,165,233,0.12), ${T.shadow}` } : {}) }}>
              <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: s.bg }} />
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>{s.label}</span>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: s.bg, boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
                    <Icon style={{ color: T.white, width: 18, height: 18 }} />
                  </div>
                </div>
                <p className="text-3xl font-bold" style={{ color: T.textDark }}>{stats[s.key]}</p>
                {isActive && <p className="text-xs mt-1 font-semibold" style={{ color: T.blue }}>Filtered ↑</p>}
              </div>
            </Card3D>
          );
        })}
      </div>

      {/* ── Filters card ── */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-5">
          <div className="flex flex-col lg:flex-row lg:items-end gap-4">
            <div className="flex items-center gap-2 shrink-0">
              <Filter style={{ width: 15, height: 15, color: T.blue, cursor: "pointer" }} />
              <span className="text-sm font-bold" style={{ color: T.textDark }}>Filters</span>
            </div>
            <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { label: "Partner Type", key: "joinAs", opts: [["all","All Types"],["distributor","Distributor"],["channel_partner","Channel Partner"]] },
                { label: "Distributor Status", key: "distributorStatus", opts: [["all","All Statuses"],["pending","Pending"],["accepted","Accepted"],["rejected","Rejected"],["not_required","Not Required"]] },
                { label: "Company Status", key: "companyStatus", opts: [["all","All Statuses"],["pending","Pending"],["accepted","Accepted"],["rejected","Rejected"]] },
              ].map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid, cursor: "default" }}>{f.label}</label>
                  <Select value={filters[f.key]} onValueChange={(v) => setFilters({ ...filters, [f.key]: v })}>
                    <SelectTrigger style={{ ...selStyle, cursor: "pointer" }}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {f.opts.map(([val, lbl]) => <SelectItem key={val} value={val}>{lbl}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 shrink-0"
              style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", cursor: "pointer" }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "#FEE2E2"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "#FEF2F2"; }}
            >
              <X style={{ width: 14, height: 14 }} /> Clear Filters
            </button>
          </div>
        </div>
      </Card3D>

      {/* ── Empty state ── */}
      {!displayApplications.length ? (
        <Card3D style={{ padding: 64 }}>
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
              <Users style={{ color: T.textLight, width: 28, height: 28 }} />
            </div>
            <h3 className="font-semibold text-base mb-1" style={{ color: T.textDark }}>No Applications Found</h3>
            <p className="text-sm mb-4" style={{ color: T.textMid }}>No partner applications match your current filters</p>
            <button onClick={resetFilters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}>
              <X style={{ width: 14, height: 14 }} /> Clear All Filters
            </button>
          </div>
        </Card3D>
      ) : (
        /* ── Applications grid ── */
        <div className="applications-grid grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
          {displayApplications.map((app) => {
            const distributorStatus   = getStatus(app, "distributor");
            const companyStatus       = getStatus(app, "company");
            const assignedDistributor = app.approval?.distributor?.distributorId;
            const partnerType         = app.partnershipDetails?.joinAs;
            const isChannelPartner    = partnerType === "channel_partner";
            const isDistributor       = partnerType === "distributor";
            const userCreated         = app.userCreated;

            const fullyAccepted = (isDistributor && companyStatus === "accepted") || (isChannelPartner && distributorStatus === "accepted" && companyStatus === "accepted");
            const anyRejected   = distributorStatus === "rejected" || companyStatus === "rejected";
            const accentBg      = fullyAccepted ? "linear-gradient(90deg,#10B981,#059669)" : anyRejected ? "linear-gradient(90deg,#EF4444,#DC2626)" : "linear-gradient(90deg,#F59E0B,#D97706)";

            return (
              <div key={app._id} className="relative rounded-2xl overflow-hidden transition-all duration-500"
                style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow, cursor: "pointer" }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = T.shadowHover; e.currentTarget.style.transform = "perspective(800px) rotateX(1.5deg) translateY(-6px)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = T.shadow; e.currentTarget.style.transform = "perspective(800px) rotateX(0deg) translateY(0)"; }}
              >
                {/* Accent bar */}
                <div style={{ height: 4, background: accentBg }} />

                {/* Card header */}
                <div className="p-5 pb-3">
                  <div className="flex items-start gap-3 mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-base font-bold truncate" style={{ color: T.textDark }}>{app.companyInformation?.companyName}</span>
                        <Pill bg={isDistributor ? "#F5F3FF" : T.skyBg} color={isDistributor ? "#6D28D9" : T.navy} borderColor={isDistributor ? "#DDD6FE" : T.border}>
                          {partnerType?.replace("_", " ")}
                        </Pill>
                        {app.source && (
                          <Pill bg="#EEF2FF" color="#4338CA" borderColor="#C7D2FE" icon={Package}>{app.source}</Pill>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs" style={{ color: T.textMid }}>
                        <MapPin style={{ width: 12, height: 12 }} />
                        <span className="truncate">{[app.companyInformation?.city, app.companyInformation?.state, app.companyInformation?.country].filter(Boolean).join(", ")}</span>
                      </div>
                    </div>
                  </div>

                  {/* User created ribbon */}
                  {userCreated && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl mt-2" style={{ background: "#ECFDF5", border: "1px solid #A7F3D0" }}>
                      <CheckCircle2 style={{ width: 14, height: 14, color: "#059669", flexShrink: 0 }} />
                      <span className="text-xs font-semibold flex-1" style={{ color: "#065F46" }}>User Account Created</span>
                      {(userRole === "company" || userRole === "admin") && (
                        <button onClick={() => resendCredentials(app._id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-all"
                          style={{ background: "#D1FAE5", color: "#065F46", border: "1px solid #6EE7B7", cursor: "pointer" }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "#A7F3D0"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "#D1FAE5"; }}>
                          <RefreshCw style={{ width: 11, height: 11 }} /> Resend
                        </button>
                      )}
                    </div>
                  )}

                  {/* Assigned distributor ribbon */}
                  {isChannelPartner && assignedDistributor && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl mt-2" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                      <UserCheck style={{ width: 14, height: 14, color: T.blue, flexShrink: 0 }} />
                      <span className="text-xs font-semibold" style={{ color: T.textDark }}>
                        Assigned to: <span style={{ color: T.blue }}>{assignedDistributor.name}</span>
                      </span>
                    </div>
                  )}
                </div>

                <div style={{ margin: "0 20px", height: 1, background: T.border }} />

                {/* Card body */}
                <div className="p-5 pt-3 space-y-4">
                  {/* Contact row */}
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-1.5" style={{ color: T.textMid }}>
                      <Briefcase style={{ width: 14, height: 14 }} /><span>Contact</span>
                    </div>
                    <span className="font-semibold truncate ml-2" style={{ color: T.textDark }}>{app.contactInformation?.fullName}</span>
                  </div>

                  {/* Date row */}
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: T.textMid }}>
                    <Calendar style={{ width: 13, height: 13 }} />
                    Applied on {new Date(app.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </div>

                  {/* View button */}
                  <button onClick={() => setSelectedApp(app)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300"
                    style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}`, cursor: "pointer" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.border; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = T.skyBg; }}>
                    <Eye style={{ width: 16, height: 16 }} /> View Full Details
                  </button>

                  {/* Status controls */}
                  <div className="rounded-xl p-3 space-y-2.5" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                    {/* Company */}
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0 w-24" style={{ color: T.textMid }}>
                        <div className="w-2 h-2 rounded-full" style={{ background: "#10B981" }} />Company
                      </div>
                      <Select value={companyStatus} disabled={!canTakeAction(app, "company")} onValueChange={(v) => updateStatus(app._id, v)}>
                        <SelectTrigger style={{ ...selStyle, height: 36, fontSize: 12, background: T.white, flex: 1 }}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="accepted">Accepted</SelectItem>
                          <SelectItem value="rejected">Rejected</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Distributor */}
                    {isChannelPartner && (
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0 w-24" style={{ color: T.textMid }}>
                          <div className="w-2 h-2 rounded-full" style={{ background: T.blue }} />Distributor
                        </div>
                        <Select value={distributorStatus} disabled={!canTakeAction(app, "distributor")} onValueChange={(v) => updateStatus(app._id, v)}>
                          <SelectTrigger style={{ ...selStyle, height: 36, fontSize: 12, background: T.white, flex: 1 }}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="accepted">Accepted</SelectItem>
                            <SelectItem value="rejected">Rejected</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {isChannelPartner && (userRole === "company" || userRole === "admin") && companyStatus === "accepted" && !assignedDistributor && (
                      <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                        <AlertCircle style={{ width: 13, height: 13, color: T.blue, marginTop: 1, flexShrink: 0 }} />
                        <p className="text-xs" style={{ color: T.textMid }}>Assign a distributor to proceed with approval</p>
                      </div>
                    )}
                    {isChannelPartner && userRole === "distributor" && companyStatus !== "accepted" && (
                      <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#FFFBEB", border: "1px solid #FDE68A" }}>
                        <AlertCircle style={{ width: 13, height: 13, color: "#D97706", marginTop: 1, flexShrink: 0 }} />
                        <p className="text-xs" style={{ color: "#92400E" }}>Waiting for company approval first</p>
                      </div>
                    )}
                  </div>

                  {/* Assign distributor */}
                  {isChannelPartner && (userRole === "company" || userRole === "admin") && needsDistributorAssignment(app) && (
                    <div className="rounded-xl p-3 space-y-2" style={{ background: "#FFFBEB", border: "1px solid #FDE68A" }}>
                      <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "#92400E" }}>
                        <AlertCircle style={{ width: 13, height: 13 }} />Assign Distributor
                      </div>
                      <div className="flex gap-2">
                        <Select
                          value={selectedDistributorByApp[app._id] || ""}
                          onValueChange={(value) => setSelectedDistributorByApp((prev) => ({ ...prev, [app._id]: value }))}>
                          <SelectTrigger style={{ ...selStyle, height: 36, fontSize: 12, background: T.white, border: "1px solid #FDE68A", flex: 1 }}>
                            <SelectValue placeholder="Select Distributor" />
                          </SelectTrigger>
                          <SelectContent>
                            {distributors.map((d) => (
                              <SelectItem key={d._id} value={d._id}>
                                <div className="flex items-center gap-2"><UserCheck className="w-3.5 h-3.5" />{d.name}</div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <button onClick={() => assignDistributor(app._id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                          style={{ background: "linear-gradient(135deg,#F59E0B,#D97706)", color: T.white, boxShadow: "0 3px 10px rgba(245,158,11,0.35)", whiteSpace: "nowrap", cursor: "pointer" }}
                          onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}>
                          <Send style={{ width: 13, height: 13 }} /> Assign
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Detail Modal ── */}
      <Dialog open={!!selectedApp} onOpenChange={() => setSelectedApp(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto"
          style={{ background: T.white, border: `1px solid ${T.border}`, borderRadius: 20, boxShadow: T.shadowLg }}>
          <DialogHeader className="pb-4" style={{ borderBottom: `1px solid ${T.border}` }}>
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `linear-gradient(135deg,${T.blue},${T.cyan})`, boxShadow: "0 4px 14px rgba(14,165,233,0.3)" }}>
                <Building style={{ color: T.white, width: 22, height: 22 }} />
              </div>
              <div className="flex-1">
                <DialogTitle className="text-xl font-bold mb-1" style={{ color: T.textDark }}>
                  {selectedApp?.companyInformation?.companyName}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm" style={{ color: T.textMid }}>Complete application details and information</span>
                    {selectedApp?.partnershipDetails?.joinAs && (
                      <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                        {selectedApp.partnershipDetails.joinAs.replace("_", " ")}
                      </Pill>
                    )}
                    {selectedApp?.source && (
                      <Pill bg="#EEF2FF" color="#4338CA" borderColor="#C7D2FE" icon={Package}>{selectedApp.source}</Pill>
                    )}
                  </div>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {selectedApp && (
            <div className="space-y-5 py-5">
              {/* Status overview */}
              <div className="rounded-xl p-5" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h4 className="text-xs font-bold uppercase tracking-wider mb-4 flex items-center gap-2" style={{ color: T.textMid }}>
                  <AlertCircle style={{ width: 14, height: 14, color: T.blue }} />Current Application Status
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    { label: "Company Approval",     status: selectedApp.approval?.company?.status },
                    ...(selectedApp.partnershipDetails?.joinAs === "channel_partner"
                      ? [{ label: "Distributor Approval", status: selectedApp.approval?.distributor?.status }] : []),
                  ].map((item) => {
                    const s = getStatusStyle(item.status);
                    return (
                      <div key={item.label} className="flex items-center justify-between p-4 rounded-xl" style={{ background: T.white, border: `1px solid ${T.border}` }}>
                        <span className="text-sm font-semibold" style={{ color: T.textMid }}>{item.label}</span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold"
                          style={{ background: s.bg, color: s.color, border: `1px solid ${s.border}` }}>
                          {getStatusIcon(item.status)}{item.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {selectedApp.userCreated && (
                  <div className="mt-4 flex items-center justify-between p-4 rounded-xl" style={{ background: "#ECFDF5", border: "1px solid #A7F3D0" }}>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 style={{ width: 18, height: 18, color: "#059669" }} />
                      <span className="text-sm font-bold" style={{ color: "#065F46" }}>User Account Created Successfully</span>
                    </div>
                    {(userRole === "company" || userRole === "admin") && (
                      <button onClick={() => resendCredentials(selectedApp._id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all"
                        style={{ background: "#D1FAE5", color: "#065F46", border: "1px solid #6EE7B7", cursor: "pointer" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "#A7F3D0"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "#D1FAE5"; }}>
                        <RefreshCw style={{ width: 12, height: 12 }} /> Resend invitation
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    icon: Building, title: "Company Information",
                    rows: [
                      { label: "Business Type", text: selectedApp.businessDetails?.businessType },
                      {
                        label: "Website", isLink: true,
                        href: selectedApp.companyInformation?.website,
                        text: selectedApp.companyInformation?.website || "Not provided",
                      },
                      { label: "Location", text: [selectedApp.companyInformation?.city, selectedApp.companyInformation?.state, selectedApp.companyInformation?.country].filter(Boolean).join(", ") || "—" },
                      ...(selectedApp.source ? [{ label: "Source Product", text: selectedApp.source, iconEl: <Package style={{ width: 13, height: 13, color: "#4338CA" }} /> }] : []),
                    ],
                  },
                  {
                    icon: Mail, title: "Contact Information",
                    rows: [
                      { label: "Full Name",     text: selectedApp.contactInformation?.fullName },
                      { label: "Email Address", isLink: true, href: `mailto:${selectedApp.contactInformation?.email}`, text: selectedApp.contactInformation?.email },
                      { label: "Phone Number",  isLink: true, href: `tel:${selectedApp.contactInformation?.phone}`,   text: selectedApp.contactInformation?.phone  },
                    ],
                  },
                  {
                    icon: TrendingUp, title: "Business Details",
                    rows: [
                      { label: "Years in Business",   text: selectedApp.businessDetails?.yearsInBusiness },
                      { label: "Number of Employees", text: selectedApp.businessDetails?.numberOfEmployees },
                      { label: "Existing Clients",    text: selectedApp.businessDetails?.existingClients || 0 },
                    ],
                  },
                  {
                    icon: Users, title: "Partnership Details",
                    rows: [
                      { label: "Joining As",  isPill: true, text: selectedApp.partnershipDetails?.joinAs?.replace("_", " ") },
                      { label: "Motivation",  text: selectedApp.partnershipDetails?.motivation },
                    ],
                  },
                ].map((section) => {
                  const SIcon = section.icon;
                  return (
                    <div key={section.title} className="rounded-xl p-5 space-y-4" style={{ background: T.white, border: `1px solid ${T.border}` }}>
                      <div className="flex items-center gap-2 pb-3" style={{ borderBottom: `1px solid ${T.border}` }}>
                        <SIcon style={{ width: 16, height: 16, color: T.blue }} />
                        <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid }}>{section.title}</h4>
                      </div>
                      <div className="space-y-3">
                        {section.rows.map((row) => (
                          <div key={row.label} className="flex flex-col gap-1">
                            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textLight }}>{row.label}</span>
                            {row.isPill ? (
                              <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>{row.text}</Pill>
                            ) : row.isLink && row.href ? (
                              <a href={row.href} target={row.href.startsWith("mailto") || row.href.startsWith("tel") ? "_self" : "_blank"}
                                rel="noopener noreferrer" className="text-sm font-semibold flex items-center gap-1.5 truncate" style={{ color: T.blue }}>
                                {row.iconEl}{row.text}
                              </a>
                            ) : (
                              <span className="text-sm font-semibold flex items-center gap-1.5" style={{ color: T.textDark }}>
                                {row.iconEl}{row.text || "—"}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}