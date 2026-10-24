import { useEffect, useRef } from "react";
import {
  Bell,
  BellRing,
  CheckCheck,
  X,
  Truck,
  Store,
  Users,
  Clock,
  ChevronRight,
  Loader2,
  Zap,
  TrendingUp,
  AlertTriangle,
} from "lucide-react";
import { useAlerts } from "@/lib/useAlerts";

// ============================================================
// THEME
// ============================================================
const T = {
  navy:       "#1B3A5C",
  navyLight:  "#234B73",
  blue:       "#0EA5E9",
  skyBg:      "#E8F4FA",
  white:      "#FFFFFF",
  offWhite:   "#F0F7FB",
  textDark:   "#0F2A44",
  textMid:    "#4B6A8A",
  textLight:  "#8BAAC4",
  border:     "#D0E3F0",
  green:      "#10b981",
  greenSoft:  "#D1FAE5",
  red:        "#EF4444",
  redSoft:    "#FEE2E2",
  amber:      "#F59E0B",
  amberSoft:  "#FEF3C7",
  purple:     "#8B5CF6",
  purpleSoft: "#EDE9FE",
  orange:     "#F97316",
  orangeSoft: "#FFEDD5",
};

// ── helpers ──────────────────────────────────────────────────
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hrs  = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1)  return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hrs  < 24) return `${hrs}h ago`;
  if (days <  7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}
function cap(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}

// ── Role colours ─────────────────────────────────────────────
const roleColors = {
  distributor:    { bg: T.purpleSoft, color: T.purple, border: "#C4B5FD" },
  channel_partner:{ bg: T.greenSoft,  color: T.green,  border: "#A7F3D0" },
  customer:       { bg: T.amberSoft,  color: T.amber,  border: "#FDE68A" },
};
const getRoleColor = (role) =>
  roleColors[role] || { bg: T.offWhite, color: T.textMid, border: T.border };

const RoleIcon = ({ role, size = 14 }) => {
  const s = { width: size, height: size };
  if (role === "distributor")     return <Truck style={s} />;
  if (role === "channel_partner") return <Store style={s} />;
  return <Users style={s} />;
};

// ── Alert type config ─────────────────────────────────────────
const ALERT_TYPE_CONFIG = {
  allocated: {
    label:      "New Allocation",
    accent:     T.blue,
    getMessage: (alert) => (
      <>
        <span style={{ fontWeight: 600, color: T.textDark }}>{cap(alert.allocator?.name)}</span>
        {" ("}
        <span style={{ fontWeight: 500, color: T.textMid }}>{alert.allocator?.role === "channel_partner" ? "CP" : cap(alert.allocator?.role)}</span>
        {") allocated "}
        <span style={{ fontWeight: 600, color: T.purple }}>{cap(alert.licenseType)}</span>
        {" "}
        <span style={{ fontWeight: 600, color: T.blue }}>{cap(alert.product)}</span>
        {" license to "}
        <span style={{ fontWeight: 600, color: T.textDark }}>{cap(alert.customer?.name)}</span>
        {"."}
      </>
    ),
  },
  activated: {
    label:      "Plan Activated",
    accent:     T.green,
    getMessage: (alert) => (
      <>
        {"Customer "}
        <span style={{ fontWeight: 600, color: T.textDark }}>{cap(alert.customer?.name)}</span>
        {"'s "}
        <span style={{ fontWeight: 600, color: T.purple }}>{cap(alert.licenseType)}</span>
        {" "}
        <span style={{ fontWeight: 600, color: T.blue }}>{cap(alert.product)}</span>
        {" plan is now "}
        <span style={{ fontWeight: 600, color: T.green }}>active</span>
        {"."}
      </>
    ),
  },
  upgraded: {
    label:      "Plan Upgraded",
    accent:     T.purple,
    getMessage: (alert) => (
      <>
        {"Customer "}
        <span style={{ fontWeight: 600, color: T.textDark }}>{cap(alert.customer?.name)}</span>
        {" upgraded to "}
        <span style={{ fontWeight: 600, color: T.purple }}>{cap(alert.licenseType)}</span>
        {" "}
        <span style={{ fontWeight: 600, color: T.blue }}>{cap(alert.product)}</span>
        {" plan."}
      </>
    ),
  },
  expired: {
    label:      "Plan Expired",
    accent:     T.orange,
    getMessage: (alert) => (
      <>
        {"Customer "}
        <span style={{ fontWeight: 600, color: T.textDark }}>{cap(alert.customer?.name)}</span>
        {"'s "}
        <span style={{ fontWeight: 600, color: T.purple }}>{cap(alert.licenseType)}</span>
        {" "}
        <span style={{ fontWeight: 600, color: T.blue }}>{cap(alert.product)}</span>
        {" plan has "}
        <span style={{ fontWeight: 600, color: T.orange }}>expired</span>
        {"."}
      </>
    ),
  },
};

