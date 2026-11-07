import React, { useState, useEffect } from "react";
import { Users, UserX, UserCheck, AlertCircle, Trash2, RotateCcw, Search, ChevronDown, ChevronUp, UserPlus, X, KeyRound, Share2, MapPin, Building2, Mail, CalendarDays } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AddUserDialog from "./AddUserDialog";
import { stateName, zoneOf } from "@/lib/zones";
import { describeAction, actorName, timeAgo } from "@/lib/activity";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import { useLicenseRefresh } from "@/context/LicenseContext";
import { usePagination } from "@/lib/usePagination";
import Pagination from "../other/Pagination";
import { useProductFilter } from "@/context/ProductFilterContext"; 
import ActiveProductFilter from "../dashboard/ActiveProductFilter"; 

// ============================================================
// THEME PALETTE (matching PendingRequests)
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
      background: T.white,
      border: `1px solid ${T.border}`,
      boxShadow: T.shadow,
      transform: "perspective(800px) rotateX(0deg)",
      animationDelay: `${delay}ms`,
      ...style,
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.boxShadow = T.shadowHover;
      e.currentTarget.style.transform = "perspective(800px) rotateX(1.5deg) translateY(-6px)";
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.boxShadow = T.shadow;
      e.currentTarget.style.transform = "perspective(800px) rotateX(0deg) translateY(0)";
    }}
  >
    {children}
  </div>
);

