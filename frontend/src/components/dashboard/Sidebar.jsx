import { NavLink, useNavigate } from "react-router-dom";
import { Share, FileSpreadsheet, Palette, MessageSquareText,
  Home, Key, Plus, Users, Settings, Menu, X, Building2,
  UserCog, User as UserIcon, LogOut, Network, Share2,
  History, Package, FileType, Clock, Headphones,
  KeyRound, ScrollText, ShieldCheck, UsersRound, Search, BarChart3, Handshake, Code2, LineChart, Globe2, IndianRupee, PackagePlus, Wallet,
} from "lucide-react";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "react-toastify";
import API from "@/api/axiosInstance";
import ProductSelector from "./ProductSelector";
import { canSee, actsAsCompany, isStaff, staffCan, effectiveRole } from "@/lib/access";
import { usePreferences } from "@/context/PreferencesContext";
import { SIDEBAR_THEMES } from "@/lib/theme";
import CustomizePanel from "./home/CustomizePanel";

// ── Role config ──────────────────────────────────────────────
const roleGradients = {
  admin:           "from-slate-500 to-slate-700",
  company:         "from-sky-400 to-blue-600",
  distributor:     "from-cyan-400 to-cyan-600",
  channel_partner: "from-emerald-400 to-green-600",
  customer:        "from-violet-400 to-purple-600",
  staff:           "from-indigo-400 to-blue-600",
};

const roleIcons = {
  admin:           ShieldCheck,
  company:         Building2,
  distributor:     Users,
  channel_partner: UserCog,
  customer:        UserIcon,
  staff:           UsersRound,
};

const navLinks = [
  { to: "/",                    label: "My Dashboard",        icon: Home,       roles: ["admin","company","customer","staff","distributor","channel_partner"] },
  { to: "/organizations",       label: "Organizations",       icon: Globe2,     roles: ["admin"] },
  { to: "/analytics",           label: "Analytics",           icon: LineChart,  roles: ["company"] },
  { to: "/distributor-dashboard",label:"Analytics",           icon: LineChart,  roles: ["distributor"] },
  { to: "/cp-dashboard",        label: "Analytics",           icon: LineChart,  roles: ["channel_partner"] },
  { to: "/license-explorer",    label: "License Explorer",    icon: Search,     roles: ["admin","company","distributor","channel_partner"] },
  { to: "/reports",             label: "Reports",             icon: BarChart3,  roles: ["admin","company"] },
  { to: "/partners-overview",   label: "Partners Overview",   icon: Handshake,  roles: ["admin","company"] },
  { to: "/commissions",         label: "Commissions",         icon: IndianRupee,roles: ["admin","company"] },
  { to: "/my-earnings",         label: "My Earnings",         icon: IndianRupee,roles: ["distributor","channel_partner"] },
  { to: "/wallet",              label: "Wallet",              icon: Wallet,     roles: ["distributor","channel_partner"] },
  { to: "/wallets",             label: "Partner Wallets",     icon: Wallet,     roles: ["admin","company"] },
  { to: "/licenses",            label: "Licenses",            icon: Key,        roles: ["company","distributor","channel_partner"] },
  { to: "/products",            label: "Products",            icon: Package,    roles: ["company"] },
  { to: "/licenseType",         label: "License Types",       icon: FileType,   roles: ["company"] },
  { to: "/create-license",      label: "Create License",      icon: Plus,       roles: ["company"] },
  { to: "/license-allocation",  label: "Allocate License",    icon: Share2,     roles: ["company","distributor","channel_partner"] },
  { to: "/bulk-import",         label: "Bulk Import",         icon: FileSpreadsheet, roles: ["company","distributor","channel_partner"] },
  { to: "/pending-requests",    label: "Pending Requests",    icon: Clock,      roles: ["company"],                                badge: "pending" },
  { to: "/stock-requests",      label: "Stock Requests",      icon: PackagePlus,roles: ["company","distributor","channel_partner"], badge: "stock" },
  { to: "/user-management",     label: "User Management",     icon: UserCog,    roles: ["company"] },
  { to: "/transactions",        label: "Transaction History", icon: History,    roles: ["company","distributor","channel_partner"] },
  { to: "/hierarchy-view",      label: "Hierarchy View",      icon: Network,    roles: ["company","distributor","channel_partner"] },
  { to: "/referrals",           label: "Referrals",           icon: Share,      roles: ["company","distributor","channel_partner"] },
  { to: "/partner-program",     label: "Partner Program",     icon: Network,    roles: ["company","distributor"],                  badge: "partner" },
  { to: "/customer-support",    label: "Support",             icon: Headphones, roles: ["company"],                                badge: "support" },
  { to: "/support",             label: "Support",             icon: Headphones, roles: ["customer"] },
  { to: "/feedback",            label: "Feedback",            icon: MessageSquareText, roles: ["company"],                         badge: "feedback" },
  { to: "/developers",          label: "Developers",          icon: Code2,      roles: ["company"] },
  { to: "/api-keys",            label: "API Keys",            icon: KeyRound,   roles: ["company"] },
  { to: "/organization",        label: "Organization",        icon: Building2,  roles: ["company"] },
  { to: "/staff",               label: "Staff",               icon: UsersRound, roles: ["company"] },
  { to: "/activity",            label: "Activity Log",        icon: ScrollText, roles: ["admin","company","distributor","channel_partner","customer"] },
  { to: "/users",               label: "Account Settings",    icon: Settings,   roles: ["company","distributor","channel_partner","staff"] },
  { to: "/security",            label: "Security",            icon: ShieldCheck,roles: ["admin","company","distributor","channel_partner","customer","staff"] },
  { to: "/settings",            label: "System Settings",     icon: Settings,   roles: ["company","admin"] },
];

