import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import API from "@/api/axiosInstance";
import {
  CheckCircle, Clock, Database, Cpu, Users, Package, RefreshCw,
  AlertCircle, TrendingUp, Building, Layers, Key, BarChart3,
  Filter, X, Mail, Ban, Settings, RotateCcw, AlertTriangle,
  Info, X as XIcon, ChevronDown, ChevronUp, Zap, HardDrive,
  Server, Activity, UserPlus, FileText, Phone, Search,
} from "lucide-react";
import Pagination from "../other/Pagination";
import { usePagination } from "@/lib/usePagination";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useLicenseRefresh } from "@/context/LicenseContext";
import { useAuth } from "@/context/AuthContext";
import { useProductFilter } from "../../context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "react-toastify";
import { Clock3 } from "lucide-react";
import AlertBell from "@/components/other/AlertBell";
import { effectiveRole } from "@/lib/access";
import { T } from "./theme";
import { Card3D } from "./kit";
import { LAST_SEEN_OPTIONS, matchesLastSeen, seenAgo } from "@/lib/lastSeen";

// ============================================================
// THEME PALETTE
// ============================================================

// ============================================================
// SMART VALUE FORMATTER — storage shows MB/GB, duration shows min/hr
// ============================================================
const formatSmartValue = (key, value) => {
  const k = (key || "").toLowerCase();
  const v = Number(value) || 0;
  if (k.includes("storage")) {
    if (v === 0) return "0 MB";
    if (v >= 1024) return `${(v / 1024).toFixed(1)} GB`;
    return `${v} MB`;
  }
  if (k.includes("duration") || (k.includes("meeting") && !k.includes("user"))) {
    if (v >= 60) return `${Math.floor(v / 60)}h ${v % 60}m`;
    return `${v} meetings`;
  }
  return `${v}`;
};

const getSmartUnit = (key) => {
  const k = (key || "").toLowerCase();
  if (k.includes("storage"))  return "storage";
  if (k.includes("duration") || k.includes("meeting")) return "duration";
  if (k.includes("user"))     return "users";
  if (k.includes("call"))     return "calls";
  if (k.includes("api"))      return "API calls";
  if (k.includes("client"))   return "records";
  if (k.includes("company"))  return "companies";
  return "units";
};

// ============================================================
// ANIMATED CIRCULAR PROGRESS RING
// ============================================================
const CircularRing = ({ pct, color, size = 140, stroke = 12 }) => {
  const [animPct, setAnimPct] = useState(0);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (animPct / 100) * circ;

  useEffect(() => {
    // Restart from 0 on the next frame, then animate to the new value
    const reset = requestAnimationFrame(() => setAnimPct(0));
    const t = setTimeout(() => setAnimPct(Math.min(pct, 100)), 100);
    return () => {
      cancelAnimationFrame(reset);
      clearTimeout(t);
    };
  }, [pct]);

  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)", filter: `drop-shadow(0 0 8px ${color}55)` }}>
      {/* Subtle track */}
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.skyBg} strokeWidth={stroke} />
      {/* Glow layer */}
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke + 4}
        strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(0.34,1.56,0.64,1)", opacity: 0.2 }} />
      {/* Main ring */}
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(0.34,1.56,0.64,1)" }} />
    </svg>
  );
};

// ============================================================
// COUNT-UP ANIMATION
// ============================================================
const CountUp = ({ to, duration = 900 }) => {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const reset = requestAnimationFrame(() => setVal(0));
    if (to === 0) return () => cancelAnimationFrame(reset);
    const steps = 45;
    const inc = to / steps;
    const ms = duration / steps;
    let cur = 0;
    const interval = setInterval(() => {
      cur = Math.min(cur + inc, to);
      setVal(Math.round(cur));
      if (cur >= to) clearInterval(interval);
    }, ms);
    return () => {
      cancelAnimationFrame(reset);
      clearInterval(interval);
    };
  }, [to, duration]);
  return <>{val}</>;
};

// ============================================================
// ANIMATED BAR FILL
// ============================================================
const BarFill = ({ pct, color }) => {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setW(Math.min(pct, 100)), 120);
    return () => clearTimeout(t);
  }, [pct]);
  return (
    <div style={{
      height: "100%", borderRadius: "999px",
      width: `${w}%`,
      background: color,
      transition: "width 1.1s cubic-bezier(0.34,1.56,0.64,1)",
      boxShadow: `0 0 12px 0 ${color}66`,
    }} />
  );
};

// ============================================================
// SHARED CARD 3D
// ============================================================

const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >{children}</span>
);

const STAT_CARDS = [
  { key: "total",     label: "Total Allocations",  Icon: Layers,   accent: T.blue,  bg: T.skyBg },
  { key: "customers", label: "Total Customers",    Icon: Building, accent: T.green, bg: T.greenSoft },
  { key: "active",    label: "Active Licenses",    Icon: Key,      accent: T.amber, bg: T.amberSoft },
  { key: "suspended", label: "Suspended Licenses", Icon: Ban,      accent: T.red,   bg: T.redSoft },
  { key: "products",  label: "Total Products",     Icon: Package,  accent: T.cyan,  bg: "var(--brand-50)" },
];

