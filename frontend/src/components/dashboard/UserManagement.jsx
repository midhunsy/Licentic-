import React, { useState, useEffect } from "react";
import { Users, UserX, UserCheck, AlertCircle, Trash2, RotateCcw, Ban, Search, ChevronDown, ChevronUp } from "lucide-react";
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
const STAT_THEMES = [
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Users,      label: "Total Users" },
  { bg: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)", icon: Users,      label: "Distributors" },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: UserCheck,  label: "Channel Partners" },
];

const UserManagement = () => {
  const [activeUsers, setActiveUsers] = useState([]);
  const [deactivatedUsers, setDeactivatedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("active");
  const [error, setError] = useState(null);
  const [roleFilter, setRoleFilter] = useState("all");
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
        `${deactivateDialog.user.name} deactivated successfully. ${response.data.customersReassigned || 0} customers reassigned.`
      );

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
      await API.post(`/api/user/reactivate/${reactivateDialog.user._id}`);
      
      toast.success(`${reactivateDialog.user.name} reactivated successfully`);

      await Promise.all([fetchActiveUsers(), fetchDeactivatedUsers()]);

      triggerLicenseRefresh();

      setReactivateDialog({ open: false, user: null, loading: false });
    } catch (error) {
      console.error("Error reactivating user:", error);
      toast.error(error.response?.data?.message || "Failed to reactivate user");
      setReactivateDialog({ ...reactivateDialog, loading: false });
    }
  };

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
  };
  const statValues = [stats.total, stats.distributors, stats.channelPartners];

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
                ? `Manage ${selectedProduct.name} distributors and channel partners`
                : 'Manage distributors and channel partners'}
            </p>
          </div>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {STAT_THEMES.map((s, i) => {
          const Icon = s.icon;
          return (
            <Card3D 
              key={i} 
              delay={i * 80}
              onClick={() => {
                if (i === 0) setRoleFilter("all");
                else if (i === 1) setRoleFilter("distributor");
                else if (i === 2) setRoleFilter("channel_partner");
              }}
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
                {roleFilter === (i === 0 ? "all" : i === 1 ? "distributor" : "channel_partner") && (
                  <div className="mt-2">
                    <Pill bg={T.blue} color={T.white} borderColor={T.blueDark}>
                      Active Filter
                    </Pill>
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
              {roleFilter === "all" && `No ${activeTab} users found`}
              {roleFilter === "distributor" && `No ${activeTab} distributors found`}
              {roleFilter === "channel_partner" && `No ${activeTab} channel partners found`}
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
                    className="transition-colors duration-200"
                    style={{ borderBottom: `1px solid ${T.border}` }}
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
                        bg={activeTab === "active"
                          ? (user.role === "distributor" ? "#DBEAFE" : "#E9D5FF")
                          : T.skyBg}
                        color={activeTab === "active"
                          ? (user.role === "distributor" ? "#1E40AF" : "#7C3AED")
                          : T.textMid}
                        borderColor={activeTab === "active"
                          ? (user.role === "distributor" ? "#93C5FD" : "#C4B5FD")
                          : T.border}
                      >
                        {user.role.replace("_", " ").toUpperCase()}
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
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center">
                        {activeTab === "active" ? (
                          <button
                            onClick={() => handleDeactivateClick(user)}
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
                            <Trash2 className="w-3.5 h-3.5" />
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
                  <strong>Note:</strong> The user will be reactivated with 0 licenses. 
                  You can allocate new licenses from the License Management section.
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
    </div>
  );
};

export default UserManagement;