// ── Single alert row ──────────────────────────────────────────
const AlertItem = ({ alert, onMarkRead, onNavigate }) => {
  // Normalize: support both company shape (allocator/customer)
  // and legacy distributor shape (actor/target) just in case
  const allocator = alert.allocator || alert.actor;
  const customer  = alert.customer  || alert.target;

  const normalizedAlert = { ...alert, allocator, customer };

  const alertType = alert.alertType || "allocated";
  const config    = ALERT_TYPE_CONFIG[alertType] || ALERT_TYPE_CONFIG.allocated;
  const roleColor = getRoleColor(allocator?.role);
  const initials  = cap(allocator?.name || "?").slice(0, 2).toUpperCase();
  const allocatorRoleLabel =
    allocator?.role === "channel_partner" ? "Channel Partner" : cap(allocator?.role || "Partner");

  return (
    <div
      onClick={() => onNavigate(alert)}
      style={{
        padding: "14px 16px",
        borderBottom: `1px solid ${T.border}`,
        background: "#F0F7FF",
        cursor: "pointer",
        transition: "all 0.15s",
        borderLeft: `3px solid ${config.accent}`,
      }}
      onMouseEnter={e => { e.currentTarget.style.background = T.skyBg; }}
      onMouseLeave={e => { e.currentTarget.style.background = "#F0F7FF"; }}
    >
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        {/* Avatar */}
        <div style={{
          width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
          background: roleColor.bg, border: `1.5px solid ${roleColor.border}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 12, fontWeight: 700, color: roleColor.color,
        }}>
          {initials}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Top row */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: config.accent }}>
              {config.label}
            </span>
            <span style={{ fontSize: 10, color: T.textLight, whiteSpace: "nowrap", marginLeft: 8, display: "flex", alignItems: "center", gap: 3 }}>
              <Clock style={{ width: 9, height: 9 }} />
              {timeAgo(alert.allocatedAt)}
            </span>
          </div>

          {/* Message */}
          <p style={{ fontSize: 12, color: T.textMid, lineHeight: 1.55, margin: "0 0 8px 0" }}>
            {config.getMessage(normalizedAlert)}
          </p>

          {/* Footer */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 5 }}>
              <span style={{
                fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 20,
                background: roleColor.bg, color: roleColor.color, border: `1px solid ${roleColor.border}`,
                display: "inline-flex", alignItems: "center", gap: 3,
              }}>
                <RoleIcon role={allocator?.role} size={9} />
                {allocatorRoleLabel}
              </span>
              <span style={{
                fontSize: 10, fontWeight: 500, padding: "2px 8px", borderRadius: 20,
                background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}`,
              }}>
                {alert.units} unit{alert.units !== 1 ? "s" : ""}
              </span>
            </div>
            <button
              onClick={e => { e.stopPropagation(); onMarkRead(alert.licenseId); }}
              style={{
                fontSize: 10, color: T.blue, background: T.skyBg,
                border: `1px solid ${T.border}`, borderRadius: 6,
                padding: "3px 10px", cursor: "pointer", fontWeight: 600,
              }}
            >
              Mark as read
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// MAIN: AlertBell
// ============================================================
const AlertBell = ({ onNavigateToHierarchy, userRole = "company" }) => {
  const {
    alerts, unreadCount, loading,
    open, toggleOpen, closeDropdown,
    markRead, markAllRead,
  } = useAlerts(userRole);

  const wrapRef = useRef(null);
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) closeDropdown();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [closeDropdown]);

  const handleAlertClick = (alert) => {
    markRead(alert.licenseId);
    closeDropdown();
    if (onNavigateToHierarchy) onNavigateToHierarchy(alert);
  };

  const unreadAlerts = alerts.filter(a => !a.isRead);

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      {/* Bell Button */}
      <button
        onClick={toggleOpen}
        style={{
          position: "relative",
          width: 40, height: 40,
          borderRadius: 10,
          background: open ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)",
          border: `1px solid ${open ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.18)"}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", transition: "all 0.2s", color: "#fff",
        }}
        onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.22)"}
        onMouseLeave={e => e.currentTarget.style.background = open ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)"}
      >
        {unreadCount > 0
          ? <BellRing style={{ width: 18, height: 18, animation: "bellRing 2s ease-in-out infinite" }} />
          : <Bell style={{ width: 18, height: 18 }} />
        }
        {unreadCount > 0 && (
          <span style={{
            position: "absolute", top: -6, right: -6,
            background: T.red, color: "#fff",
            fontSize: 9, fontWeight: 800,
            minWidth: 18, height: 18, borderRadius: 9,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: `2px solid ${T.navy}`, padding: "0 3px",
            animation: "badgePulse 2s infinite",
          }}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 10px)", right: 0,
          width: 380, background: T.white, borderRadius: 16,
          boxShadow: "0 20px 60px rgba(27,58,92,0.22), 0 0 0 1px #D0E3F0",
          zIndex: 9999, overflow: "hidden",
          animation: "dropIn 0.18s ease-out",
        }}>

          {/* Header */}
          <div style={{
            padding: "14px 16px 12px",
            background: `linear-gradient(135deg, ${T.navy}, ${T.navyLight})`,
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BellRing style={{ width: 16, height: 16, color: "#fff" }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>
                {userRole === "distributor" ? "Downstream Activity" : "Partner Allocations"}
              </span>
              {unreadCount > 0 && (
                <span style={{
                  background: T.red, color: "#fff",
                  fontSize: 10, fontWeight: 800,
                  padding: "1px 7px", borderRadius: 20,
                }}>
                  {unreadCount} new
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  style={{
                    fontSize: 11, color: "rgba(255,255,255,0.8)",
                    background: "rgba(255,255,255,0.12)",
                    border: "1px solid rgba(255,255,255,0.2)",
                    borderRadius: 6, padding: "4px 10px", cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 4, fontWeight: 600,
                  }}
                >
                  <CheckCheck style={{ width: 12, height: 12 }} />
                  Mark all read
                </button>
              )}
              <button
                onClick={closeDropdown}
                style={{
                  background: "rgba(255,255,255,0.12)", border: "none",
                  borderRadius: 6, padding: 4, cursor: "pointer", color: "#fff",
                  display: "flex", alignItems: "center",
                }}
              >
                <X style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {loading ? (
              <div style={{ padding: 40, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: T.textMid }}>
                <Loader2 style={{ width: 18, height: 18, animation: "spin 1s linear infinite" }} />
                <span style={{ fontSize: 13 }}>Loading alerts...</span>
              </div>
            ) : alerts.length === 0 || unreadAlerts.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center" }}>
                <div style={{
                  width: 48, height: 48, borderRadius: "50%",
                  background: T.skyBg, display: "flex", alignItems: "center",
                  justifyContent: "center", margin: "0 auto 12px",
                }}>
                  <Bell style={{ width: 22, height: 22, color: T.textLight }} />
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.textDark, marginBottom: 4 }}>
                  All caught up!
                </div>
                <div style={{ fontSize: 11, color: T.textMid }}>
                  {alerts.length === 0 ? "No activity yet" : "No unread notifications"}
                </div>
              </div>
            ) : (
              unreadAlerts.slice(0, 3).map((alert) => (
                <AlertItem
                  key={`${String(alert.licenseId)}-${alert.alertType || "allocated"}`}
                  alert={alert}
                  onMarkRead={markRead}
                  onNavigate={handleAlertClick}
                />
              ))
            )}
          </div>

          {/* Footer */}
          {alerts.length > 0 && (
            <div style={{
              padding: "10px 16px",
              background: T.offWhite,
              borderTop: `1px solid ${T.border}`,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <button
                onClick={() => { closeDropdown(); onNavigateToHierarchy && onNavigateToHierarchy(null); }}
                style={{
                  fontSize: 12, color: T.blue, background: "none",
                  border: "none", cursor: "pointer", fontWeight: 700,
                  display: "flex", alignItems: "center", gap: 4,
                }}
              >
                View all in Hierarchy
                <ChevronRight style={{ width: 13, height: 13 }} />
              </button>
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes badgePulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,0.5); }
          50%      { box-shadow: 0 0 0 5px rgba(239,68,68,0); }
        }
        @keyframes bellRing {
          0%,100% { transform: rotate(0deg); }
          10%      { transform: rotate(12deg); }
          20%      { transform: rotate(-10deg); }
          30%      { transform: rotate(8deg); }
          40%      { transform: rotate(-6deg); }
          50%      { transform: rotate(0deg); }
        }
        @keyframes dropIn {
          from { opacity: 0; transform: translateY(-8px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default AlertBell;