// Themed pill badge
const Pill = ({ children, bg, color, borderColor, icon: Icon }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor}` }}
  >
    {Icon && <Icon className="w-3 h-3" />}
    {children}
  </span>
);

// Stat card themes
// Each stat card filters the list by its role
const STAT_THEMES = [
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Users,      label: "Total Users",      role: "all" },
  { bg: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)", icon: Users,      label: "Distributors",     role: "distributor" },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: UserCheck,  label: "Channel Partners", role: "channel_partner" },
  { bg: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)", icon: Users,      label: "Customers",        role: "customer" },
];

const ROLE_STYLE = {
  distributor:     { bg: "#DBEAFE", color: "#1E40AF", border: "#93C5FD", label: "DISTRIBUTOR" },
  channel_partner: { bg: "#E9D5FF", color: "#7C3AED", border: "#C4B5FD", label: "CHANNEL PARTNER" },
  customer:        { bg: "#FEF3C7", color: "#92400E", border: "#FDE68A", label: "CUSTOMER" },
};
const roleNoun = (role, plural = false) =>
  ({ distributor: "distributor", channel_partner: "channel partner", customer: "customer" }[role] || "user") + (plural ? "s" : "");

const UserManagement = () => {
  const [activeUsers, setActiveUsers] = useState([]);
  const [deactivatedUsers, setDeactivatedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("active");
  const [error, setError] = useState(null);
  // ?role=customer (e.g. from the Licenses page) opens the list already filtered
  const [searchParams] = useSearchParams();
  const [roleFilter, setRoleFilter] = useState(() =>
    ["distributor", "channel_partner", "customer"].includes(searchParams.get("role")) ? searchParams.get("role") : "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState("name");
  const [sortDirection, setSortDirection] = useState("asc");
  const { triggerLicenseRefresh } = useLicenseRefresh();
  const { selectedProduct } = useProductFilter();

  const [deactivateDialog, setDeactivateDialog] = useState({
    open: false,
    user: null,
    impact: null,
    loading: false,
  });

  const [reactivateDialog, setReactivateDialog] = useState({
    open: false,
    user: null,
    loading: false,
  });

  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [detailUser, setDetailUser] = useState(null);
  // Permanent delete: only allowed when the user has no licenses, payments or partners
  const [deleteDialog, setDeleteDialog] = useState({ open: false, user: null, loading: false, canDelete: false, blockers: [] });
  // The opened user's latest activity (by them or about them)
  // `forId` says whose list is loaded; another user's list counts as still loading
  const [recentData, setRecentData] = useState({ forId: null, entries: [] });
  useEffect(() => {
    if (!detailUser?._id) return;
    let cancelled = false;
    const id = detailUser._id;
    API.get(`/api/activity?userId=${id}&limit=8`)
      .then(({ data }) => !cancelled && setRecentData({ forId: id, entries: data.entries || [] }))
      .catch(() => !cancelled && setRecentData({ forId: id, entries: [] }));
    return () => {
      cancelled = true;
    };
  }, [detailUser?._id]);
  const recent = { loading: recentData.forId !== detailUser?._id, entries: recentData.forId === detailUser?._id ? recentData.entries : [] };

  // A fresh invitation link for someone who never chose a password (the old link stops working)
  const resendInvite = async (u) => {
    try {
      const { data } = await API.post(`/api/user/${u._id}/invite`);
      if (data.invite?.url && navigator.clipboard) await navigator.clipboard.writeText(data.invite.url).catch(() => {});
      toast.success(data.invite?.emailed ? `Invitation sent to ${u.email} (link also copied)` : "Invitation link copied: share it with them");
      setDetailUser((d) => (d ? { ...d, invite: { ...d.invite, expiresAt: data.invite?.expiresAt } } : d));
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send the invitation");
    }
  };


  // Fetch active users
  const fetchActiveUsers = async () => {
    try {
      console.log("🔍 Fetching active users...");
      
      const query = new URLSearchParams({
        ...(selectedProduct && { productId: selectedProduct._id }),
      }).toString();
      
      const response = await API.get(`/api/user/active${query ? `?${query}` : ''}`);
      console.log("✅ Active users response:", response.data);
      
      const users = response.data?.data?.users || response.data?.users || [];
      console.log("📊 Active users count:", users.length);
      
      setActiveUsers(users);
      setError(null);
    } catch (error) {
      console.error("❌ Error fetching active users:", error);
      setActiveUsers([]);
      toast.error(error.response?.data?.message || "Failed to load active users");
    }
  };

  // Fetch deactivated users
  const fetchDeactivatedUsers = async () => {
    try {
      console.log("🔍 Fetching deactivated users...");
      
      const query = new URLSearchParams({
        ...(selectedProduct && { productId: selectedProduct._id }),
      }).toString();
      
      const response = await API.get(`/api/user/deactivated${query ? `?${query}` : ''}`);
      console.log("✅ Deactivated users response:", response.data);
      
      const users = response.data?.data?.users || response.data?.users || [];
      console.log("📊 Deactivated users count:", users.length);
      
      setDeactivatedUsers(users);
      setError(null);
    } catch (error) {
      console.error("❌ Error fetching deactivated users:", error);
      setDeactivatedUsers([]);
      toast.error(error.response?.data?.message || "Failed to load deactivated users");
    }
  };

  // Initial load
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError(null);
      
      await Promise.all([
        fetchActiveUsers(),
        fetchDeactivatedUsers()
      ]);
      
      setLoading(false);
    };

    loadData();
  }, [selectedProduct]);

  // Get filtered users based on active tab
  const getFilteredUsers = () => {
    const users = activeTab === "active" ? activeUsers : deactivatedUsers;
    
    let filtered = roleFilter === "all" 
      ? users 
      : users.filter(u => u.role === roleFilter);
    
    // Apply search filter
    if (searchQuery.trim()) {
      filtered = filtered.filter(u => 
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    
    return filtered;
  };

  // Get filtered and sorted users
  const getFilteredAndSortedUsers = () => {
    const filtered = getFilteredUsers();
    
    return [...filtered].sort((a, b) => {
      let aV, bV;
      switch (sortField) {
        case "name":
          aV = a.name?.toLowerCase() || "";
          bV = b.name?.toLowerCase() || "";
          break;
        case "email":
          aV = a.email?.toLowerCase() || "";
          bV = b.email?.toLowerCase() || "";
          break;
        case "role":
          aV = a.role || "";
          bV = b.role || "";
          break;
        case "createdAt":
          aV = new Date(activeTab === "active" ? a.createdAt : a.deletedAt);
          bV = new Date(activeTab === "active" ? b.createdAt : b.deletedAt);
          break;
        default:
          return 0;
      }
      return sortDirection === "asc" ? (aV > bV ? 1 : -1) : (aV < bV ? 1 : -1);
    });
  };

  // Setup pagination with filtered and sorted users
  const filteredAndSortedUsers = getFilteredAndSortedUsers();
  
  const { 
    currentItems,
    currentPage,
    setCurrentPage,
    totalPages,
    indexOfFirstItem,
    indexOfLastItem,
    totalItems,
    itemsPerPage,
    setItemsPerPage,
    resetPage 
  } = usePagination(filteredAndSortedUsers, 10);

  // Reset pagination when filters change
  useEffect(() => {
    resetPage();
  }, [activeTab, roleFilter, searchQuery, resetPage]);

  // Handle deactivation click
  const handleDeactivateClick = async (user) => {
    setDeactivateDialog({ ...deactivateDialog, open: true, user, loading: true });

    try {
      const response = await API.get(`/api/user/deactivation-impact/${user._id}`);
      
      setDeactivateDialog({
        open: true,
        user,
        impact: response.data?.impact || response.data?.data?.impact,
        loading: false,
      });
    } catch (error) {
      console.error("Error fetching impact:", error);
      toast.error("Failed to calculate deactivation impact");
      setDeactivateDialog({ open: false, user: null, impact: null, loading: false });
    }
  };

  // Confirm deactivation
  const confirmDeactivate = async () => {
    if (!deactivateDialog.user) return;

    setDeactivateDialog({ ...deactivateDialog, loading: true });

    try {
      const response = await API.post(`/api/user/deactivate/${deactivateDialog.user._id}`);
      
      toast.success(
        deactivateDialog.user.role === "customer"
          ? `${deactivateDialog.user.name} deactivated. ${response.data.message || ""}`
          : `${deactivateDialog.user.name} deactivated successfully. ${response.data.customersReassigned || 0} customers reassigned.`
      );
      setDetailUser(null);

      await Promise.all([fetchActiveUsers(), fetchDeactivatedUsers()]);

      triggerLicenseRefresh();
      setDeactivateDialog({ open: false, user: null, impact: null, loading: false });
    } catch (error) {
      console.error("Error deactivating user:", error);
      toast.error(error.response?.data?.message || "Failed to deactivate user");
      setDeactivateDialog({ ...deactivateDialog, loading: false });
    }
  };

  // Handle reactivation
  const handleReactivateClick = (user) => {
    setReactivateDialog({ open: true, user, loading: false });
  };

  // Confirm reactivation
  const confirmReactivate = async () => {
    if (!reactivateDialog.user) return;

    setReactivateDialog({ ...reactivateDialog, loading: true });

    try {
      const { data } = await API.post(`/api/user/reactivate/${reactivateDialog.user._id}`);

      toast.success(`${reactivateDialog.user.name} reactivated. ${reactivateDialog.user.role === "customer" ? data.message || "" : ""}`);
      setDetailUser(null);

      await Promise.all([fetchActiveUsers(), fetchDeactivatedUsers()]);

      triggerLicenseRefresh();

      setReactivateDialog({ open: false, user: null, loading: false });
    } catch (error) {
      console.error("Error reactivating user:", error);
      toast.error(error.response?.data?.message || "Failed to reactivate user");
      setReactivateDialog({ ...reactivateDialog, loading: false });
    }
  };

  // Permanent delete: first ask the server whether anything still depends on this user
  const handleDeleteClick = async (user) => {
    setDeleteDialog({ open: true, user, loading: true, canDelete: false, blockers: [] });
    try {
      const { data } = await API.get(`/api/user/deactivation-impact/${user._id}`);
      setDeleteDialog({ open: true, user, loading: false, canDelete: !!data.canDelete, blockers: data.deleteBlockers || [] });
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not check this user");
      setDeleteDialog({ open: false, user: null, loading: false, canDelete: false, blockers: [] });
    }
  };

  const confirmDelete = async () => {
    const user = deleteDialog.user;
    if (!user) return;
    setDeleteDialog((d) => ({ ...d, loading: true }));
    try {
      const { data } = await API.delete(`/api/user/${user._id}`);
      toast.success(data.message || `${user.name} deleted`);
      setDeleteDialog({ open: false, user: null, loading: false, canDelete: false, blockers: [] });
      setDetailUser(null);
      await Promise.all([fetchActiveUsers(), fetchDeactivatedUsers()]);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not delete this user");
      setDeleteDialog((d) => ({ ...d, loading: false }));
    }
  };

  const distributorsList = activeUsers.filter((u) => u.role === "distributor");
  const nameOf = (id) => [...activeUsers, ...deactivatedUsers].find((u) => String(u._id) === String(id))?.name;

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const sortIcon = (field) => {
    if (sortField !== field) {
      return <ChevronDown className="w-3.5 h-3.5" style={{ color: T.textLight, opacity: 0.4 }} />;
    }
    return sortDirection === "asc"
      ? <ChevronUp className="w-3.5 h-3.5" style={{ color: T.blue }} />
      : <ChevronDown className="w-3.5 h-3.5" style={{ color: T.blue }} />;
  };

  const stats = {
    total: activeUsers.length + deactivatedUsers.length,
    distributors: activeUsers.filter(u => u.role === "distributor").length,
    channelPartners: activeUsers.filter(u => u.role === "channel_partner").length,
    customers: activeUsers.filter(u => u.role === "customer").length,
  };
  const statValues = [stats.total, stats.distributors, stats.channelPartners, stats.customers];

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl animate-pulse"
              style={{
                background: T.white,
                border: `1px solid ${T.border}`,
                boxShadow: T.shadow,
                padding: 24,
              }}
            >
              <div className="h-4 rounded-lg mb-3" style={{ background: T.skyBg, width: "60%" }} />
              <div className="h-8 rounded-lg" style={{ background: T.skyBg, width: "40%" }} />
            </div>
          ))}
        </div>
        <Card3D style={{ padding: 24 }}>
          <div className="space-y-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: T.skyBg }} />
            ))}
          </div>
        </Card3D>
      </div>
    );
  }

  return (
    <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
      <ActiveProductFilter />

      {/* Header banner */}
      <div
        className="rounded-2xl p-6"
        style={{
          background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`,
          boxShadow: T.shadowLg,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>
              User Management
            </h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>
              {selectedProduct
                ? `Add, find and remove ${selectedProduct.name} distributors, channel partners and customers`
                : "Add, find and remove distributors, channel partners and customers. Click a user to see details."}
            </p>
          </div>
          <button
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:scale-105"
            style={{ background: T.white, color: T.navy, boxShadow: "0 4px 14px rgba(0,0,0,0.18)" }}
          >
            <UserPlus className="w-4 h-4" /> Add user
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <Card3D>
          <div className="p-5">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: "#FEE2E2" }}
              >
                <AlertCircle className="h-5 w-5" style={{ color: "#DC2626" }} />
              </div>
              <div>
                <h3 className="font-semibold" style={{ color: "#991B1B" }}>Error</h3>
                <p className="text-sm" style={{ color: "#B91C1C" }}>{error}</p>
              </div>
            </div>
          </div>
        </Card3D>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {STAT_THEMES.map((s, i) => {
          const Icon = s.icon;
          return (
            <Card3D
              key={s.role}
              delay={i * 80}
              onClick={() => setRoleFilter(s.role)}
              className="cursor-pointer"
            >
              <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: s.bg }} />
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>
                    {selectedProduct && i === 0 ? `${selectedProduct.name} ` : ""}
                    {s.label}
                  </span>
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: s.bg, boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}
                  >
                    <Icon className="w-4.5 h-4.5" style={{ color: T.white, width: 18, height: 18 }} />
                  </div>
                </div>
                <p className="text-3xl font-bold" style={{ color: T.textDark }}>
                  {statValues[i]}
                </p>
                {roleFilter === s.role ? (
                  <div className="mt-2">
                    <Pill bg={T.blue} color={T.white} borderColor={T.blueDark}>
                      Active Filter
                    </Pill>
                  </div>
                ) : (
                  <div className="mt-2 text-xs font-medium" style={{ color: T.textLight }}>
                    Click to show {s.role === "all" ? "everyone" : `only ${s.label.toLowerCase()}`}
                  </div>
                )}
              </div>
            </Card3D>
          );
        })}
      </div>

      {/* Tabs */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="flex border-b" style={{ borderColor: T.border }}>
          <button
            onClick={() => setActiveTab("active")}
            className={`flex-1 px-6 py-4 font-semibold text-sm transition-all duration-200 ${
              activeTab === "active" ? "" : ""
            }`}
            style={{
              color: activeTab === "active" ? T.blue : T.textMid,
              borderBottom: activeTab === "active" ? `2px solid ${T.blue}` : "none",
              background: activeTab === "active" ? T.skyBg : "transparent",
            }}
          >
            <div className="flex items-center justify-center gap-2">
              <Users className="h-5 w-5" />
              Active Users
              <Pill 
                bg={activeTab === "active" ? T.blue : T.skyBg} 
                color={activeTab === "active" ? T.white : T.textDark} 
                borderColor={activeTab === "active" ? T.blueDark : T.border}
              >
                {activeUsers.length}
              </Pill>
            </div>
          </button>
          <button
            onClick={() => setActiveTab("deactivated")}
            className={`flex-1 px-6 py-4 font-semibold text-sm transition-all duration-200`}
            style={{
              color: activeTab === "deactivated" ? "#EF4444" : T.textMid,
              borderBottom: activeTab === "deactivated" ? "2px solid #EF4444" : "none",
              background: activeTab === "deactivated" ? "#FEE2E2" : "transparent",
            }}
          >
            <div className="flex items-center justify-center gap-2">
              <UserX className="h-5 w-5" />
              Deactivated Users
              <Pill 
                bg={activeTab === "deactivated" ? "#EF4444" : T.skyBg} 
                color={activeTab === "deactivated" ? T.white : T.textDark} 
                borderColor={activeTab === "deactivated" ? "#DC2626" : T.border}
              >
                {deactivatedUsers.length}
              </Pill>
            </div>
          </button>
        </div>
      </Card3D>

      {/* Filters */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1 relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                style={{ color: T.textLight }}
              />
              <input
                type="text"
                placeholder="Search users..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 py-2 w-full outline-none"
                style={{
                  background: T.skyBg,
                  border: `1px solid ${T.border}`,
                  borderRadius: 12,
                  color: T.textDark,
                  fontSize: 14,
                }}
              />
            </div>
            {roleFilter !== "all" && (
              <button
                onClick={() => setRoleFilter("all")}
                className="text-sm font-semibold transition-colors"
                style={{ color: T.blue }}
                onMouseEnter={(e) => { e.currentTarget.style.color = T.blueDark; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = T.blue; }}
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>
      </Card3D>

      {/* Table */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.navy}, ${T.blue})` }} />
        <div className="p-5" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold" style={{ color: T.textDark }}>
              {activeTab === "active" ? "Active Users" : "Deactivated Users"}
            </h2>
            <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
              {filteredAndSortedUsers.length} {filteredAndSortedUsers.length === 1 ? "User" : "Users"}
            </Pill>
          </div>
        </div>

        {currentItems.length === 0 ? (
          <div className="text-center py-16">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
            >
              {activeTab === "active" ? (
                <Users className="w-7 h-7" style={{ color: T.textLight }} />
              ) : (
                <UserX className="w-7 h-7" style={{ color: T.textLight }} />
              )}
            </div>
            <h3 className="font-semibold text-base" style={{ color: T.textDark }}>
              {`No ${activeTab} ${roleFilter === "all" ? "users" : roleNoun(roleFilter, true)} found`}
            </h3>
            <p className="text-sm mt-1" style={{ color: T.textMid }}>
              {searchQuery.trim() 
                ? "No users match your search criteria" 
                : roleFilter === "all" 
                  ? `There are no ${activeTab} users.`
                  : "Try changing the filter to see more users."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ background: T.skyBg }}>
                  <th
                    onClick={() => handleSort("name")}
                    className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.offWhite; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div className="flex items-center gap-1.5">
                      Name
                      {sortIcon("name")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("email")}
                    className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.offWhite; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div className="flex items-center gap-1.5">
                      Email
                      {sortIcon("email")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("role")}
                    className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.offWhite; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div className="flex items-center gap-1.5">
                      Role
                      {sortIcon("role")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.offWhite; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div className="flex items-center gap-1.5">
                      {activeTab === "active" ? "Joined" : "Deactivated"}
                      {sortIcon("createdAt")}
                    </div>
                  </th>
                  {activeTab === "deactivated" && (
                    <th
                      className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                    >
                      By
                    </th>
                  )}
                  <th
                    className="px-6 py-3.5 text-center text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {currentItems.map((user) => (
                  <tr
                    key={user._id}
                    className="transition-colors duration-200 cursor-pointer"
                    style={{ borderBottom: `1px solid ${T.border}` }}
                    onClick={() => setDetailUser(user)}
                    onKeyDown={(e) => { if (e.key === "Enter") setDetailUser(user); }}
                    tabIndex={0}
                    title="Open details"
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.skyBg; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center"
                          style={{
                            background: activeTab === "active" 
                              ? `linear-gradient(135deg, ${T.blue}, ${T.cyan})`
                              : T.border,
                          }}
                        >
                          <span className="text-sm font-semibold" style={{ color: T.white }}>
                            {user.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <span className="font-semibold" style={{ color: T.textDark }}>
                          {user.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm" style={{ color: T.textMid }}>
                      {user.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Pill
                        bg={activeTab === "active" ? ROLE_STYLE[user.role]?.bg || T.skyBg : T.skyBg}
                        color={activeTab === "active" ? ROLE_STYLE[user.role]?.color || T.textMid : T.textMid}
                        borderColor={activeTab === "active" ? ROLE_STYLE[user.role]?.border || T.border : T.border}
                      >
                        {ROLE_STYLE[user.role]?.label || user.role.replace("_", " ").toUpperCase()}
                      </Pill>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm" style={{ color: T.textMid }}>
                      {new Date(activeTab === "active" ? user.createdAt : user.deletedAt).toLocaleDateString('en-US', { 
                        month: 'short', 
                        day: 'numeric', 
                        year: 'numeric' 
                      })}
                    </td>
                    {activeTab === "deactivated" && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Pill bg="#FEF3C7" color="#92400E" borderColor="#FDE68A">
                          {user.deletedBy?.name || "System"}
                        </Pill>
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-2">
                        {activeTab === "active" ? (
                          <button
                            onClick={() => handleDeactivateClick(user)}
                            title="Block sign-in; can be undone"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300"
                            style={{
                              background: "#EF4444",
                              color: T.white,
                              boxShadow: "0 2px 8px rgba(239,68,68,0.35)",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "#DC2626";
                              e.currentTarget.style.transform = "translateY(-1px)";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "#EF4444";
                              e.currentTarget.style.transform = "translateY(0)";
                            }}
                          >
                            <UserX className="w-3.5 h-3.5" />
                            Deactivate
                          </button>
                        ) : (
                          <button
                            onClick={() => handleReactivateClick(user)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300"
                            style={{
                              background: "#10B981",
                              color: T.white,
                              boxShadow: "0 2px 8px rgba(16,185,129,0.35)",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "#059669";
                              e.currentTarget.style.transform = "translateY(-1px)";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "#10B981";
                              e.currentTarget.style.transform = "translateY(0)";
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reactivate
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteClick(user)}
                          title="Delete permanently (only users with no licenses or payments)"
                          aria-label={`Delete ${user.name} permanently`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors"
                          style={{ background: T.white, color: "#B91C1C", border: "1px solid #FECACA" }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "#FEF2F2"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = T.white; }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card3D>

      {/* Pagination */}
      {filteredAndSortedUsers.length > 0 && (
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
      )}

      {/* Deactivate Dialog */}
      {deactivateDialog.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div
            className="max-w-lg w-full"
            style={{
              background: T.white,
              border: `1px solid ${T.border}`,
              borderRadius: 20,
              boxShadow: T.shadowLg,
            }}
          >
            <div className="p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center"
                  style={{ background: "linear-gradient(135deg, #EF4444, #DC2626)" }}
                >
                  <AlertCircle className="h-6 w-6" style={{ color: T.white }} />
                </div>
                <div>
                  <h3 className="text-lg font-bold" style={{ color: T.textDark }}>Confirm Deactivation</h3>
                  <p className="text-sm" style={{ color: T.textMid }}>This action requires confirmation</p>
                </div>
              </div>
            </div>
            
            <div className="p-6">
              <p className="mb-6" style={{ color: T.textDark }}>
                Are you sure you want to deactivate <span className="font-semibold">{deactivateDialog.user?.name}</span>?
              </p>

              {deactivateDialog.loading ? (
                <div className="py-8 text-center">
                  <div className="inline-block animate-spin rounded-full h-10 w-10 border-3" style={{ border: `3px solid ${T.border}`, borderTopColor: T.blue }}></div>
                  <p className="mt-3 text-sm" style={{ color: T.textMid }}>Calculating impact...</p>
                </div>
              ) : deactivateDialog.impact && (
                <div className="rounded-xl p-4 mb-6" style={{ background: "#FEF3C7", border: "1px solid #FDE68A" }}>
                  <h4 className="font-semibold text-sm flex items-center mb-3" style={{ color: "#92400E" }}>
                    <AlertCircle className="h-4 w-4 mr-2" />
                    Deactivation Impact
                  </h4>
                  {deactivateDialog.impact.role === "customer" ? (
                  <div className="space-y-2 text-sm" style={{ color: "#A16207" }}>
                    <div className="flex items-start">
                      <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                      <span>They can't sign in any more (all their sessions end now).</span>
                    </div>
                    <div className="flex items-start">
                      <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                      <span><span className="font-semibold">{deactivateDialog.impact.licensesToSuspend}</span> license{deactivateDialog.impact.licensesToSuspend === 1 ? "" : "s"} will be suspended and stop working in the product.</span>
                    </div>
                    <div className="flex items-start">
                      <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#10B981" }}></span>
                      <span>Reversible: reactivating the customer restores those licenses, with their end dates extended by the days they were off.</span>
                    </div>
                  </div>
                  ) : (
                  <div className="space-y-2 text-sm">
                    <div className="flex items-start" style={{ color: "#A16207" }}>
                      <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                      <span><span className="font-semibold">{deactivateDialog.impact.customersAffected}</span> customers will be reassigned to company</span>
                    </div>
                    {deactivateDialog.impact.childDistributors > 0 && (
                      <div className="flex items-start" style={{ color: "#A16207" }}>
                        <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                        <span><span className="font-semibold">{deactivateDialog.impact.childDistributors}</span> distributors will be reassigned</span>
                      </div>
                    )}
                    {deactivateDialog.impact.childChannelPartners > 0 && (
                      <div className="flex items-start" style={{ color: "#A16207" }}>
                        <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                        <span><span className="font-semibold">{deactivateDialog.impact.childChannelPartners}</span> channel partners will be reassigned</span>
                      </div>
                    )}
                    <div className="flex items-start" style={{ color: "#A16207" }}>
                      <span className="w-1.5 h-1.5 rounded-full mr-2 mt-1.5 flex-shrink-0" style={{ background: "#F59E0B" }}></span>
                      <span><span className="font-semibold">{deactivateDialog.impact.licensesToReclaim}</span> unallocated license units will be reclaimed</span>
                    </div>
                    
                    {deactivateDialog.impact.reclaimBreakdown && deactivateDialog.impact.reclaimBreakdown.length > 0 && (
                      <div className="mt-3 p-3 rounded" style={{ background: "#FEF3C7", border: "1px solid #FDE68A" }}>
                        <div className="text-xs font-semibold mb-2" style={{ color: "#92400E" }}>Units to reclaim:</div>
                        {deactivateDialog.impact.reclaimBreakdown.map((item, idx) => (
                          <div key={idx} className="text-xs ml-3" style={{ color: "#A16207" }}>
                            • {item.unitsToReclaim} units → {item.product} ({item.licenseType})
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setDeactivateDialog({ open: false, user: null, impact: null, loading: false })}
                  disabled={deactivateDialog.loading}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                  style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeactivate}
                  disabled={deactivateDialog.loading || !deactivateDialog.impact}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50"
                  style={{ background: "#EF4444", color: T.white, boxShadow: "0 2px 8px rgba(239,68,68,0.35)" }}
                >
                  {deactivateDialog.loading ? "Processing..." : "Deactivate User"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reactivate Dialog */}
      {reactivateDialog.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div
            className="max-w-lg w-full"
            style={{
              background: T.white,
              border: `1px solid ${T.border}`,
              borderRadius: 20,
              boxShadow: T.shadowLg,
            }}
          >
            <div className="p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center"
                  style={{ background: "linear-gradient(135deg, #10B981, #059669)" }}
                >
                  <RotateCcw className="h-6 w-6" style={{ color: T.white }} />
                </div>
                <div>
                  <h3 className="text-lg font-bold" style={{ color: T.textDark }}>Confirm Reactivation</h3>
                  <p className="text-sm" style={{ color: T.textMid }}>Restore user access</p>
                </div>
              </div>
            </div>
            
            <div className="p-6">
              <p className="mb-6" style={{ color: T.textDark }}>
                Are you sure you want to reactivate <span className="font-semibold">{reactivateDialog.user?.name}</span>?
              </p>
              <div className="mb-6 p-3 rounded-xl" style={{ background: "#DBEAFE", border: "1px solid #93C5FD" }}>
                <p className="text-sm" style={{ color: "#1E40AF" }}>
                  {reactivateDialog.user?.role === "customer" ? (
                    <>
                      <strong>Note:</strong> They can sign in again, and the licenses suspended when they were deactivated
                      come back, with end dates extended by the days they were off.
                    </>
                  ) : (
                    <>
                      <strong>Note:</strong> The user will be reactivated with 0 licenses.
                      You can allocate new licenses from the License Management section.
                    </>
                  )}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setReactivateDialog({ open: false, user: null, loading: false })}
                  disabled={reactivateDialog.loading}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                  style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmReactivate}
                  disabled={reactivateDialog.loading}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50"
                  style={{ background: "#10B981", color: T.white, boxShadow: "0 2px 8px rgba(16,185,129,0.35)" }}
                >
                  {reactivateDialog.loading ? "Processing..." : "Reactivate User"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete permanently */}
      {deleteDialog.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" role="dialog" aria-modal="true">
          <div className="max-w-lg w-full" style={{ background: T.white, border: `1px solid ${T.border}`, borderRadius: 20, boxShadow: T.shadowLg }}>
            <div className="p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #B91C1C, #7F1D1D)" }}>
                  <Trash2 className="h-6 w-6" style={{ color: T.white }} />
                </div>
                <div>
                  <h3 className="text-lg font-bold" style={{ color: T.textDark }}>Delete {deleteDialog.user?.name}?</h3>
                  <p className="text-sm" style={{ color: T.textMid }}>{deleteDialog.user?.email}</p>
                </div>
              </div>
            </div>
            <div className="p-6">
              {deleteDialog.loading && !deleteDialog.canDelete && !deleteDialog.blockers.length ? (
                <p className="text-sm py-4 text-center" style={{ color: T.textMid }}>Checking what depends on this user…</p>
              ) : deleteDialog.canDelete ? (
                <div className="mb-6 p-3 rounded-xl" style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B" }}>
                  <p className="text-sm">This erases the account for good. It can't be undone.</p>
                  <p className="text-xs mt-1">Safe here: this user has no licenses, payments or partners under them.</p>
                </div>
              ) : (
                <div className="mb-6 p-3 rounded-xl" style={{ background: "#FEF3C7", border: "1px solid #FDE68A", color: "#92400E" }}>
                  <p className="text-sm">
                    <strong>Can't delete permanently:</strong> they have {deleteDialog.blockers.join(", ")}. Those records are kept for invoices and history.
                  </p>
                  <p className="text-sm mt-1">
                    {deleteDialog.user?.isDeleted ? "They're already deactivated, so they can't sign in." : "Deactivate them instead: they can't sign in, and you can undo it later."}
                  </p>
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteDialog({ open: false, user: null, loading: false, canDelete: false, blockers: [] })}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
                >
                  Cancel
                </button>
                {deleteDialog.canDelete ? (
                  <button
                    onClick={confirmDelete}
                    disabled={deleteDialog.loading}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
                    style={{ background: "#B91C1C", color: T.white }}
                  >
                    {deleteDialog.loading ? "Deleting..." : "Delete permanently"}
                  </button>
                ) : (
                  !deleteDialog.loading && !deleteDialog.user?.isDeleted && (
                    <button
                      onClick={() => {
                        const u = deleteDialog.user;
                        setDeleteDialog({ open: false, user: null, loading: false, canDelete: false, blockers: [] });
                        handleDeactivateClick(u);
                      }}
                      className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold"
                      style={{ background: "#EF4444", color: T.white }}
                    >
                      Deactivate instead
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User details (click a row) */}
      {detailUser && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={() => setDetailUser(null)}>
          <aside
            className="h-full w-full max-w-md overflow-y-auto"
            style={{ background: T.white, boxShadow: T.shadowLg }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${detailUser.name} details`}
          >
            <div className="p-6" style={{ background: `linear-gradient(135deg, ${T.navy}, ${T.blue})` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold" style={{ background: T.white, color: T.navy }}>
                    {detailUser.name?.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold truncate" style={{ color: T.white }}>{detailUser.name}</h3>
                    <span className="text-xs font-semibold" style={{ color: T.cyanSoft }}>
                      {ROLE_STYLE[detailUser.role]?.label || detailUser.role} · {detailUser.isDeleted ? "Deactivated" : "Active"}
                    </span>
                  </div>
                </div>
                <button onClick={() => setDetailUser(null)} className="p-2 rounded-lg" style={{ color: T.white }} aria-label="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-3 text-sm" style={{ color: T.textDark }}>
              <div className="flex items-center gap-3"><Mail className="w-4 h-4" style={{ color: T.textLight }} /> {detailUser.email}</div>
              {detailUser.orgName && <div className="flex items-center gap-3"><Building2 className="w-4 h-4" style={{ color: T.textLight }} /> {detailUser.orgName}</div>}
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4" style={{ color: T.textLight }} />
                {detailUser.stateCode ? `${stateName(detailUser.stateCode)} · ${zoneOf(detailUser.stateCode)} zone` : "State not set"}
              </div>
              {detailUser.role === "channel_partner" && (
                <div className="flex items-center gap-3"><Users className="w-4 h-4" style={{ color: T.textLight }} /> Under distributor: {nameOf(detailUser.parentDistributor) || "not linked"}</div>
              )}
              <div className="flex items-center gap-3">
                <CalendarDays className="w-4 h-4" style={{ color: T.textLight }} />
                {detailUser.isDeleted
                  ? `Deactivated ${new Date(detailUser.deletedAt).toLocaleDateString("en-IN")}${detailUser.deletedBy?.name ? ` by ${detailUser.deletedBy.name}` : ""}`
                  : `Joined ${new Date(detailUser.createdAt).toLocaleDateString("en-IN")}`}
              </div>
            </div>

            <div className="px-6 pb-4 grid grid-cols-2 gap-3">
              <button
                onClick={() => navigate(`/license-explorer?q=${encodeURIComponent(detailUser.email)}`)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: T.skyBg, color: T.navy, border: `1px solid ${T.border}` }}
              >
                <KeyRound className="w-4 h-4" /> Their licenses
              </button>
              {!detailUser.isDeleted && (
                <button
                  onClick={() => navigate("/license-allocation")}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ background: T.skyBg, color: T.navy, border: `1px solid ${T.border}` }}
                >
                  <Share2 className="w-4 h-4" /> Allocate license
                </button>
              )}
            </div>

            <div className="px-6 pb-4 pt-2" style={{ borderTop: `1px solid ${T.border}` }}>
              <div className="flex items-center justify-between pt-3 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid }}>Recent activity</span>
                <button onClick={() => navigate(`/activity?user=${detailUser._id}`)} className="text-xs font-semibold" style={{ color: T.blue }}>
                  See all →
                </button>
              </div>
              {recent.loading ? (
                <p className="text-xs" style={{ color: T.textLight }}>Loading…</p>
              ) : recent.entries.length === 0 ? (
                <p className="text-xs" style={{ color: T.textLight }}>Nothing recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {recent.entries.map((e) => (
                    <li key={e.id} className="text-xs flex justify-between gap-3">
                      <span style={{ color: e.outcome === "failed" ? "#B91C1C" : T.textDark }}>
                        <b>{actorName(e)}</b> {describeAction(e.action)}
                        {e.entityLabel && String(e.entityId) !== String(detailUser._id) ? ` · ${e.entityLabel}` : ""}
                      </span>
                      <span className="whitespace-nowrap" style={{ color: T.textLight }}>{timeAgo(e.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="px-6 pb-6 pt-2 space-y-3" style={{ borderTop: `1px solid ${T.border}` }}>
              <div className="text-xs font-bold uppercase tracking-wider pt-3" style={{ color: T.textMid }}>Manage</div>
              {detailUser.invite?.sentAt && !detailUser.invite?.acceptedAt && (
                <div className="rounded-xl px-3 py-2 text-xs" style={{ background: "#FFFBEB", color: "#92400E", border: "1px solid #FDE68A" }}>
                  Invited {new Date(detailUser.invite.sentAt).toLocaleDateString("en-IN")}: hasn't chosen a password yet (link valid until {new Date(detailUser.invite.expiresAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}).
                  <button onClick={() => resendInvite(detailUser)} className="ml-2 underline font-semibold">Send a new invitation</button>
                </div>
              )}
              {detailUser.isDeleted ? (
                <button onClick={() => handleReactivateClick(detailUser)} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background: "#10B981", color: T.white }}>
                  <RotateCcw className="w-4 h-4" /> Reactivate
                </button>
              ) : (
                <button onClick={() => handleDeactivateClick(detailUser)} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background: "#EF4444", color: T.white }}>
                  <UserX className="w-4 h-4" /> Deactivate (can be undone)
                </button>
              )}
              <button onClick={() => handleDeleteClick(detailUser)} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background: T.white, color: "#B91C1C", border: "1px solid #FECACA" }}>
                <Trash2 className="w-4 h-4" /> Delete permanently
              </button>
            </div>
          </aside>
        </div>
      )}

      <AddUserDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => fetchActiveUsers()}
        callerRole="company"
        distributors={distributorsList}
      />
    </div>
  );
};

export default UserManagement;