// ============================================================
// STUNNING FEATURE UTILIZATION DIALOG
// ============================================================
const FeatureDialog = ({ featureDialog, setFeatureDialog, getFeatureDisplayName, getFeatureDescription }) => {
  const { open, featureKey, current, max, percentage, count, type } = featureDialog;

  if (!open || !featureKey) return null;

  const pct          = Math.min(percentage, 100);
  const isCount      = type === "count";
  const isStorage    = featureKey?.toLowerCase().includes("storage");
  const isDuration   = featureKey?.toLowerCase().includes("duration") || featureKey?.toLowerCase().includes("meeting");
  const isCritical   = pct >= 90;
  const isWarning    = pct >= 70 && pct < 90;

  const accent       = isCritical ? T.red   : isWarning ? T.amber   : T.green;
  const accentSoft   = isCritical ? T.redSoft  : isWarning ? T.amberSoft  : T.greenSoft;
  const accentBorder = isCritical ? "#FECACA"  : isWarning ? "#FDE68A"    : "#A7F3D0";
  const accentDark   = isCritical ? "#991B1B"  : isWarning ? "#92400E"    : "#065F46";

  const fmtVal = (v) => (isStorage || isDuration) ? formatSmartValue(featureKey, v) : `${v}`;
  const available = Math.max(0, (max || 0) - (current || 0));
  const unit = getSmartUnit(featureKey);

  const StatusIcon = isCritical ? AlertTriangle : isWarning ? AlertCircle : CheckCircle;

  const statusLabel = isCritical ? "approaching limit" : isWarning ? "Moderate — monitor closely" : "plenty of headroom";

  return (
    <Dialog open={open} onOpenChange={(o) => setFeatureDialog({ ...featureDialog, open: o })}>
      <DialogContent
        className="p-0 overflow-hidden rounded-3xl sm:max-w-md"
        style={{
          border: "none",
          boxShadow: "0 40px 100px -20px rgba(27,58,92,0.45), 0 0 0 1px color-mix(in srgb, var(--brand) 12%, transparent)",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
        }}
      >
        {/* ────── HERO HEADER ────── */}
        <div
          className="relative overflow-hidden"
          style={{ background: `linear-gradient(145deg, var(--brand-950) 0%, var(--brand-800) 45%, var(--brand-700) 100%)` }}
        >
          {/* decorative bg circles */}
          <div style={{ position:"absolute", top:-40, right:-40, width:160, height:160, borderRadius:"50%", background:`radial-gradient(circle, color-mix(in srgb, ${T.cyan} 13%, transparent), transparent 70%)` }} />
          <div style={{ position:"absolute", bottom:-30, left:-20, width:120, height:120, borderRadius:"50%", background:`radial-gradient(circle, color-mix(in srgb, ${T.blue} 13%, transparent), transparent 70%)` }} />
          <div style={{ position:"absolute", top:"30%", left:"40%", width:80, height:80, borderRadius:"50%", background:`radial-gradient(circle, ${accent}18, transparent 70%)` }} />

          <div className="relative px-6 pt-5 pb-2">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 mb-1">
                <div style={{ width:38, height:38, borderRadius:12, background:"rgba(34,211,238,0.18)", border:"1px solid rgba(34,211,238,0.28)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  <BarChart3 style={{ width:18, height:18, color:T.cyan }} />
                </div>
                <div>
                  <div style={{ fontSize:10, color:T.cyanSoft, fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:2 }}>Feature Analytics</div>
                  <div style={{ color: T.white, fontWeight:700, fontSize:15 }}>{getFeatureDisplayName(featureKey)}</div>
                </div>
              </DialogTitle>
            </DialogHeader>
          </div>

          {/* ── Circular gauge OR count bubble ── */}
          {/* ── Circular gauge OR count bubble ── */}
          <div style={{ display:"flex", flexDirection:"row", alignItems:"center", justifyContent:"center", gap:20, paddingBottom:16, paddingTop:4, paddingLeft:24, paddingRight:24 }}>
            {!isCount ? (
              <div style={{ position:"relative", width:90, height:90, flexShrink:0 }}>
                <CircularRing pct={pct} color={accent} size={90} stroke={9} />
                <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
                  <span style={{ fontSize:20, fontWeight:900, color:T.white, lineHeight:1 }}>
                    <CountUp to={pct} />%
                  </span>
                  <span style={{ fontSize:9, color:T.cyanSoft, marginTop:2, fontWeight:500 }}>utilized</span>
                </div>
              </div>
            ) : (
              <div style={{ width:80, height:80, borderRadius:"50%", background:"color-mix(in srgb, var(--brand) 15%, transparent)", border:"2px solid color-mix(in srgb, var(--brand) 30%, transparent)", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <span style={{ fontSize:24, fontWeight:900, color:T.white }}>
                  <CountUp to={count} />
                </span>
                <span style={{ fontSize:9, color:T.cyanSoft, marginTop:2 }}>total</span>
              </div>
            )}

            {/* status + stats inline */}
            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
              {!isCount && (
                <div style={{ display:"flex", alignItems:"center", gap:6, padding:"4px 12px", borderRadius:999, background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.14)", width:"fit-content" }}>
                  <StatusIcon style={{ width:11, height:11, color:accent }} />
                  <span style={{ fontSize:11, color:T.cyanSoft, fontWeight:600 }}>{statusLabel}</span>
                </div>
              )}
              {!isCount && (
                <div style={{ display:"flex", gap:8 }}>
                  {[
                    { label:"USED", val: fmtVal(current), bg: accentSoft, color: accentDark, border: accentBorder },
                    { label:"FREE", val: fmtVal(available), bg: "rgba(255,255,255,0.08)", color: T.white, border: "rgba(255,255,255,0.12)" },
                    { label:"LIMIT", val: fmtVal(max), bg: "color-mix(in srgb, var(--brand) 15%, transparent)", color: T.cyan, border: "color-mix(in srgb, var(--brand) 25%, transparent)" },
                  ].map(s => (
                    <div key={s.label} style={{ padding:"6px 10px", borderRadius:10, background:s.bg, border:`1px solid ${s.border}`, textAlign:"center", minWidth:52 }}>
                      <div style={{ fontSize:8, fontWeight:700, color:s.color, opacity:0.7, letterSpacing:"0.06em", marginBottom:2 }}>{s.label}</div>
                      <div style={{ fontSize:14, fontWeight:900, color:s.color, lineHeight:1 }}>{s.val}</div>
                    </div>
                  ))}
                </div>
              )}
              {isCount && (
                <div style={{ display:"flex", gap:8 }}>
                  {[
                    { label:"COUNT", val: count, bg: "rgba(255,255,255,0.08)", color: T.white, border: "rgba(255,255,255,0.12)" },
                    { label:"SHARE", val: `${pct}%`, bg: "color-mix(in srgb, var(--brand) 15%, transparent)", color: T.cyan, border: "color-mix(in srgb, var(--brand) 25%, transparent)" },
                  ].map(s => (
                    <div key={s.label} style={{ padding:"6px 10px", borderRadius:10, background:s.bg, border:`1px solid ${s.border}`, textAlign:"center", minWidth:60 }}>
                      <div style={{ fontSize:8, fontWeight:700, color:s.color, opacity:0.7, letterSpacing:"0.06em", marginBottom:2 }}>{s.label}</div>
                      <div style={{ fontSize:14, fontWeight:900, color:s.color, lineHeight:1 }}>{s.val}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ────── BODY ────── */}
        <div style={{ background:T.white, padding:"20px 24px 4px" }}>

          {/* description */}
          <div style={{ display:"flex", alignItems:"flex-start", gap:10, padding:"10px 14px", borderRadius:12, background:T.offWhite, border:`1px solid ${T.border}`, marginBottom:16 }}>
            <Info style={{ width:14, height:14, color:T.blue, marginTop:2, flexShrink:0 }} />
            <p style={{ fontSize:12, color:T.textMid, lineHeight:1.6, margin:0 }}>{getFeatureDescription(featureKey, type)}</p>
          </div>

          {/* ── ANIMATED PROGRESS BAR ── */}
          {!isCount && (
            <div style={{ marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
                <span style={{ fontSize:12, fontWeight:600, color:T.textMid }}>Utilization</span>
                <span style={{ fontSize:12, fontWeight:800, padding:"2px 10px", borderRadius:999, background:accentSoft, color:accentDark }}>{pct}%</span>
              </div>
              <div style={{ height:10, borderRadius:999, background:T.skyBg, overflow:"hidden", position:"relative" }}>
                {/* Shimmer track */}
                <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.4) 50%, transparent 100%)", backgroundSize:"200% 100%", animation:"shimmer 2s infinite", zIndex:1 }} />
                <BarFill pct={pct} color={accent} />
              </div>
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:5 }}>
                <span style={{ fontSize:10, color:T.textLight }}>0</span>
                <span style={{ fontSize:10, color:T.textLight }}>{fmtVal(max)}</span>
              </div>
            </div>
          )}

          {/* ── ALERT BANNER ── */}
          <div style={{ borderRadius:14, padding:"12px 14px", background:accentSoft, border:`1px solid ${accentBorder}`, marginBottom:20, display:"flex", gap:10, alignItems:"flex-start" }}>
            <StatusIcon style={{ width:16, height:16, color:accent, flexShrink:0, marginTop:1 }} />
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:accentDark, marginBottom:3 }}>
                {isCritical ? " High Usage " : isWarning ? "Moderate Usage" : " Few Usage "}
              </div>
              <div style={{ fontSize:11, color:accentDark, opacity:0.85, lineHeight:1.5 }}>
                {isCount
                  ? `This feature makes up ${pct}% of total count-based usage.`
                  : isCritical
                  ? `You've consumed ${pct}% of your ${unit} limit. Consider upgrading your plan soon.`
                  : isWarning
                  ? `${pct}% of your ${unit} limit used. Keep an eye on your usage.`
                  : `Only ${pct}% of your ${unit} limit used. You have ${fmtVal(available)} remaining.`}
              </div>
            </div>
          </div>
        </div>

        {/* ────── FOOTER ────── */}
        <div style={{ padding:"0 24px 20px", display:"flex", justifyContent:"flex-end", borderTop:`1px solid ${T.border}`, paddingTop:16 }}>
          <button
            onClick={() => setFeatureDialog({ ...featureDialog, open: false })}
            style={{
              display:"flex", alignItems:"center", gap:8,
              padding:"9px 22px", borderRadius:12,
              background: T.navy, color: T.white,
              fontSize:13, fontWeight:700,
              border:"none", cursor:"pointer",
              boxShadow:"0 4px 16px -4px rgba(27,58,92,0.45)",
              transition:"all 0.2s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform="scale(1.04)"; e.currentTarget.style.boxShadow="0 8px 20px -4px rgba(27,58,92,0.55)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform="scale(1)"; e.currentTarget.style.boxShadow="0 4px 16px -4px rgba(27,58,92,0.45)"; }}
          >
            <XIcon style={{ width:14, height:14 }} /> Close
          </button>
        </div>

        {/* shimmer keyframes injected inline */}
        <style>{`@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}`}</style>
      </DialogContent>
    </Dialog>
  );
};

// ============================================================
// MAIN COMPONENT
// ============================================================
export default function LicenseCards() {
  const { user } = useAuth();
  const userRole = effectiveRole(user);
  const { selectedProduct } = useProductFilter();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { refreshTrigger } = useLicenseRefresh();

  const [filter, setFilter] = useState({ product: null, type: null });
  const [statusFilter, setStatusFilter] = useState("all");
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [lastSeenFilter, setLastSeenFilter] = useState(""); // when the product app last checked in

  const [suspendDialog, setSuspendDialog] = useState({ open: false, license: null, reason: "" });
  const [reactivateDialog, setReactivateDialog] = useState({ open: false, license: null });
  const [cancelDialog, setCancelDialog] = useState({ open: false, request: null, license: null });
  const [featureDialog, setFeatureDialog] = useState({
    open: false, license: null, featureKey: null,
    current: 0, max: 0, percentage: 0, count: 0, type: "limit",
  });
  const [enterpriseDialog, setEnterpriseDialog] = useState({
    open: false, license: null, overrides: {}, customValidityDays: "", notes: "", saving: false,
    showAddFeature: false, newFeatureKey: "",
  });

  const [expandedCards, setExpandedCards] = useState({});
  const [pendingRequests, setPendingRequests] = useState({});
  const [expiryWarnings, setExpiryWarnings]   = useState([]);
  const [warningsDismissed, setWarningsDismissed] = useState(new Set());
  const [expiryDropdownOpen, setExpiryDropdownOpen] = useState(false);
  const expiryDropdownRef = useRef(null);


  useEffect(() => {
  const handler = (e) => {
    if (expiryDropdownRef.current && !expiryDropdownRef.current.contains(e.target)) {
      setExpiryDropdownOpen(false);
    }
  };
  document.addEventListener("mousedown", handler);
  return () => document.removeEventListener("mousedown", handler);
}, []);

  // ---- Fetch pending requests ----
  useEffect(() => {
    if (!userRole) return;
    const fetchPendingRequests = async () => {
      try {
        const timestamp = `?t=${Date.now()}`;
        let endpoint;
        if (userRole === "company") endpoint = `/api/license/requests/pending${timestamp}`;
        else if (["distributor", "channel_partner"].includes(userRole)) endpoint = `/api/license/requests/my-pending${timestamp}`;
        else return;
        const response = await API.get(endpoint);
        if (response.data.requestMap) {
          setPendingRequests(response.data.requestMap);
        } else {
          const requests = response.data.requests || [];
          const pendingMap = {};
          requests.forEach((req) => {
            if (req.licenseId?._id) pendingMap[req.licenseId._id] = { type: req.requestType, status: req.status, requestId: req._id };
          });
          setPendingRequests(pendingMap);
        }
      } catch (error) { console.error("Error fetching pending requests:", error); }
    };
    fetchPendingRequests();
  }, [userRole]);

  // Reloads when the product filter in the header changes, not only on first load
  useEffect(() => { if (!userRole) return; fetchLicenseData(true); fetchExpiryWarnings(); }, [userRole, selectedProduct?._id]);

  const fetchLicenseData = async () => {
    try {
      setRefreshing(true);
      const timestamp = `?t=${Date.now()}`;
      const params = new URLSearchParams();
      if (selectedProduct?._id) params.append("productId", selectedProduct._id);
      params.append("t", Date.now());
      const response = await API.get(`/api/license/active-customer?${params.toString()}`);
      setData(response.data);
      if (["company", "distributor", "channel_partner"].includes(userRole)) {
        let endpoint;
        if (userRole === "company") endpoint = `/api/license/requests/pending${timestamp}`;
        else endpoint = `/api/license/requests/my-pending${timestamp}`;
        const pendingResponse = await API.get(endpoint);
        if (pendingResponse.data.requestMap) {
          setPendingRequests(pendingResponse.data.requestMap);
        } else {
          const requests = pendingResponse.data.requests || [];
          const pendingMap = {};
          requests.forEach((req) => {
            if (req.licenseId?._id) pendingMap[req.licenseId._id] = { type: req.requestType, status: req.status, requestId: req._id };
          });
          setPendingRequests(pendingMap);
        }
      }
    } catch (error) {
      if (error.response?.status !== 403) toast.error("Failed to fetch license data");
      console.error("Error fetching license:", error);
    } finally { setLoading(false); setRefreshing(false); }
  };


  const fetchExpiryWarnings = async () => {
  try {
    const res = await API.get("/api/alerts/expiry-warnings");
    setExpiryWarnings(res.data.data || []);
  } catch {
    // silently ignore — not critical
  }
};

const handleDismissWarning = async (licenseId) => {
  setWarningsDismissed(prev => new Set([...prev, String(licenseId)]));
  try {
    await API.patch(`/api/alerts/expiry/${licenseId}/dismiss`);
  } catch { /* ignore */ }
};
  useEffect(() => {
    if (refreshTrigger > 0) {
      const timer = setTimeout(() => { fetchLicenseData(true); }, 2000);
      return () => clearTimeout(timer);
    }
  }, [refreshTrigger]);

  // ---- Feature helpers ----
  const handleFeatureClick = (key, current, max, alloc) => {
    const isCountBased = max === null || max === undefined || max === 0;
    let percentage = 0, count = 0, type = "limit";
    if (isCountBased) {
      count = current || 0; type = "count";
      const { countFeatures } = getFeaturesForDisplay(alloc);
      const totalCountUsage = countFeatures.reduce((sum, f) => sum + (f.current || 0), 0);
      if (totalCountUsage > 0) percentage = parseFloat(((current / totalCountUsage) * 100).toFixed(2));
    } else {
      if (max > 0) percentage = Math.round((current / max) * 100);
      type = "limit";
    }
    setFeatureDialog({ open: true, license: alloc, featureKey: key, current, max, percentage, count, type });
  };

  const displayUsage = (used, total, featureType = "limit") => {
    const safeUsed = used < 0 ? 0 : used;
    if (featureType === "count" || total === null || total === undefined || total === 0) return `${safeUsed}`;
    return `${safeUsed} / ${total}`;
  };

  const getAllFeatures = (alloc) => {
    const features = [];
    const addedKeys = new Set();
    const normalizeKey = (key) => key.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/limit$/, "").replace(/s$/, "");
    const hasSimilarKey = (key) => {
      const normalized = normalizeKey(key);
      for (const existingKey of addedKeys) { if (normalized === normalizeKey(existingKey)) return true; }
      return false;
    };
    const addFeature = (feature) => {
      if (!feature.key) return;
      if (hasSimilarKey(feature.key)) return;
      const isMeetHubProduct = alloc.productId?.name?.toLowerCase().includes("meethub");
      const isParticipantFeature = feature.key.toLowerCase().includes("participant");
      if (isMeetHubProduct && isParticipantFeature) return;
      const isMeetingDuration = feature.key === "meeting-duration-limit";
      if (isMeetHubProduct && isMeetingDuration) return;
      features.push(feature);
      addedKeys.add(feature.key);
    };
    if (alloc.maxLimits && typeof alloc.maxLimits === "object") {
      Object.entries(alloc.maxLimits).forEach(([key, max]) => {
        if (max !== null && max !== undefined && max !== 0) {
          const current = alloc.usage?.[key] ?? 0;
          addFeature({ key, current: Number(current) || 0, max: Number(max) || 0, type: "limit", source: "maxLimits", priority: 1 });
        }
      });
    }
    if (alloc.usage && typeof alloc.usage === "object") {
      Object.entries(alloc.usage).forEach(([key, current]) => {
        if (typeof current === "number") addFeature({ key, current: Number(current) || 0, max: null, type: "count", source: "usage", priority: 2 });
      });
    }
    if (alloc.featureUsagePercentages) {
      if (typeof alloc.featureUsagePercentages === "object" && !Array.isArray(alloc.featureUsagePercentages)) {
        Object.entries(alloc.featureUsagePercentages).forEach(([key, data]) => {
          const count = data.count || data.value || 0;
          addFeature({ key, current: Number(count) || 0, max: null, type: "count", source: "featureUsagePercentages", priority: 3 });
        });
      } else if (Array.isArray(alloc.featureUsagePercentages)) {
        alloc.featureUsagePercentages.forEach((feature, index) => {
          const key = feature.slug || feature.key || feature.name || `feature-${index}`;
          const count = feature.count || feature.value || feature.usage || 0;
          addFeature({ key, current: Number(count) || 0, max: null, type: "count", source: "featureUsagePercentages-array", priority: 3 });
        });
      }
    }
    if (alloc.licenseTypeId?.features && Array.isArray(alloc.licenseTypeId.features)) {
      alloc.licenseTypeId.features.forEach((feature, index) => {
        const key = feature.featureSlug || feature.name || `license-feature-${index}`;
        const current = alloc.usage?.[key] || 0;
        const max = alloc.maxLimits?.[key] || null;
        const isMeetHubProduct = alloc.productId?.name?.toLowerCase().includes("meethub");
        const isParticipantFeature = key.toLowerCase().includes("participant");
        if (isMeetHubProduct && isParticipantFeature) return;
        if (current > 0 || max > 0 || feature.uiLabel) {
          addFeature({ key, current: Number(current) || 0, max: max !== null ? Number(max) : null, type: max !== null ? "limit" : "count", source: "licenseTypeFeatures", uiLabel: feature.uiLabel, priority: 4 });
        }
      });
    }
    return features.sort((a, b) => (a.priority || 999) - (b.priority || 999));
  };

  const getFeaturesForDisplay = (alloc) => {
    const allFeatures = getAllFeatures(alloc);
    const limitFeatures = [];
    const countFeatures = [];
    allFeatures.forEach((feature) => {
      if (feature.type === "limit" && feature.max > 0) limitFeatures.push(feature);
      else countFeatures.push(feature);
    });
    const totalCountUsage = countFeatures.reduce((sum, f) => sum + (f.current || 0), 0);
    const countFeaturesWithPercentage = countFeatures.map((feature) => ({
      ...feature,
      percentage: totalCountUsage > 0 ? parseFloat(((feature.current / totalCountUsage) * 100).toFixed(2)) : 0,
    }));
    return { limitFeatures, countFeatures: countFeaturesWithPercentage, allFeatures: [...limitFeatures, ...countFeaturesWithPercentage] };
  };
  const getFeatureDisplayName = (key) => {
    const featureNames = {
      "user-limit": "User Limit", userLimit: "User Limit", users: "Users",
      "storage-per-user": "Storage Per User", storage: "Storage", storageLimit: "Storage",
      "api-calls-per-user": "API Calls", apiCalls: "API Calls", apiLimit: "API Calls",
      "client-record-limit": "Client Records", clients: "Clients",
      "storage-limit": "Storage", "call-log-limit": "Call Logs", calls: "Call Logs",
      "participant-limit": "Participants", participants: "Participants",
      // "meeting-duration-limit": "Meeting Duration", duration: "Meeting Duration",
      "Meetingno-limit": "Meetings",
      "company-limit": "Companies", companies: "Companies",
      "client-creation": "Client Creation", totalUsers: "Total Users",
      activeUsers: "Active Users", inactiveUsers: "Inactive Users",
      distributors: "Distributors", channelPartners: "Channel Partners",
      customers: "Customers", heartbeat: "Heartbeat", avgSessionDuration: "Avg Session",
      peakConcurrentUsers: "Peak Users", business: "Business", active: "Active",
    };
    const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (featureNames[key]) return featureNames[key];
    for (const [nameKey, displayName] of Object.entries(featureNames)) {
      const cleanNameKey = nameKey.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (cleanKey.includes(cleanNameKey) || cleanNameKey.includes(cleanKey)) return displayName;
    }
    return key.replace(/-/g, " ").replace(/([A-Z])/g, " $1").replace(/^./, (str) => str.toUpperCase());
  };

  const getFeatureIcon = (key) => {
    const iconMap = {
      user: Users, storage: Database, api: Cpu, call: Phone, client: Users,
      business: Building, company: Building, participant: Users, meeting: Clock,
      duration: Clock, heartbeat: Activity, session: Clock, peak: TrendingUp,
      active: Activity, distributor: Users, channel: Users, customer: Users,
      limit: TrendingUp, log: FileText,
    };
    const keyLower = key.toLowerCase();
    for (const [iconKey, IconComponent] of Object.entries(iconMap)) {
      if (keyLower.includes(iconKey)) return IconComponent;
    }
    return TrendingUp;
  };

  const getFeatureDescription = (key, featureType = "limit") => {
    const descriptions = {
      "user-limit": "Maximum number of users allowed",
      "storage-per-user": "Storage allocated per user",
      "api-calls-per-user": "Monthly API call limit per user",
      "client-record-limit": "Maximum number of client records",
      "storage-limit": "Total recording storage available for this license",
      "call-log-limit": "Maximum call logs stored per month",
      "participant-limit": "Maximum participants per meeting",
      // "meeting-duration-limit": "Maximum cumulative meeting duration",
      "Meetingno-limit": "Total number of meetings hosted on this license",
      "company-limit": "Number of companies supported",
      "client-creation": "Number of clients created",
      totalUsers: "Total number of users",
      activeUsers: "Active users count",
      inactiveUsers: "Inactive users count",
      distributors: "Number of distributors",
      channelPartners: "Number of channel partners",
      customers: "Number of customers",
      heartbeat: "Heartbeat activity count",
      avgSessionDuration: "Average session duration in minutes",
      peakConcurrentUsers: "Peak concurrent users count",
      business: "Number of business accounts",
      active: "Active users or sessions",
    };
    const baseDescription = descriptions[key] || `Usage information for ${getFeatureDisplayName(key)}`;
    if (featureType === "count") return `${baseDescription} (count-based tracking)`;
    return baseDescription;
  };

  const toggleCardExpansion = (licenseId) => setExpandedCards((prev) => ({ ...prev, [licenseId]: !prev[licenseId] }));

  const calculateFeaturePercentage = (feature) => {
    if (feature.type === "limit" && feature.max > 0) return Math.round((feature.current / feature.max) * 100);
    if (feature.type === "count" && feature.percentage !== undefined) return feature.percentage;
    return 0;
  };

  // ---- Suspend / Reactivate / Cancel ----
  const handleSuspendClick = (license) => setSuspendDialog({ open: true, license, reason: "" });
  const handleSuspendConfirm = async () => {
    if (!suspendDialog.reason.trim()) { toast.error("Please provide a reason for suspension"); return; }
    try {
      setRefreshing(true);
      const endpoint = userRole === "company" ? `/api/license/suspend/${suspendDialog.license._id}` : `/api/license/request-suspension/${suspendDialog.license._id}`;
      const response = await API.post(endpoint, { reason: suspendDialog.reason });
      if (userRole === "company") {
        toast.success(`License suspended successfully. ${response.data.totalSuspended} total licenses affected.`);
      } else {
        toast.success("Suspension request sent to company admin for approval.");
        setPendingRequests((prev) => ({ ...prev, [suspendDialog.license._id]: { type: "suspension", status: "pending", requestId: response.data.request?._id } }));
      }
      setSuspendDialog({ open: false, license: null, reason: "" });
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await fetchLicenseData(true);
    } catch (error) { toast.error(error.response?.data?.message || "Failed to suspend license"); }
    finally { setRefreshing(false); }
  };

  const handleReactivateClick = (license) => setReactivateDialog({ open: true, license });
  const handleReactivateConfirm = async () => {
    try {
      setRefreshing(true);
      const endpoint = userRole === "company" ? `/api/license/reactivate/${reactivateDialog.license._id}` : `/api/license/request-reactivation/${reactivateDialog.license._id}`;
      const response = await API.post(endpoint);
      if (userRole === "company") {
        toast.success(`License reactivated successfully. ${response.data.totalReactivated} total licenses affected.`);
      } else {
        toast.success("Reactivation request sent to company admin for approval.");
        setPendingRequests((prev) => ({ ...prev, [reactivateDialog.license._id]: { type: "reactivation", status: "pending", requestId: response.data.request?._id } }));
      }
      setReactivateDialog({ open: false, license: null });
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await fetchLicenseData(true);
    } catch (error) { toast.error(error.response?.data?.message || "Failed to reactivate license"); }
    finally { setRefreshing(false); }
  };

  // ---- Enterprise Customize ----
  const handleEnterpriseClick = (license) => {
    const currentLimits =
      license.maxLimits instanceof Map
        ? Object.fromEntries(license.maxLimits)
        : license.maxLimits || {};
    setEnterpriseDialog({
      open: true,
      license,
      overrides: { ...currentLimits },
      customValidityDays: license.validityDays || "",
      notes: license.enterpriseCustomization?.notes || "",
      saving: false,
    });
  };

  const handleEnterpriseSubmit = async () => {
    // Filter out empty/invalid values and convert to numbers
    const cleanedOverrides = {};
    for (const [key, value] of Object.entries(enterpriseDialog.overrides)) {
      const num = Number(value);
      if (value === "" || value === null || value === undefined) {
        toast.error(`Please enter a value for "${key.replace(/-/g, " ")}"`);
        return;
      }
      if (isNaN(num) || num < 1) {
        toast.error(`"${key.replace(/-/g, " ")}" must be at least 1`);
        return;
      }
      cleanedOverrides[key] = num;
    }

    try {
      setEnterpriseDialog((prev) => ({ ...prev, saving: true }));
      await API.patch(
        `/api/license/${enterpriseDialog.license._id}/enterprise-customize`,
        {
          overrides: cleanedOverrides,
          customValidityDays: enterpriseDialog.customValidityDays
            ? Number(enterpriseDialog.customValidityDays)
            : undefined,
          notes: enterpriseDialog.notes,
        }
      );
      toast.success("License limits updated");
      setEnterpriseDialog({ open: false, license: null, overrides: {}, customValidityDays: "", notes: "", saving: false, showAddFeature: false, newFeatureKey: "" });
      await fetchLicenseData(true);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to customize license");
      setEnterpriseDialog((prev) => ({ ...prev, saving: false }));
    }
  };

  const handleCancelRequest = async () => {
    if (!cancelDialog.request) return;
    try {
      setRefreshing(true);
      await API.post(`/api/license/requests/${cancelDialog.request.requestId}/cancel`);
      toast.success("Request cancelled successfully");
      setPendingRequests((prev) => { const newState = { ...prev }; delete newState[cancelDialog.license._id]; return newState; });
      setCancelDialog({ open: false, request: null, license: null });
      await fetchLicenseData(true);
    } catch (error) { toast.error(error.response?.data?.message || "Failed to cancel request"); }
    finally { setRefreshing(false); }
  };

  // ---- Filter ----
  const handleFilterChange = (productName, licenseTypeName = null) => {
    if (filter.product === productName && filter.type === licenseTypeName) setFilter({ product: null, type: null });
    else setFilter({ product: productName, type: licenseTypeName });
    resetPage();
  };
  const clearFilter = () => setFilter({ product: null, type: null });

  const filteredAllocations = data?.allocations?.filter((alloc) => {
    if (statusFilter === "active" && alloc.status !== "active") return false;
    if (statusFilter === "suspended" && alloc.status !== "suspended") return false;
    if (filter.product && alloc.productId?.name !== filter.product) return false;
    if (filter.type && alloc.licenseTypeId?.name !== filter.type) return false;
    if (!matchesLastSeen(alloc.lastSeenAt, lastSeenFilter)) return false;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const name = alloc.ownerUserId?.name?.toLowerCase() || "";
      const email = alloc.ownerUserId?.email?.toLowerCase() || "";
      if (!name.includes(query) && !email.includes(query)) return false;
    }
    return true;
  }) || [];

  const { currentItems, currentPage, setCurrentPage, totalPages, indexOfFirstItem, indexOfLastItem, totalItems, itemsPerPage, setItemsPerPage, resetPage } = usePagination(filteredAllocations, 9);

  const statusColors = {
    active:    { bg: T.greenSoft, color: T.green, border: "#A7F3D0" },
    expired:   { bg: T.redSoft,   color: T.red,   border: "#FECACA" },
    suspended: { bg: T.amberSoft, color: T.amber,  border: "#FDE68A" },
    pending:   { bg: T.skyBg,     color: T.blue,   border: T.border },
  };
  const statusIcons = { active: CheckCircle, expired: AlertCircle, suspended: AlertCircle, pending: Clock };
  const calculateDaysRemaining = (endDate) => Math.ceil((new Date(endDate) - new Date()) / (1000 * 60 * 60 * 24));

  // ============================================================
  // LOADING SKELETON
  // ============================================================
  if (!userRole || loading) {
    return (
      <div className="space-y-6" style={{ padding: "1.5rem" }}>
        <ActiveProductFilter />
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {[1,2,3,4,5].map((i) => (
            <Card3D key={i} className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-4 w-24 rounded animate-pulse" style={{ background: T.skyBg }} />
                <div className="h-8 w-8 rounded-lg animate-pulse" style={{ background: T.skyBg }} />
              </div>
              <div className="h-10 w-20 rounded mb-2 animate-pulse" style={{ background: T.border }} />
              <div className="h-3 w-32 rounded animate-pulse" style={{ background: T.skyBg }} />
            </Card3D>
          ))}
        </div>
        <Card3D className="h-64 p-5"><div className="animate-pulse" /></Card3D>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map((i) => (
            <Card3D key={i} className="p-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl animate-pulse" style={{ background: T.skyBg }} />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-32 rounded animate-pulse" style={{ background: T.border }} />
                  <div className="h-3 w-24 rounded animate-pulse" style={{ background: T.skyBg }} />
                </div>
              </div>
            </Card3D>
          ))}
        </div>
      </div>
    );
  }

  if (!data?.allocations?.length) {
    return (
      <Card3D className="flex flex-col items-center justify-center min-h-[400px] p-8">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4" style={{ background: T.skyBg }}>
          <Package className="w-10 h-10" style={{ color: T.blue }} />
        </div>
        <h3 className="text-lg font-bold mb-2" style={{ color: T.textDark }}>No Active Licenses</h3>
        <p className="text-center mb-6 max-w-md" style={{ color: T.textMid }}>You don{"'"}t have any active license allocations at the moment.</p>
        <button onClick={() => fetchLicenseData(true)} disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:scale-105 disabled:opacity-50"
          style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px color-mix(in srgb, var(--brand) 50%, transparent)" }}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </Card3D>
    );
  }

  const getStatValue = (key) => {
    switch (key) {
      case "total":     return data?.overview?.totalAllocations || data?.allocations?.length || 0;
      case "customers": return data?.overview?.totalCustomers || "N/A";
      case "active":    return data?.allocations?.filter((a) => a.status === "active").length || 0;
      case "suspended": return data?.allocations?.filter((a) => a.status === "suspended").length || 0;
      case "products":  return data?.overview?.productWise?.length || "N/A";
      default: return 0;
    }
  };
  const getStatSubtext = (key) => {
    switch (key) {
      case "total": return "All licenses"; case "customers": return "Active customers";
      case "active": return "Currently active"; case "suspended": return "Currently suspended";
      case "products": return "Products covered"; default: return "";
    }
  };

  // ============================================================
  // MAIN RENDER
  // ============================================================
  return (
    <div className="p-4 sm:p-6 space-y-5">

     {/* Header */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Key className="h-6 w-6 text-sky-600" /> Licenses</h1>
            <p className="mt-1 text-sm text-gray-500">Overview of your license allocations and usage</p>
          </div>
          <div className="flex items-center gap-3">

            {/* ── Expiry Alert Bell ── */}
            {["company", "distributor", "channel_partner"].includes(userRole) && (() => {
              const activeWarnings = expiryWarnings.filter(w => !w.isDismissed && !warningsDismissed.has(String(w.licenseId)));
              return (
                <div ref={expiryDropdownRef} style={{ position: "relative" }}>
                  {/* Bell button */}
                  <button
                    onClick={() => setExpiryDropdownOpen(o => !o)}
                    title="Expiry Alerts"
                    style={{
                      position: "relative", width: 40, height: 40, borderRadius: 10,
                      background: expiryDropdownOpen ? T.skyBg : T.white,
                      border: `1px solid ${T.border}`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      cursor: "pointer", color: T.textMid, transition: "all 0.2s",
                    }}
                  >
                    <Clock3 style={{ width: 18, height: 18 }} />
                    {activeWarnings.length > 0 && (
                      <span style={{
                        position: "absolute", top: -6, right: -6,
                        background: T.amber, color: "#fff",
                        fontSize: "0.5625rem", fontWeight: 800,
                        minWidth: 18, height: 18, borderRadius: 9,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        border: `2px solid ${T.white}`, padding: "0 3px",
                      }}>
                        {activeWarnings.length > 99 ? "99+" : activeWarnings.length}
                      </span>
                    )}
                  </button>

                  {/* Dropdown */}
                  {expiryDropdownOpen && (
                    <div style={{
                      position: "absolute", top: "calc(100% + 10px)", right: 0,
                      width: 380, background: T.white, borderRadius: 16,
                      boxShadow: "0 20px 60px rgba(27,58,92,0.22), 0 0 0 1px #D0E3F0",
                      zIndex: 9999, overflow: "hidden",
                      animation: "dropIn 0.18s ease-out",
                    }}>
                      {/* Dropdown header */}
                      <div style={{
                        padding: "14px 16px 12px",
                        background: T.navy,
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <Clock3 style={{ width: 16, height: 16, color: "#fff" }} />
                          <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "#fff" }}>Expiry Alerts</span>
                          {activeWarnings.length > 0 && (
                            <span style={{
                              background: T.amber, color: "#fff",
                              fontSize: "0.625rem", fontWeight: 800,
                              padding: "1px 7px", borderRadius: 20,
                            }}>
                              {activeWarnings.length} expiring
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => setExpiryDropdownOpen(false)}
                          style={{
                            background: "rgba(255,255,255,0.12)", border: "none",
                            borderRadius: 6, padding: 4, cursor: "pointer", color: "#fff",
                            display: "flex", alignItems: "center",
                          }}
                        >
                          <X style={{ width: 14, height: 14 }} />
                        </button>
                      </div>

                      {/* Dropdown body */}
                      <div style={{ maxHeight: 400, overflowY: "auto" }}>
                        {activeWarnings.length === 0 ? (
                          <div style={{ padding: 40, textAlign: "center" }}>
                            <div style={{
                              width: 48, height: 48, borderRadius: "50%",
                              background: T.skyBg, display: "flex", alignItems: "center",
                              justifyContent: "center", margin: "0 auto 12px",
                            }}>
                              <Clock3 style={{ width: 22, height: 22, color: T.textLight }} />
                            </div>
                            <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: T.textDark, marginBottom: 4 }}>All clear!</div>
                            <div style={{ fontSize: "0.6875rem", color: T.textMid }}>No licenses expiring in the next 3 days</div>
                          </div>
                        ) : (
                          activeWarnings.map(w => (
                            <div key={String(w.licenseId)} style={{
                              padding: "14px 16px",
                              borderBottom: `1px solid ${T.border}`,
                              background: w.daysRemaining === 1 ? "#FFF5F5" : "#FFFBEB",
                              borderLeft: `3px solid ${w.daysRemaining === 1 ? T.red : T.amber}`,
                              display: "flex", alignItems: "flex-start", gap: 10,
                            }}>
                              <div style={{
                                width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
                                background: w.daysRemaining === 1 ? T.redSoft : T.amberSoft,
                                border: `1.5px solid ${w.daysRemaining === 1 ? "#FECACA" : "#FDE68A"}`,
                                display: "flex", alignItems: "center", justifyContent: "center",
                              }}>
                                <Clock3 style={{ width: 15, height: 15, color: w.daysRemaining === 1 ? T.red : T.amber }} />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: w.daysRemaining === 1 ? "#991B1B" : "#92400E" }}>
                                    {w.daysRemaining === 1 ? "⚠️ Expires Tomorrow" : `Expires in ${w.daysRemaining} days`}
                                  </span>
                                  <button
                                    onClick={() => handleDismissWarning(w.licenseId)}
                                    style={{
                                      background: "none", border: "none", cursor: "pointer",
                                      padding: 4, borderRadius: 4,
                                      color: w.daysRemaining === 1 ? T.red : T.amber, opacity: 0.7,
                                    }}
                                    title="Dismiss"
                                  >
                                    <X style={{ width: 13, height: 13 }} />
                                  </button>
                                </div>
                                <p style={{ fontSize: "0.75rem", color: T.textMid, margin: 0, lineHeight: 1.5 }}>
                                  <span style={{ fontWeight: 600, color: T.textDark }}>{w.customerName}</span>
                                  {"'s "}
                                  <span style={{ fontWeight: 600, color: "#7C3AED" }}>{w.product}</span>
                                  {" — "}
                                  <span style={{ color: T.textLight }}>{w.licenseType}</span>
                                </p>
                                <p style={{ fontSize: "0.625rem", color: T.textLight, margin: "4px 0 0 0" }}>
                                  Expires: {new Date(w.expiryDate).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Dropdown footer */}
                      {activeWarnings.length > 0 && (
                        <div style={{
                          padding: "10px 16px",
                          background: T.offWhite,
                          borderTop: `1px solid ${T.border}`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                        }}>
                          <button
                            onClick={async () => {
                              for (const w of activeWarnings) {
                                await handleDismissWarning(w.licenseId);
                              }
                              setExpiryDropdownOpen(false);
                            }}
                            style={{
                              fontSize: "0.75rem", color: T.textMid, background: "none",
                              border: "none", cursor: "pointer", fontWeight: 600,
                              display: "flex", alignItems: "center", gap: 4,
                            }}
                          >
                            <CheckCircle style={{ width: 13, height: 13 }} />
                            Dismiss All
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            <button onClick={() => fetchLicenseData(true)} disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 hover:scale-105 disabled:opacity-50"
              style={{ background: T.white, color: T.textDark, border: `1px solid ${T.border}`, cursor: "pointer" }}>
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh Data"}
            </button>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {STAT_CARDS.map(({ key, label, Icon, accent, bg }, idx) => {
          // Status cards filter this list; Customers and Products open their own pages
          const isClickable = true;
          const open = () => {
            if (["total", "active", "suspended"].includes(key)) return setStatusFilter(key === "total" ? "all" : key);
            if (key === "customers") return navigate(userRole === "company" ? "/user-management?role=customer" : "/hierarchy-view");
            if (key === "products") return navigate(userRole === "company" ? "/products" : "/license-explorer");
          };
          const isSelected = (key === "total" && statusFilter === "all") || (key === "active" && statusFilter === "active") || (key === "suspended" && statusFilter === "suspended");
          return (
            <Card3D key={key} delay={idx * 80}
              onClick={isClickable ? open : undefined}
              className={`p-5 overflow-hidden ${isSelected ? "ring-2" : ""}`}
              style={isSelected ? { borderColor: accent, boxShadow: `0 0 0 2px ${accent}, ${T.shadow}` } : {}}>
              <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: accent }} />
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold" style={{ color: T.textMid }}>{label}</span>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: bg }}>
                  <Icon className="w-5 h-5" style={{ color: accent }} />
                </div>
              </div>
              <p className="text-3xl font-bold" style={{ color: T.textDark }}>{getStatValue(key)}</p>
              <div className="flex items-center gap-1.5 mt-2">
                <TrendingUp className="w-4 h-4" style={{ color: accent }} />
                <span className="text-xs font-medium" style={{ color: accent }}>{getStatSubtext(key)}</span>
              </div>
            </Card3D>
          );
        })}
      </div>

      {/* Product-wise Allocation */}
      {data?.overview?.productWise && data.overview.productWise.length > 0 && (
        <Card3D className="p-5 overflow-hidden">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold" style={{ color: T.textDark }}>Product-wise Allocation</h2>
              <p className="text-sm mt-0.5" style={{ color: T.textMid }}>Select a product or license type to filter the list below</p>
            </div>
            {(filter.product || filter.type) && (
              <button onClick={clearFilter} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors" style={{ background: T.skyBg, color: T.textMid }}>
                <X className="w-4 h-4" /> Clear Filter
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {data.overview.productWise.map((product) => {
              const isProductSelected = filter.product === product.product;
              return (
                <div key={product.product} onClick={() => handleFilterChange(product.product)}
                  className="rounded-xl p-4 transition-all cursor-pointer"
                  style={{ border: `1.5px solid ${isProductSelected ? T.blue : T.border}`, background: isProductSelected ? T.skyBg : T.white, boxShadow: isProductSelected ? `0 0 0 1px ${T.blue}` : "none" }}>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold" style={{ color: isProductSelected ? T.blue : T.textDark }}>{product.product}</h3>
                    <Pill bg={isProductSelected ? T.skyBg : T.offWhite} color={isProductSelected ? T.blue : T.textMid} border={isProductSelected ? T.blue : T.border}>{product.totalAllocations}</Pill>
                  </div>
                  <div className="space-y-3">
                    {product.licenseTypes.map((lt) => {
                      const isTypeSelected = filter.product === product.product && filter.type === lt.licenseType;
                      return (
                        <div key={lt.licenseType}
                          onClick={(e) => { e.stopPropagation(); handleFilterChange(product.product, lt.licenseType); }}
                          className="flex items-center justify-between p-3 rounded-lg transition-colors cursor-pointer"
                          style={{ background: isTypeSelected ? T.skyBg : T.offWhite, border: `1px solid ${isTypeSelected ? T.blue : "transparent"}` }}>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: T.white, border: `1px solid ${isTypeSelected ? T.blue : T.border}` }}>
                              <Key className="w-3.5 h-3.5" style={{ color: isTypeSelected ? T.blue : T.textMid }} />
                            </div>
                            <span className="text-sm font-semibold" style={{ color: isTypeSelected ? T.blue : T.textMid }}>{lt.licenseType}</span>
                          </div>
                          <span className="font-bold" style={{ color: isTypeSelected ? T.blue : T.textDark }}>{lt.allocations}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card3D>
      )}

      {/* License Allocations List */}
      <Card3D className="p-5 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.navy }} />
        <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold" style={{ color: T.textDark }}>
                {statusFilter === "active" ? "Active License Allocations" : statusFilter === "suspended" ? "Suspended License Allocations" : "All License Allocations"}
              </h2>
              {filter.product && (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: T.border }}>|</span>
                  <span className="font-semibold" style={{ color: T.blue }}>{filter.product}</span>
                  {filter.type && (<><span style={{ color: T.textLight }}>/</span><span className="font-semibold" style={{ color: T.blue }}>{filter.type}</span></>)}
                </div>
              )}
            </div>
            {filter.product && filteredAllocations.length === 0 && (
              <div className="mt-2 p-3 rounded-xl text-sm" style={{ background: T.amberSoft, border: `1px solid #FDE68A` }}>
                <div className="font-semibold" style={{ color: "#92400E" }}>No licenses found for this filter</div>
                <div style={{ color: "#A16207" }} className="mt-1">Filter: {filter.product} {filter.type ? `/ ${filter.type}` : ""}</div>
              </div>
            )}
            <p className="text-sm mt-1" style={{ color: T.textMid }}>
              {statusFilter === "active" ? "Currently active license allocations and usage" : statusFilter === "suspended" ? "Currently suspended license allocations" : "Detailed view of your current license allocations and usage"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select value={lastSeenFilter} onChange={(e) => { setLastSeenFilter(e.target.value); resetPage(); }} aria-label="Last seen"
              className="h-10 rounded-xl px-3 text-sm" style={{ border: `2px solid ${T.border}`, background: T.offWhite, color: T.textDark }}>
              {LAST_SEEN_OPTIONS.map(([v, l]) => <option key={v} value={v}>{v ? l : "Last seen: any time"}</option>)}
            </select>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T.textLight }} />
              <Input type="text" placeholder="Search by name or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-10 w-72 h-10 rounded-xl" style={{ border: `2px solid ${T.border}`, background: T.offWhite }} />
              {searchQuery && (
                <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: T.textLight }}>
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {statusFilter !== "all" && <button onClick={() => setStatusFilter("all")} className="text-sm underline" style={{ color: T.textMid }}>Show All</button>}
            <Pill bg={statusFilter === "active" ? T.amberSoft : statusFilter === "suspended" ? T.redSoft : T.skyBg}
              color={statusFilter === "active" ? T.amber : statusFilter === "suspended" ? T.red : T.blue}
              border={statusFilter === "active" ? "#FDE68A" : statusFilter === "suspended" ? "#FECACA" : T.border}>
              {filteredAllocations.length} {filteredAllocations.length === 1 ? "Allocation" : "Allocations"}
            </Pill>
          </div>
        </div>

        {filteredAllocations.length === 0 ? (
          <div className="text-center py-12 rounded-xl" style={{ border: `2px dashed ${T.border}` }}>
            <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3" style={{ background: T.skyBg }}>
              <Filter className="w-6 h-6" style={{ color: T.textLight }} />
            </div>
            <h3 className="font-bold" style={{ color: T.textDark }}>
              {filter.product || filter.type ? `No ${filter.product || ""} ${filter.type || ""} licenses found` : "No licenses match this filter"}
            </h3>
            <p className="text-sm mt-1 max-w-md mx-auto" style={{ color: T.textMid }}>
              {filter.product ? `No licenses found for "${filter.product}"${filter.type ? ` with type "${filter.type}"` : ""}.` : "Try a different filter or clear all filters."}
            </p>
            {(filter.product || filter.type) && (
              <button onClick={clearFilter} className="text-sm mt-4 px-4 py-2 rounded-xl transition-colors" style={{ color: T.blue, background: T.skyBg }}>Clear all filters</button>
            )}
          </div>
        ) : (
          <div 
            className="overflow-y-auto"
            style={{ 
              maxHeight: itemsPerPage > 12 ? "75vh" : "none",
              overflowY: itemsPerPage > 12 ? "auto" : "visible",
              paddingRight: itemsPerPage > 12 ? "4px" : "0",
            }}
          >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {currentItems.map((alloc, idx) => {
              const daysRemaining = calculateDaysRemaining(alloc.endDate);
              const StatusIcon = statusIcons[alloc.status] || Clock;
              const isExpired = daysRemaining <= 0;
              const isExpanded = expandedCards[alloc._id] || false;
              const { allFeatures } = getFeaturesForDisplay(alloc);
              const totalFeatures = allFeatures.length;
              const hasMoreThanThreeFeatures = totalFeatures > 3;
              const showMoreButton = totalFeatures > 0 && hasMoreThanThreeFeatures;
              const visibleFeatures = isExpanded ? allFeatures : allFeatures.slice(0, 3);
              const sc = statusColors[alloc.status] || statusColors.pending;

              return (
                <Card3D key={alloc._id} delay={idx * 60} className="group overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: sc.color }} />
                  <div className="p-5">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                          <Package className="w-6 h-6" style={{ color: T.blue }} />
                        </div>
                        <div>
                          <h3 className="font-bold transition-colors" style={{ color: T.textDark }}>{alloc.licenseTypeId?.name ?? "Unknown License"}</h3>
                          <p className="text-sm" style={{ color: T.textMid }}>{alloc.productId?.name ?? "Unknown Product"}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Pill bg={sc.bg} color={sc.color} border={sc.border}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          {alloc.status.charAt(0).toUpperCase() + alloc.status.slice(1)}
                        </Pill>
                        {alloc.licenseTypeId?.name?.toLowerCase() === "enterprise" && (
                          <div className="flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full" style={{ background: "#EDE9FE", color: "#7C3AED", border: "1px solid #DDD6FE" }}>
                            <Settings className="w-3 h-3" />
                            Customizable
                          </div>
                        )}
                        {alloc.status === "active" && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <Clock className="w-3.5 h-3.5" style={{ color: T.amber }} />
                            <span className="font-semibold" style={{ color: isExpired ? T.red : T.amber }}>
                              {isExpired ? "Expired" : `Expires in ${daysRemaining}d`}
                            </span>
                          </div>
                        )}
                        <div className="text-xs" style={{ color: alloc.lastSeenAt ? T.textMid : T.textLight }}
                          title={alloc.lastSeenAt ? `The product app last checked in ${new Date(alloc.lastSeenAt).toLocaleString("en-IN")}` : "The product app hasn't checked in for this license yet"}>
                          {alloc.lastSeenAt ? `Seen ${seenAgo(alloc.lastSeenAt)}` : "Never seen"}
                        </div>
                      </div>
                    </div>

                    {/* A renewal allocated while this one runs: shown here, not as another customer */}
                    {alloc.queuedLicenses?.length > 0 && (
                      <div className="mb-4 flex items-start gap-2 rounded-xl p-3 text-sm" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                        <Clock className="mt-0.5 h-4 w-4 flex-shrink-0" style={{ color: T.blue }} />
                        <div style={{ color: T.textDark }}>
                          {alloc.queuedLicenses.map((q) => (
                            <div key={q._id}>
                              <span className="font-semibold">Next: {q.licenseType || "same plan"}</span> queued
                              {q.startDate ? <>, starts {new Date(q.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</> : null}
                              {q.endDate ? <span style={{ color: T.textMid }}> · until {new Date(q.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span> : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Suspension reason */}
                    {alloc.status === "suspended" && alloc.suspensionReason && (
                      <div className="mb-4 p-3 rounded-xl" style={{ background: T.redSoft, border: `1px solid #FECACA` }}>
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: T.red }} />
                          <div className="text-sm flex-1">
                            <div className="font-semibold mb-1" style={{ color: "#991B1B" }}>Suspended</div>
                            <div style={{ color: "#B91C1C" }}>{alloc.suspensionReason}</div>
                            {alloc.suspendedAt && <div className="text-xs mt-1" style={{ color: T.red }}>Suspended on {new Date(alloc.suspendedAt).toLocaleDateString()}</div>}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Usage Stats */}
                    <div className="pt-2" style={{ borderTop: `1px solid ${T.border}` }}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-sm font-bold" style={{ color: T.textDark }}>Usage</div>
                        {showMoreButton && (
                          <button onClick={() => toggleCardExpansion(alloc._id)}
                            className="text-xs px-3 py-1 rounded-full flex items-center gap-1 transition-colors"
                            style={{ background: T.skyBg, color: T.blue }}>
                            {isExpanded ? (<><ChevronUp className="w-3 h-3" />Show Less</>) : (<><ChevronDown className="w-3 h-3" />More ({allFeatures.length - 3})</>)}
                          </button>
                        )}
                      </div>

                      {visibleFeatures.length === 0 ? (
                        <div className="text-center py-4 text-sm" style={{ color: T.textLight }}>No usage data available</div>
                      ) : (
                        <>
                          <div className="grid grid-cols-3 gap-2">
                            {/* {visibleFeatures
                              .filter((feature) => {
                                const key = feature.key?.toLowerCase() || "";

                                return !(
                                  key.includes("auto-sync") ||
                                  key.includes("sync-interval") ||
                                );
                              })
                              .map((feature) => { */}
                            {visibleFeatures
                              .filter((feature) => feature.key !== "auto-sync" )
                              .map((feature) => {
                              const percentage = calculateFeaturePercentage(feature);
                              const IconComponent = getFeatureIcon(feature.key);
                              const pctColor = feature.type === "count" ? T.blue : percentage >= 90 ? T.red : percentage >= 70 ? T.amber : T.green;
                              const pctBg = feature.type === "count" ? T.skyBg : percentage >= 90 ? T.redSoft : percentage >= 70 ? T.amberSoft : T.greenSoft;
                              return (
                                <div key={feature.key}
                                  onClick={() => handleFeatureClick(feature.key, feature.current, feature.max, alloc)}
                                  className="p-3 rounded-xl text-center cursor-pointer transition-all hover:scale-105"
                                  style={{ background: T.offWhite, border: feature.type === "count" ? `1px solid ${T.border}` : `1px solid transparent` }}
                                  title={`${getFeatureDisplayName(feature.key)}: ${displayUsage(feature.current, feature.max, feature.type)}`}>
                                  <div className="flex items-center justify-center gap-1 mb-1">
                                    <IconComponent className="w-4 h-4" style={{ color: T.textMid }} />
                                  </div>
                                  <div className="text-xs truncate mb-1" style={{ color: T.textLight }}>{getFeatureDisplayName(feature.key)}</div>
                                  <div className="font-bold text-sm mb-1" style={{ color: T.textDark }}>{displayUsage(feature.current, feature.max, feature.type)}</div>
                                  <div className="mt-1">
                                    <span className="text-xs px-2 py-0.5 rounded-full font-semibold" style={{ background: pctBg, color: pctColor }}>
                                      {feature.type === "count" ? `${feature.percentage}%` : `${percentage}%`}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          {!isExpanded && showMoreButton && (
                            <div className="mt-3 text-center">
                              <div className="text-xs" style={{ color: T.textLight }}>+{allFeatures.length - 3} more features available</div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Enabled Features */}
                    {alloc.licenseTypeId?.features?.length > 0 && (
                      <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                        <p className="text-xs font-bold mb-2" style={{ color: T.textLight }}>Enabled Features</p>
                        <ul className="space-y-1">
                          {alloc.licenseTypeId.features.slice(0, 3).map((f) => (
                            <li key={f.featureSlug} className="text-xs flex items-center gap-2" style={{ color: T.textMid }}>
                              <CheckCircle className="w-3 h-3" style={{ color: T.green }} />
                              <span>{f.uiLabel}</span>
                            </li>
                          ))}
                          {alloc.licenseTypeId.features.length > 3 && (
                            <li className="text-xs pl-5" style={{ color: T.textLight }}>+{alloc.licenseTypeId.features.length - 3} more...</li>
                          )}
                        </ul>
                      </div>
                    )}

                    {/* Footer */}
                    <div className="space-y-3 pt-4 mt-4" style={{ borderTop: `1px solid ${T.border}` }}>
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: T.skyBg }}>
                          <Users className="w-4 h-4" style={{ color: T.blue }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold truncate" style={{ color: T.textDark }}>{alloc.ownerUserId?.name ?? "Unknown User"}</p>
                          {alloc.ownerUserId?.email && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <Mail className="w-3 h-3 flex-shrink-0" style={{ color: T.textLight }} />
                              <p className="text-xs truncate" style={{ color: T.textMid }}>{alloc.ownerUserId.email}</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {alloc.licenseKey && (
                        <button
                          onClick={() => navigate(`/license-explorer?q=${encodeURIComponent(alloc.licenseKey)}`)}
                          className="w-full mb-2 text-xs font-semibold underline-offset-2 hover:underline text-left"
                          style={{ color: T.blue }}
                        >
                          View details, devices and payments →
                        </button>
                      )}

                      {alloc.ownerUserId?.role === "customer" && (
                        <>
                          {alloc.status === "active" && (
                            <>
                              {pendingRequests[alloc._id]?.type === "suspension" && pendingRequests[alloc._id]?.status === "pending" ? (
                                userRole === "company" ? (
                                  <button disabled className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl cursor-not-allowed text-sm font-semibold opacity-75" style={{ background: T.amberSoft, color: T.amber, border: `1px solid #FDE68A` }}>
                                    <Clock className="w-4 h-4" /> Suspension Approval Pending
                                  </button>
                                ) : (
                                  <div className="space-y-2">
                                    <button disabled className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl cursor-not-allowed text-sm font-semibold opacity-75" style={{ background: T.amberSoft, color: T.amber, border: `1px solid #FDE68A` }}>
                                      <Clock className="w-4 h-4" /> Suspension Approval Pending
                                    </button>
                                    <button onClick={() => setCancelDialog({ open: true, request: pendingRequests[alloc._id], license: alloc })} disabled={refreshing} className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50" style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}>
                                      <X className="w-4 h-4" /> Cancel Request
                                    </button>
                                  </div>
                                )
                              ) : (
                                <button onClick={() => handleSuspendClick(alloc)} disabled={refreshing} className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50" style={{ background: T.redSoft, color: T.red, border: `1px solid #FECACA`,  cursor: "pointer" }}>
                                  <Ban className="w-4 h-4" /> {userRole === "company" ? "Suspend License" : "Request Suspension"}
                                </button>
                              )}
                            </>
                          )}
                          {alloc.status === "suspended" && (
                            <>
                              {pendingRequests[alloc._id]?.type === "reactivation" && pendingRequests[alloc._id]?.status === "pending" ? (
                                userRole === "company" ? (
                                  <button disabled className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl cursor-not-allowed text-sm font-semibold opacity-75" style={{ background: T.amberSoft, color: T.amber, border: `1px solid #FDE68A` }}>
                                    <Clock className="w-4 h-4" /> Reactivation Approval Pending
                                  </button>
                                ) : (
                                  <div className="space-y-2">
                                    <button disabled className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl cursor-not-allowed text-sm font-semibold opacity-75" style={{ background: T.amberSoft, color: T.amber, border: `1px solid #FDE68A` }}>
                                      <Clock className="w-4 h-4" /> Reactivation Approval Pending
                                    </button>
                                    <button onClick={() => setCancelDialog({ open: true, request: pendingRequests[alloc._id], license: alloc })} disabled={refreshing} className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50" style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}>
                                      <X className="w-4 h-4" /> Cancel Request
                                    </button>
                                  </div>
                                )
                              ) : (
                                <button onClick={() => handleReactivateClick(alloc)} disabled={refreshing} className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50" style={{ background: T.greenSoft, color: T.green, border: `1px solid #A7F3D0`, cursor: "pointer" }}>
                                  <RotateCcw className="w-4 h-4" /> {userRole === "company" ? "Reactivate License" : "Request Reactivation"}
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}
                    {/* Customize limits — company only, any active license (e.g. seats or add-ons sold after checkout) */}
                      {userRole === "company" && alloc.status === "active" && (
                        <button
                          onClick={() => handleEnterpriseClick(alloc)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
                          style={{ background: T.purpleSoft || "#EDE9FE", color: "#7C3AED", border: "1px solid #DDD6FE", cursor: "pointer" }}
                        >
                          <Settings className="w-4 h-4" /> {alloc.licenseTypeId?.name?.toLowerCase() === "enterprise" ? "Enterprise Customize" : "Customize limits"}
                        </button>
                      )}
                    </div>
                  </div>
                </Card3D>
              );
            })}
          </div>
         </div> 
        )}
      </Card3D>

      {/* Pagination */}
      <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage}
        startIndex={indexOfFirstItem} endIndex={indexOfLastItem} totalItems={totalItems}
        itemsPerPage={itemsPerPage} onItemsPerPageChange={setItemsPerPage} pageSizeOptions={[5, 10, 20, 50]} />

      {/* ======== ANIMATED FEATURE UTILIZATION DIALOG ======== */}
      <FeatureDialog
        featureDialog={featureDialog}
        setFeatureDialog={setFeatureDialog}
        getFeatureDisplayName={getFeatureDisplayName}
        getFeatureDescription={getFeatureDescription}
        getFeaturesForDisplay={getFeaturesForDisplay}
      />

      {/* ======== Suspend Dialog ======== */}
      <AlertDialog open={suspendDialog.open} onOpenChange={(open) => !open && setSuspendDialog({ open: false, license: null, reason: "" })}>
        <AlertDialogContent className="rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Ban className="w-5 h-5" style={{ color: T.red }} />
              <span style={{ color: T.textDark }}>{userRole === "company" ? "Suspend License" : "Request License Suspension"}</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-4 mt-4">
                <div className="p-3 rounded-xl text-sm" style={{ background: T.amberSoft, color: "#92400E", border: `1px solid #FDE68A` }}>
                  <strong>{userRole === "company" ? "Warning" : "Note"}:</strong>{" "}
                  {userRole === "company" ? "This will suspend the license and all child licenses in the hierarchy. The customer will lose access immediately." : "This will send a suspension request to the company admin for review. The license will remain active until approved."}
                </div>
                {suspendDialog.license && (
                  <div className="text-sm">
                    <div className="font-bold mb-2" style={{ color: T.textDark }}>License Details:</div>
                    <div className="space-y-1.5" style={{ color: T.textMid }}>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Owner:</span><span className="font-semibold">{suspendDialog.license.ownerUserId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Email:</span><span className="font-semibold">{suspendDialog.license.ownerUserId?.email}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Product:</span><span className="font-semibold">{suspendDialog.license.productId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Type:</span><span className="font-semibold">{suspendDialog.license.licenseTypeId?.name}</span></div>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="suspension-reason" style={{ color: T.textMid }}>Reason for Suspension <span style={{ color: T.red }}>*</span></Label>
                  <Input id="suspension-reason" placeholder="e.g., Non-payment, contract termination, policy violation..." value={suspendDialog.reason} onChange={(e) => setSuspendDialog({ ...suspendDialog, reason: e.target.value })} className="w-full rounded-xl" style={{ border: `2px solid ${T.border}`, background: T.offWhite }} />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSuspendDialog({ open: false, license: null, reason: "" })} className="rounded-xl" style={{ borderColor: T.border, color: T.textMid }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSuspendConfirm} disabled={!suspendDialog.reason.trim() || refreshing} className="rounded-xl font-semibold" style={{ background: T.red, color: T.white }}>
              {refreshing ? (userRole === "company" ? "Suspending..." : "Sending Request...") : userRole === "company" ? "Suspend License" : "Send Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ======== Reactivation Dialog ======== */}
      <AlertDialog open={reactivateDialog.open} onOpenChange={(open) => !open && setReactivateDialog({ open: false, license: null })}>
        <AlertDialogContent className="rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5" style={{ color: T.green }} />
              <span style={{ color: T.textDark }}>{userRole === "company" ? "Reactivate License" : "Request License Reactivation"}</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-4 mt-4">
                <div className="p-3 rounded-xl text-sm" style={{ background: T.skyBg, color: T.navy, border: `1px solid ${T.border}` }}>
                  <strong>{userRole === "company" ? "Confirm" : "Note"}:</strong>{" "}
                  {userRole === "company" ? "This will reactivate the license and all suspended child licenses. The customer will regain access immediately." : "This will send a reactivation request to the company admin for review. The license will remain suspended until approved."}
                </div>
                {reactivateDialog.license && (
                  <div className="text-sm">
                    <div className="font-bold mb-2" style={{ color: T.textDark }}>License Details:</div>
                    <div className="space-y-1.5" style={{ color: T.textMid }}>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Owner:</span><span className="font-semibold">{reactivateDialog.license.ownerUserId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Email:</span><span className="font-semibold">{reactivateDialog.license.ownerUserId?.email}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Product:</span><span className="font-semibold">{reactivateDialog.license.productId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Type:</span><span className="font-semibold">{reactivateDialog.license.licenseTypeId?.name}</span></div>
                    </div>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReactivateDialog({ open: false, license: null })} className="rounded-xl" style={{ borderColor: T.border, color: T.textMid }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleReactivateConfirm} disabled={refreshing} className="rounded-xl font-semibold" style={{ background: T.green, color: T.white }}>
              {refreshing ? (userRole === "company" ? "Reactivating..." : "Sending Request...") : userRole === "company" ? "Reactivate License" : "Send Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ======== Cancel Request Dialog ======== */}
      <AlertDialog open={cancelDialog.open} onOpenChange={(open) => !open && setCancelDialog({ open: false, request: null, license: null })}>
        <AlertDialogContent className="rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <X className="w-5 h-5" style={{ color: T.textMid }} />
              <span style={{ color: T.textDark }}>Cancel Request</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-4 mt-4">
                <div className="p-3 rounded-xl text-sm" style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}>
                  <strong>Note:</strong> This will cancel your pending {cancelDialog.request?.type === "suspension" ? "suspension" : "reactivation"} request. The license will remain in its current state.
                </div>
                {cancelDialog.license && (
                  <div className="text-sm">
                    <div className="font-bold mb-2" style={{ color: T.textDark }}>License Details:</div>
                    <div className="space-y-1.5" style={{ color: T.textMid }}>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Owner:</span><span className="font-semibold">{cancelDialog.license.ownerUserId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Product:</span><span className="font-semibold">{cancelDialog.license.productId?.name}</span></div>
                      <div className="flex items-center gap-2"><span style={{ color: T.textLight }}>Request Type:</span><span className="font-semibold capitalize">{cancelDialog.request?.type}</span></div>
                    </div>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setCancelDialog({ open: false, request: null, license: null })} className="rounded-xl" style={{ borderColor: T.border, color: T.textMid }}>Keep Request</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelRequest} disabled={refreshing} className="rounded-xl font-semibold" style={{ background: T.navy, color: T.white }}>
              {refreshing ? "Cancelling..." : "Cancel Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    {/* ======== Enterprise Customize Dialog ======== */}
      {enterpriseDialog.open && (
        <Dialog open={enterpriseDialog.open} onOpenChange={(o) => !o && setEnterpriseDialog({ open: false, license: null, overrides: {}, customValidityDays: "", notes: "", saving: false })}>
          <DialogContent className="rounded-2xl max-w-lg" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2" style={{ color: T.textDark }}>
                <Settings className="w-5 h-5" style={{ color: "#7C3AED" }} />
                Enterprise Customize — {enterpriseDialog.license?.licenseTypeId?.name}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 mt-2 max-h-[60vh] overflow-y-auto pr-1">
              {/* Feature Overrides */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-bold" style={{ color: T.textDark }}>Feature Limits</p>
                  <button
                    onClick={() => setEnterpriseDialog((prev) => ({ ...prev, showAddFeature: !prev.showAddFeature, newFeatureKey: "" }))}
                    className="text-xs px-3 py-1 rounded-lg font-semibold"
                    style={{ background: "#EDE9FE", color: "#7C3AED", border: "1px solid #DDD6FE", cursor: "pointer" }}
                  >
                    {enterpriseDialog.showAddFeature ? "✕ Cancel" : "+ Add Feature"}
                  </button>
                </div>
                {/* Inline Add Feature Panel */}
                {enterpriseDialog.showAddFeature && (
                  <div className="mb-3 p-4 rounded-xl space-y-3" style={{ background: "#F5F3FF", border: "1px solid #DDD6FE" }}>
                    <p className="text-xs font-bold" style={{ color: "#7C3AED" }}>Add Feature Limit</p>

                    {/* Quick-pick from known slugs */}
                    {(() => {
                      const knownSlugs = [
                        { key: "user-limit", label: "User Limit" },
                        { key: "storage-per-user", label: "Storage Per User (MB)" },
                        { key: "api-calls-per-user", label: "API Calls Per User" },
                        { key: "client-record-limit", label: "Client Records" },
                        { key: "storage-limit", label: "Storage Limit (MB)" },
                        { key: "call-log-limit", label: "Call Logs" },
                        { key: "company-limit", label: "Company Limit" },
                        { key: "whatsapp-numbers", label: "WhatsApp Numbers" },
                        { key: "Meetingno-limit", label: "Meeting Count" },
                      ].filter(s => !enterpriseDialog.overrides[s.key]);

                      return knownSlugs.length > 0 ? (
                        <div>
                          <p className="text-xs mb-2" style={{ color: "#7C3AED", opacity: 0.7 }}>Quick select:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {knownSlugs.map(s => (
                              <button
                                key={s.key}
                                onClick={() => {
                                  setEnterpriseDialog((prev) => ({
                                    ...prev,
                                    overrides: { ...prev.overrides, [s.key]: "" },
                                    showAddFeature: false,
                                    newFeatureKey: "",
                                  }));
                                }}
                                className="text-xs px-2.5 py-1 rounded-lg transition-all hover:scale-105"
                                style={{ background: "#EDE9FE", color: "#7C3AED", border: "1px solid #C4B5FD", cursor: "pointer" }}
                              >
                                {s.label}
                                <span className="ml-1 opacity-50 font-mono text-xs">({s.key})</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null;
                    })()}

                    {/* Custom key input */}
                    <div>
                      <p className="text-xs mb-1.5" style={{ color: "#7C3AED", opacity: 0.7 }}>Or enter custom slug:</p>
                      <div className="flex gap-2">
                        <Input
                          placeholder="e.g. custom-feature-limit"
                          value={enterpriseDialog.newFeatureKey || ""}
                          onChange={(e) => setEnterpriseDialog((prev) => ({ ...prev, newFeatureKey: e.target.value }))}
                          className="rounded-xl text-sm flex-1"
                          style={{ border: "2px solid #C4B5FD", background: "#fff" }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const k = enterpriseDialog.newFeatureKey?.trim();
                              if (k && !enterpriseDialog.overrides[k]) {
                                setEnterpriseDialog((prev) => ({
                                  ...prev,
                                  overrides: { ...prev.overrides, [k]: 0 },
                                  showAddFeature: false,
                                  newFeatureKey: "",
                                }));
                              }
                            }
                          }}
                        />
                        <button
                          onClick={() => {
                            const k = enterpriseDialog.newFeatureKey?.trim();
                            if (k && !enterpriseDialog.overrides[k]) {
                              setEnterpriseDialog((prev) => ({
                                ...prev,
                                overrides: { ...prev.overrides, [k]: 0 },
                                showAddFeature: false,
                                newFeatureKey: "",
                              }));
                            }
                          }}
                          className="px-3 py-2 rounded-xl text-sm font-semibold"
                          style={{ background: "#7C3AED", color: "#fff", border: "none", cursor: "pointer" }}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {Object.keys(enterpriseDialog.overrides).length === 0 && (
                  <div className="text-center py-6 rounded-xl text-sm" style={{ background: "#F5F3FF", border: "1px dashed #DDD6FE", color: "#7C3AED" }}>
                    No features set yet. Click <strong>+ Add Feature</strong> to customize.
                  </div>
                )}
                <div className="space-y-3">
                  {Object.entries(enterpriseDialog.overrides).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-4 p-3 rounded-xl" style={{ background: T.offWhite, border: `1px solid ${T.border}` }}>
                      <div>
                        <p className="text-sm font-semibold capitalize" style={{ color: T.textDark }}>
                          {key.replace(/-/g, " ")}
                        </p>
                        <p className="text-xs" style={{ color: T.textLight }}>Current usage: {
                          enterpriseDialog.license?.usage instanceof Map
                            ? (enterpriseDialog.license.usage.get(key) || 0)
                            : (enterpriseDialog.license?.usage?.[key] || 0)
                        }</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min="1"
                          value={value}
                          placeholder="Enter limit"
                          onChange={(e) =>
                            setEnterpriseDialog((prev) => ({
                              ...prev,
                              overrides: { ...prev.overrides, [key]: e.target.value },
                            }))
                          }
                          className="w-28 rounded-xl text-right"
                          style={{ 
                            border: `2px solid ${!value || Number(value) < 1 ? "#FECACA" : T.border}`,
                            background: !value || Number(value) < 1 ? "#FFF5F5" : "#fff"
                          }}
                        />
                        <button
                          onClick={() =>
                            setEnterpriseDialog((prev) => {
                              const updated = { ...prev.overrides };
                              delete updated[key];
                              return { ...prev, overrides: updated };
                            })
                          }
                          style={{ color: T.red, background: T.redSoft, border: "none", borderRadius: 8, padding: "6px 8px", cursor: "pointer", flexShrink: 0 }}
                          title="Remove feature"
                        >
                          <X style={{ width: 14, height: 14 }} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Custom Validity */}
              <div>
                <Label style={{ color: T.textDark }}>Custom Validity (days)</Label>
                <Input
                  type="number"
                  min="1"
                  value={enterpriseDialog.customValidityDays}
                  onChange={(e) => setEnterpriseDialog((prev) => ({ ...prev, customValidityDays: e.target.value }))}
                  placeholder={`Current: ${enterpriseDialog.license?.validityDays} days`}
                  className="mt-2 rounded-xl"
                  style={{ border: `2px solid ${T.border}` }}
                />
                <p className="text-xs mt-1" style={{ color: T.textLight }}>Leave unchanged to keep current validity</p>
              </div>

              {/* Notes */}
              <div>
                <Label style={{ color: T.textDark }}>Internal Notes</Label>
                <Input
                  value={enterpriseDialog.notes}
                  onChange={(e) => setEnterpriseDialog((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g., Custom deal for ACME Corp — sales approved"
                  className="mt-2 rounded-xl"
                  style={{ border: `2px solid ${T.border}` }}
                />
              </div>

              {/* Audit trail */}
              {enterpriseDialog.license?.enterpriseCustomization?.history?.length > 0 && (
                <div>
                  <p className="text-sm font-bold mb-2" style={{ color: T.textDark }}>Change History</p>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {[...enterpriseDialog.license.enterpriseCustomization.history].reverse().map((h, i) => (
                      <div key={i} className="p-2 rounded-lg text-xs" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                        <span style={{ color: T.textMid }}>{new Date(h.changedAt).toLocaleDateString()}</span>
                        {h.notes && <span style={{ color: T.textDark }}> — {h.notes}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-4" style={{ borderTop: `1px solid ${T.border}` }}>
              <button
                onClick={() => setEnterpriseDialog({ open: false, license: null, overrides: {}, customValidityDays: "", notes: "", saving: false })}
                className="px-5 py-2 rounded-xl text-sm font-medium"
                style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}
              >
                Cancel
              </button>
              <button
                onClick={handleEnterpriseSubmit}
                disabled={enterpriseDialog.saving}
                className="px-5 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105 disabled:opacity-50"
                style={{ background: "#7C3AED", color: T.white, boxShadow: "0 4px 14px -4px color-mix(in srgb, var(--brand) 50%, transparent)" }}
              >
                {enterpriseDialog.saving ? "Saving..." : "Save Customization"}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}