// ─────────────────────────────────────────────────────────────
const DashboardSidebar = ({ isMobileOpen, onClose }) => {
  const { user, logout, updateUser } = useAuth();
  const { prefs } = usePreferences();
  const sidebarTheme = SIDEBAR_THEMES[prefs.sidebarTheme] || SIDEBAR_THEMES.ocean;
  const navigate = useNavigate();
  const [pendingCount,        setPendingCount]        = useState(0);
  const [supportCount,        setSupportCount]        = useState(0);
  const [partnerProgramCount, setPartnerProgramCount] = useState(0);
  const [stockCount,          setStockCount]          = useState(0);
  const [feedbackCount,       setFeedbackCount]       = useState(0);
  const [customizing,         setCustomizing]         = useState(false);
  const [hoveredIndex,        setHoveredIndex]        = useState(null);

  const RoleIcon         = roleIcons[user.role]     || UserIcon;
  const roleGrad         = roleGradients[user.role] || roleGradients.customer;
  const filteredNavLinks = navLinks.filter(l => canSee(user, l.roles, l.to));

  // Staff permissions can change while signed in: refresh them on load
  useEffect(() => {
    if (!isStaff(user)) return;
    API.get("/api/user/me")
      .then(({ data }) => updateUser({ permissions: data.user?.permissions || [] }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user._id]);

  // ── All original fetch logic untouched ───────────────────
  useEffect(() => {
    const fn = async () => {
      if (user.role !== "company" && !staffCan(user, "licenses")) return;
      try { const r = await API.get("/api/license/requests/pending"); setPendingCount(r.data.total || 0); }
      catch (e) { console.error("Error fetching pending requests count:", e); }
    };
    fn(); const id = setInterval(fn, 60000); return () => clearInterval(id);
  }, [user]);

  useEffect(() => {
    const fn = async () => {
      if (user.role !== "company" && !staffCan(user, "support")) return;
      try {
        // Tickets waiting on the organization (new, reopened, in progress)
        const r = await API.get("/api/support/count");
        setSupportCount(r.data.count || 0);
      } catch (e) { console.error("Error fetching support tickets count:", e); }
    };
    // The Support page announces replies and stage changes, so the badge follows at once
    fn(); const id = setInterval(fn, 60000);
    window.addEventListener("licentic:support-changed", fn);
    return () => { clearInterval(id); window.removeEventListener("licentic:support-changed", fn); };
  }, [user]);

  useEffect(() => {
    const fn = async () => {
      if (user.role !== "company" && user.role !== "distributor" && !staffCan(user, "partners")) return;
      try {
        const r = await API.get("/api/partner-program");
        let count = 0;
        (r.data.partnerPrograms || []).forEach(app => {
          const pt = app.partnershipDetails?.joinAs;
          const ds = app.approval?.distributor?.status || "pending";
          const cs = app.approval?.company?.status    || "pending";
          const ad = app.approval?.distributor?.distributorId;
          if (actsAsCompany(user)) {
            if (cs === "pending") count++;
            else if (pt === "channel_partner" && cs === "accepted" && !ad) count++;
          }
          if (user.role === "distributor") {
            if (pt === "channel_partner" && ad?._id === user._id && cs === "accepted" && ds === "pending") count++;
          }
        });
        setPartnerProgramCount(count);
      } catch (e) { console.error("Error fetching partner program count:", e); }
    };
    fn(); const id = setInterval(fn, 60000); return () => clearInterval(id);
  }, [user]);

  // Stock requests waiting for this person (the organization, or a distributor)
  useEffect(() => {
    const fn = async () => {
      if (user.role !== "company" && user.role !== "distributor" && !staffCan(user, "licenses")) return;
      try { const r = await API.get("/api/stock-requests/count"); setStockCount(r.data.count || 0); }
      catch (e) { console.error("Error fetching stock requests count:", e); }
    };
    fn(); const id = setInterval(fn, 60000); return () => clearInterval(id);
  }, [user]);

  // New product feedback (the organization, staff with Support)
  useEffect(() => {
    const fn = async () => {
      if (user.role !== "company" && !staffCan(user, "support")) return;
      try { const r = await API.get("/api/feedback/count"); setFeedbackCount(r.data.count || 0); }
      catch (e) { console.error("Error fetching feedback count:", e); }
    };
    // The Feedback page announces reads and status changes, so the badge follows at once
    fn(); const id = setInterval(fn, 60000);
    window.addEventListener("licentic:feedback-changed", fn);
    return () => { clearInterval(id); window.removeEventListener("licentic:feedback-changed", fn); };
  }, [user]);

  const handleLogout = () => {
    logout(); navigate("/login"); toast.success("Logged out successfully.");
  };

  // ── BUG FIX: user.organization was undefined → use user.orgName ──
  const orgDisplay = user.orgName || user.organization || null;

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-[#0F2A44]/70 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300"
          onClick={onClose}
        />
      )}

      {/* ── Sidebar shell ── */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-64 flex flex-col
        border-r border-white/[0.07] shadow-2xl
        transform transition-all duration-300 ease-in-out
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `} style={{ background: sidebarTheme.gradient }}>
        {/* Inner glow overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-sky-400/[0.04] via-transparent to-blue-900/[0.08] pointer-events-none" />

        {/* ── Header ── */}
        <div className="relative p-5 border-b border-white/[0.07]">

          {/* Title row */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-blue-500/30 flex-shrink-0">
                <Key className="w-4 h-4 text-white" />
              </div>
              <h2 className="text-lg font-bold text-white tracking-wide">Dashboard</h2>
            </div>
            <button
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.10] transition-all duration-200"
            >
              <X className="w-[18px] h-[18px] text-white" />
            </button>
          </div>

          {/* Product selector */}
          {actsAsCompany(user) && (
            <div className="mb-4">
              <ProductSelector />
            </div>
          )}

          {/* User info card */}
          <div className="group relative">
            <div className="absolute inset-0 bg-gradient-to-br from-sky-400/20 to-blue-600/20 rounded-xl blur-md translate-y-1 group-hover:translate-y-2 transition-transform duration-300 opacity-0 group-hover:opacity-100" />
            <div className="relative flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.09] backdrop-blur-md border border-white/[0.14] shadow-xl hover:shadow-2xl hover:bg-white/[0.13] hover:-translate-y-0.5 transition-all duration-300">
              {/* Avatar */}
              <div className={`relative w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-gradient-to-br ${roleGrad} shadow-lg ring-2 ring-white/25 transition-transform duration-300 group-hover:rotate-6`}>
                <RoleIcon className="w-5 h-5 text-white drop-shadow" />
                <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-white/0 via-white/25 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{user.name}</p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold capitalize bg-white/[0.12] text-sky-200 border border-white/[0.12]">
                  {user.role?.replace("_", " ")}
                </span>
              </div>
            </div>
          </div>

          {/* Org name — FIXED: was user.organization (undefined), now user.orgName */}
          {orgDisplay && (
            <div className="flex items-center gap-1.5 mt-3 ml-1">
              <Building2 className="w-3 h-3 text-sky-300/80 flex-shrink-0" />
              <span className="text-[0.6875rem] font-medium text-sky-200/80 truncate">{orgDisplay}</span>
            </div>
          )}
        </div>

        {/* ── Navigation ── */}
        <nav className="flex-1 p-3 overflow-y-auto scrollbar-thin scrollbar-thumb-blue-600/40 scrollbar-track-transparent">
          <div className="space-y-0.5">
            {filteredNavLinks.map((link, index) => {
              const Icon = link.icon;
              let badgeCount = 0;
              if (link.badge === "pending") badgeCount = pendingCount;
              else if (link.badge === "support") badgeCount = supportCount;
              else if (link.badge === "partner") badgeCount = partnerProgramCount;
              else if (link.badge === "stock") badgeCount = stockCount;
              else if (link.badge === "feedback") badgeCount = feedbackCount;
              const showBadge = link.badge && badgeCount > 0;
              const isHovered = hoveredIndex === index;

              return (
                <div
                  key={link.to}
                  className="relative"
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  <NavLink
                    to={link.to}
                    onClick={() => { if (window.innerWidth < 1024) onClose(); }}
                    className={({ isActive }) => `
                      relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl
                      text-sm font-medium transition-all duration-200
                      ${isActive
                        ? "bg-gradient-to-r from-sky-500/25 to-blue-600/15 text-white border border-sky-400/30 shadow-md shadow-sky-500/10"
                        : `text-sky-100/80 hover:bg-white/[0.08] hover:text-white border border-transparent hover:border-white/[0.10] ${isHovered ? "translate-x-0.5" : ""}`
                      }
                    `}
                  >
                    {({ isActive }) => (
                      <>
                        {/* Active left accent */}
                        {isActive && (
                          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-sky-400 to-cyan-400 shadow-[0_0_8px_color-mix(in srgb, var(--brand) 80%, transparent)]" />
                        )}
                        <Icon className={`
                          w-[17px] h-[17px] flex-shrink-0 transition-all duration-200
                          ${isActive
                            ? "text-sky-300 drop-shadow-[0_0_5px_rgba(125,211,252,0.7)]"
                            : "text-sky-300/70"
                          }
                          ${isHovered ? "scale-110" : ""}
                        `} />
                        <span className="flex-1 truncate">{link.label}</span>
                        {/* Badge */}
                        {showBadge && (
                          <span className="relative flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[0.625rem] font-bold bg-gradient-to-r from-red-500 to-red-600 text-white shadow-md shadow-red-500/40">
                            {badgeCount > 99 ? "99+" : badgeCount}
                            <span className="absolute inset-0 rounded-full bg-red-400 animate-ping opacity-25" />
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </div>
              );
            })}
          </div>
        </nav>

        {/* ── Customize look (any page) + Sign Out ── */}
        <div className="relative p-3 border-t border-white/[0.07] space-y-2">
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />
          <button
            type="button"
            onClick={() => setCustomizing(true)}
            className="relative w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-[0.8125rem] font-semibold text-white/80 bg-white/[0.06] border border-white/[0.10] hover:bg-white/[0.12] hover:text-white transition-all duration-200"
          >
            <Palette className="w-[17px] h-[17px] flex-shrink-0" />
            Customize look
          </button>
          <button
            onClick={handleLogout}
            className="
              relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl
              text-sm font-semibold text-sky-100/80
              bg-white/[0.05] border border-white/[0.07]
              hover:bg-red-500/[0.18] hover:text-red-300 hover:border-red-400/30
              hover:-translate-y-0.5 hover:shadow-lg hover:shadow-red-500/10
              transition-all duration-200 group
            "
          >
            <LogOut className="w-[17px] h-[17px] flex-shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
            Sign Out
          </button>
        </div>

        {/* On <body>: the sidebar's slide transform would otherwise trap the fixed panel inside it */}
        {createPortal(<CustomizePanel open={customizing} onClose={() => setCustomizing(false)} role={effectiveRole(user)} />, document.body)}

        {/* Bottom accent line */}
        <div className="h-[3px] bg-gradient-to-r from-sky-800 via-sky-400 to-sky-200 opacity-70" />
      </div>
    </>
  );
};

// ── Mobile Header ─────────────────────────────────────────────
export function MobileHeader({ onMenuClick }) {
  const { prefs } = usePreferences();
  const theme = SIDEBAR_THEMES[prefs.sidebarTheme] || SIDEBAR_THEMES.ocean;
  return (
    <header className="lg:hidden border-b border-white/[0.07] shadow-xl p-4" style={{ background: theme.gradient.replace("180deg", "90deg") }}>
      <div className="flex items-center justify-between">
        <button
          onClick={onMenuClick}
          className="p-2.5 rounded-xl bg-white/[0.10] border border-white/[0.14] hover:bg-white/[0.18] transition-all duration-200 active:scale-95"
        >
          <Menu className="w-[22px] h-[22px] text-white" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-gradient-to-br from-sky-400 to-blue-600 shadow-md shadow-blue-500/30">
            <Key className="w-3.5 h-3.5 text-white" />
          </div>
          <h1 className="text-lg font-bold text-white tracking-wide">Dashboard</h1>
        </div>
        <div className="w-10" />
      </div>
    </header>
  );
}

export default DashboardSidebar;