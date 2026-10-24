import React, { useEffect, useState } from "react";
import API from "@/api/axiosInstance";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  XCircle,
  Ban,
  RotateCcw,
  User,
  Mail,
  Package,
  Calendar,
  FileText,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  Eye,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "react-toastify";
import Pagination from "../other/Pagination";
import { usePagination } from "@/lib/usePagination";
import { useLicenseRefresh } from "@/context/LicenseContext";
import { useProductFilter } from "@/context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import { effectiveRole } from "@/lib/access";

// ============================================================
// THEME PALETTE (screenshot reference: navy / blue / cyan / white)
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

// 3D-lift card wrapper (matches CompanyOverview)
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

// Stat card colors
const STAT_THEMES = [
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Clock,      label: "Total Requests" }, 
  { bg: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)", icon: Ban,        label: "Suspension" },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: RotateCcw,  label: "Reactivation" },
  { bg: "linear-gradient(135deg, #1B3A5C 0%, #234B73 100%)", icon: User,       label: "Distributors" },
  { bg: "linear-gradient(135deg, #22D3EE 0%, #06B6D4 100%)", icon: User,       label: "Channel Partners" },
];

export default function PendingRequests() {
  const [userRole, setUserRole] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const { triggerLicenseRefresh } = useLicenseRefresh();
  const { selectedProduct } = useProductFilter();

  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sortField, setSortField] = useState("createdAt");
  const [sortDirection, setSortDirection] = useState("desc");

  const [viewDialog, setViewDialog] = useState({ open: false, request: null });
  const [approveDialog, setApproveDialog] = useState({ open: false, request: null });
  const [rejectDialog, setRejectDialog] = useState({ open: false, request: null, reason: "" });

  useEffect(() => {
    const fetchUserRole = async () => {
      try {
        const res = await API.get("/api/auth/me");
        setUserRole(effectiveRole(res.data.user));
      } catch (err) {
        console.error("Failed to fetch user role", err);
      }
    };
    fetchUserRole();
  }, []);

  const fetchRequests = async () => {
    if (userRole !== "company") {
      setRequests([]);
      setLoading(false);
      return;
    }
    try {
      setRefreshing(true);
      const query = new URLSearchParams({
        ...(selectedProduct && { productId: selectedProduct._id }),
      }).toString();
      const response = await API.get(`/api/license/requests/pending${query ? `?${query}` : ""}`);
      setRequests(response.data.requests || []);
    } catch (error) {
      if (error.response?.status !== 401) toast.error("Failed to fetch pending requests");
      console.error("Error fetching requests:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (userRole) fetchRequests();
  }, [userRole, selectedProduct]);

  const handleApprove = async () => {
    if (!approveDialog.request) return;
    try {
      setProcessing(true);
      await API.post(`/api/license/requests/${approveDialog.request._id}/approve`);
      toast.success(
        `${approveDialog.request.requestType === "suspension" ? "Suspension" : "Reactivation"} request approved successfully`
      );
      setApproveDialog({ open: false, request: null });
      await new Promise((r) => setTimeout(r, 1000));
      await fetchRequests();
      triggerLicenseRefresh();
    } catch (error) {
      console.error("Approval error:", error);
      toast.error(error.response?.data?.message || "Failed to approve request");
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectDialog.request || !rejectDialog.reason.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    try {
      setProcessing(true);
      await API.post(`/api/license/requests/${rejectDialog.request._id}/reject`, {
        rejectionReason: rejectDialog.reason,
      });
      toast.success("Request rejected successfully");
      setRejectDialog({ open: false, request: null, reason: "" });
      await new Promise((r) => setTimeout(r, 1000));
      await fetchRequests();
      triggerLicenseRefresh();
    } catch (error) {
      console.error("Rejection error:", error);
      toast.error(error.response?.data?.message || "Failed to reject request");
    } finally {
      setProcessing(false);
    }
  };

  // Filter
  const filteredRequests = requests.filter((request) => {
    const s = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      request.requestedBy?.name?.toLowerCase().includes(s) ||
      request.requestedBy?.email?.toLowerCase().includes(s) ||
      request.licenseId?.ownerUserId?.name?.toLowerCase().includes(s) ||
      request.licenseId?.ownerUserId?.email?.toLowerCase().includes(s) ||
      request.licenseId?.productId?.name?.toLowerCase().includes(s);
    const matchesType = typeFilter === "all" || request.requestType === typeFilter;
    const matchesRole = roleFilter === "all" || request.requestedBy?.role === roleFilter;
    const matchesProduct =
      !selectedProduct ||
      request.licenseId?.productId?._id === selectedProduct._id ||
      request.licenseId?.productId === selectedProduct._id;
    return matchesSearch && matchesType && matchesRole && matchesProduct;
  });

  // Sort
  const filteredAndSortedRequests = [...filteredRequests].sort((a, b) => {
    let aV, bV;
    switch (sortField) {
      case "createdAt":
        aV = new Date(a.createdAt); bV = new Date(b.createdAt); break;
      case "requestType":
        aV = a.requestType; bV = b.requestType; break;
      case "requester":
        aV = a.requestedBy?.name?.toLowerCase() || ""; bV = b.requestedBy?.name?.toLowerCase() || ""; break;
      case "customer":
        aV = a.licenseId?.ownerUserId?.name?.toLowerCase() || ""; bV = b.licenseId?.ownerUserId?.name?.toLowerCase() || ""; break;
      case "product":
        aV = a.licenseId?.productId?.name?.toLowerCase() || ""; bV = b.licenseId?.productId?.name?.toLowerCase() || ""; break;
      default: return 0;
    }
    return sortDirection === "asc" ? (aV > bV ? 1 : -1) : (aV < bV ? 1 : -1);
  });

  const {
    currentItems, currentPage, setCurrentPage, totalPages,
    indexOfFirstItem, indexOfLastItem, totalItems, itemsPerPage, setItemsPerPage,
  } = usePagination(filteredAndSortedRequests, 10);

  useEffect(() => { setCurrentPage(1); }, [searchTerm, typeFilter, roleFilter, setCurrentPage]);

  const stats = {
    total: filteredRequests.length,
    suspension: filteredRequests.filter((r) => r.requestType === "suspension").length,
    reactivation: filteredRequests.filter((r) => r.requestType === "reactivation").length,
    distributor: filteredRequests.filter((r) => r.requestedBy?.role === "distributor").length,
    channelPartner: filteredRequests.filter((r) => r.requestedBy?.role === "channel_partner").length,
  };
  const statValues = [stats.total, stats.suspension, stats.reactivation, stats.distributor, stats.channelPartner];

  const handleSort = (field) => {
    if (sortField === field) setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDirection("asc"); }
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) return <ChevronDown className="w-3.5 h-3.5" style={{ color: T.textLight, opacity: 0.4 }} />;
    return sortDirection === "asc"
      ? <ChevronUp className="w-3.5 h-3.5" style={{ color: T.blue }} />
      : <ChevronDown className="w-3.5 h-3.5" style={{ color: T.blue }} />;
  };

  const getRequestTypeBadge = (type) =>
    type === "suspension" ? (
      <Pill bg="#FEE2E2" color="#B91C1C" borderColor="#FECACA" icon={Ban}>Suspension</Pill>
    ) : (
      <Pill bg="#D1FAE5" color="#047857" borderColor="#A7F3D0" icon={RotateCcw}>Reactivation</Pill>
    );

  // ── Loading skeleton ──
  if (loading) {
    return (
      <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
          {[0, 1, 2, 3, 4].map((i) => (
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

      {/* ── Header banner ── */}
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
              Pending Requests
            </h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>
              {selectedProduct
                ? `Review and manage ${selectedProduct.name} suspension/reactivation requests`
                : "Review and manage suspension/reactivation requests"}
            </p>
          </div>
          <button
            onClick={fetchRequests}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
            style={{
              background: "rgba(255,255,255,0.15)",
              color: T.white,
              border: "1px solid rgba(255,255,255,0.25)",
              backdropFilter: "blur(10px)",
              cursor: "pointer",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.25)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.15)"; }}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* ── Stats cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
        {STAT_THEMES.map((s, i) => {
          const Icon = s.icon;
          return (
            <Card3D key={i} delay={i * 80}>
              <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: s.bg }} />
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>
                    {i === 0 && selectedProduct ? `${selectedProduct.name} ` : ""}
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
              </div>
            </Card3D>
          );
        })}
      </div>

      {/* ── Filters ── */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Search */}
            <div className="relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                style={{ color: T.textLight }}
              />
              <Input
                placeholder={
                  selectedProduct
                    ? "Search by name or email..."
                    : "Search by name, email, or product..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
                style={{
                  background: T.skyBg,
                  border: `1px solid ${T.border}`,
                  borderRadius: 12,
                  color: T.textDark,
                }}
              />
            </div>

            {/* Type filter */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              style={{
                padding: "8px 16px",
                background: T.skyBg,
                border: `1px solid ${T.border}`,
                borderRadius: 12,
                color: T.textDark,
                fontSize: 14,
                outline: "none",
                cursor: "pointer"
              }}
            >
              <option value="all">All Types</option>
              <option value="suspension">Suspension Requests</option>
              <option value="reactivation">Reactivation Requests</option>
            </select>

            {/* Role filter */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{
                padding: "8px 16px",
                background: T.skyBg,
                border: `1px solid ${T.border}`,
                borderRadius: 12,
                color: T.textDark,
                fontSize: 14,
                outline: "none",
                cursor: "pointer"
              }}
            >
              <option value="all">All Roles</option>
              <option value="distributor">Distributors</option>
              <option value="channel_partner">Channel Partners</option>
            </select>
          </div>

          {/* Active filter pills */}
          {(searchTerm || typeFilter !== "all" || roleFilter !== "all") && (
            <div
              className="flex items-center gap-2 mt-4 pt-4 flex-wrap"
              style={{ borderTop: `1px solid ${T.border}` }}
            >
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: T.textMid }}>
                Active Filters:
              </span>
              {searchTerm && (
                <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                  Search: &ldquo;{searchTerm}&rdquo;
                  <button onClick={() => setSearchTerm("")} className="ml-1 hover:opacity-70 transition-opacity">
                    <XCircle className="w-3 h-3" />
                  </button>
                </Pill>
              )}
              {typeFilter !== "all" && (
                <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                  Type: {typeFilter === "suspension" ? "Suspension" : "Reactivation"}
                  <button onClick={() => setTypeFilter("all")} className="ml-1 hover:opacity-70 transition-opacity">
                    <XCircle className="w-3 h-3" />
                  </button>
                </Pill>
              )}
              {roleFilter !== "all" && (
                <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                  Role: {roleFilter === "distributor" ? "Distributor" : "Channel Partner"}
                  <button onClick={() => setRoleFilter("all")} className="ml-1 hover:opacity-70 transition-opacity">
                    <XCircle className="w-3 h-3" />
                  </button>
                </Pill>
              )}
              <button
                onClick={() => { setSearchTerm(""); setTypeFilter("all"); setRoleFilter("all"); }}
                className="text-xs font-semibold transition-colors"
                style={{ color: T.blue }}
                onMouseEnter={(e) => { e.currentTarget.style.color = T.blueDark; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = T.blue; }}
              >
                Clear All
              </button>
            </div>
          )}
        </div>
      </Card3D>

      {/* ── Table ── */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.navy}, ${T.blue})` }} />
        <div className="p-5" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold" style={{ color: T.textDark }}>Pending Requests</h2>
            <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
              {filteredAndSortedRequests.length} {filteredAndSortedRequests.length === 1 ? "Request" : "Requests"}
            </Pill>
          </div>
        </div>

        {filteredAndSortedRequests.length === 0 ? (
          <div className="text-center py-16">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
            >
              <Clock className="w-7 h-7" style={{ color: T.textLight }} />
            </div>
            <h3 className="font-semibold text-base" style={{ color: T.textDark }}>No pending requests</h3>
            <p className="text-sm mt-1" style={{ color: T.textMid }}>
              {searchTerm || typeFilter !== "all" || roleFilter !== "all"
                ? "Try adjusting your filters"
                : "All requests have been processed"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ background: T.skyBg }}>
                  {[
                    { field: "createdAt", label: "Date" },
                    { field: "requestType", label: "Request Type" },
                    { field: "requester", label: "Requested By" },
                    { field: "customer", label: "Customer" },
                    { field: "product", label: "Product" },
                  ].map((col) => (
                    <th
                      key={col.field}
                      onClick={() => handleSort(col.field)}
                      className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = T.offWhite; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                    >
                      <div className="flex items-center gap-1.5">
                        {col.label}
                        <SortIcon field={col.field} />
                      </div>
                    </th>
                  ))}
                  <th
                    className="px-6 py-3.5 text-center text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: T.textMid, borderBottom: `2px solid ${T.border}` }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {currentItems.map((request) => (
                  <tr
                    key={request._id}
                    className="transition-colors duration-200"
                    style={{ borderBottom: `1px solid ${T.border}` }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.skyBg; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    {/* Date */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="w-4 h-4" style={{ color: T.textLight }} />
                        <div>
                          <div className="font-semibold" style={{ color: T.textDark }}>
                            {new Date(request.createdAt).toLocaleDateString()}
                          </div>
                          <div className="text-xs" style={{ color: T.textMid }}>
                            {new Date(request.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Type */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getRequestTypeBadge(request.requestType)}
                    </td>

                    {/* Requester */}
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" style={{ color: T.textLight }} />
                          <span className="text-sm font-semibold" style={{ color: T.textDark }}>
                            {request.requestedBy?.name}
                          </span>
                        </div>
                        <div className="text-xs" style={{ color: T.textMid }}>
                          {request.requestedBy?.email}
                        </div>
                        <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                          {request.requestedBy?.role?.replace("_", " ")}
                        </Pill>
                      </div>
                    </td>

                    {/* Customer */}
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <div className="text-sm font-semibold" style={{ color: T.textDark }}>
                          {request.licenseId?.ownerUserId?.name}
                        </div>
                        <div className="text-xs" style={{ color: T.textMid }}>
                          {request.licenseId?.ownerUserId?.email}
                        </div>
                      </div>
                    </td>

                    {/* Product */}
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4" style={{ color: T.textLight }} />
                          <span className="text-sm font-semibold" style={{ color: T.textDark }}>
                            {request.licenseId?.productId?.name}
                          </span>
                        </div>
                        <div className="text-xs" style={{ color: T.textMid }}>
                          {request.licenseId?.licenseTypeId?.name}
                        </div>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setViewDialog({ open: true, request })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300"
                          style={{
                            background: T.blue,
                            color: T.white,
                            boxShadow: "0 2px 8px rgba(14,165,233,0.35)",
                            cursor: "pointer",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = T.blueDark;
                            e.currentTarget.style.transform = "translateY(-1px)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = T.blue;
                            e.currentTarget.style.transform = "translateY(0)";
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        <button
                          onClick={() => setApproveDialog({ open: true, request })}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300 disabled:opacity-50"
                          style={{
                            background: "#10B981",
                            color: T.white,
                            boxShadow: "0 2px 8px rgba(16,185,129,0.35)",
                            cursor: "pointer",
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
                          <CheckCircle className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => setRejectDialog({ open: true, request, reason: "" })}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300 disabled:opacity-50"
                          style={{
                            background: "#EF4444",
                            color: T.white,
                            boxShadow: "0 2px 8px rgba(239,68,68,0.35)",
                            cursor: "pointer",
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
                          <XCircle className="w-3.5 h-3.5" /> Reject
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

      {/* ── Pagination ── */}
      {filteredAndSortedRequests.length > 0 && (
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

      {/* ── View Details Dialog ── */}
      <AlertDialog
        open={viewDialog.open}
        onOpenChange={(open) => !open && setViewDialog({ open: false, request: null })}
      >
        <AlertDialogContent
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          style={{
            background: T.white,
            border: `1px solid ${T.border}`,
            borderRadius: 20,
            boxShadow: T.shadowLg,
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-xl font-bold" style={{ color: T.textDark }}>
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${T.blue}, ${T.cyan})` }}
              >
                <Eye className="w-4.5 h-4.5" style={{ color: T.white, width: 18, height: 18 }} />
              </div>
              Request Details
            </AlertDialogTitle>
          </AlertDialogHeader>

          {viewDialog.request && (
            <div className="space-y-5 mt-2">
              {/* Badges row */}
              <div className="flex items-center gap-3 flex-wrap">
                {getRequestTypeBadge(viewDialog.request.requestType)}
                <Pill bg="#FEF3C7" color="#92400E" borderColor="#FDE68A" icon={Clock}>Pending</Pill>
                <span className="text-xs" style={{ color: T.textMid }}>
                  Submitted on {new Date(viewDialog.request.createdAt).toLocaleString()}
                </span>
              </div>

              {/* Requester */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-3" style={{ color: T.textMid }}>
                  Requested By
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4" style={{ color: T.textLight }} />
                    <span className="text-sm font-semibold" style={{ color: T.textDark }}>
                      {viewDialog.request.requestedBy?.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4" style={{ color: T.textLight }} />
                    <span className="text-sm" style={{ color: T.textMid }}>
                      {viewDialog.request.requestedBy?.email}
                    </span>
                  </div>
                  <Pill bg={T.white} color={T.navy} borderColor={T.border}>
                    {viewDialog.request.requestedBy?.role?.replace("_", " ")}
                  </Pill>
                </div>
              </div>

              {/* Customer */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-3" style={{ color: T.textMid }}>
                  Customer (License Owner)
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4" style={{ color: T.textLight }} />
                    <span className="text-sm font-semibold" style={{ color: T.textDark }}>
                      {viewDialog.request.licenseId?.ownerUserId?.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4" style={{ color: T.textLight }} />
                    <span className="text-sm" style={{ color: T.textMid }}>
                      {viewDialog.request.licenseId?.ownerUserId?.email}
                    </span>
                  </div>
                </div>
              </div>

              {/* License */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-3" style={{ color: T.textMid }}>
                  License Details
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs mb-1" style={{ color: T.textLight }}>Product</div>
                    <div className="text-sm font-semibold" style={{ color: T.textDark }}>
                      {viewDialog.request.licenseId?.productId?.name}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs mb-1" style={{ color: T.textLight }}>License Type</div>
                    <div className="text-sm font-semibold" style={{ color: T.textDark }}>
                      {viewDialog.request.licenseId?.licenseTypeId?.name}
                    </div>
                  </div>
                </div>
              </div>

              {/* Suspension reason */}
              {viewDialog.request.requestType === "suspension" && viewDialog.request.reason && (
                <div className="rounded-xl p-4" style={{ background: "#FEF2F2", border: "1px solid #FECACA" }}>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: "#991B1B" }}>
                    Reason for Suspension
                  </h3>
                  <p className="text-sm" style={{ color: "#B91C1C" }}>{viewDialog.request.reason}</p>
                </div>
              )}

              {/* Current suspension reason */}
              {viewDialog.request.requestType === "reactivation" &&
                viewDialog.request.licenseId?.suspensionReason && (
                  <div className="rounded-xl p-4" style={{ background: "#FFFBEB", border: "1px solid #FDE68A" }}>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: "#92400E" }}>
                      Current Suspension Reason
                    </h3>
                    <p className="text-sm" style={{ color: "#A16207" }}>
                      {viewDialog.request.licenseId.suspensionReason}
                    </p>
                  </div>
                )}
            </div>
          )}

          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel
              onClick={() => setViewDialog({ open: false, request: null })}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors"
              style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
            >
              Close
            </AlertDialogCancel>
            <button
              onClick={() => {
                setViewDialog({ open: false, request: null });
                setApproveDialog({ open: true, request: viewDialog.request });
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
              style={{ background: "#10B981", color: T.white, boxShadow: "0 2px 8px rgba(16,185,129,0.35)" }}
            >
              <CheckCircle className="w-4 h-4" /> Approve
            </button>
            <button
              onClick={() => {
                setViewDialog({ open: false, request: null });
                setRejectDialog({ open: true, request: viewDialog.request, reason: "" });
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
              style={{ background: "#EF4444", color: T.white, boxShadow: "0 2px 8px rgba(239,68,68,0.35)" }}
            >
              <XCircle className="w-4 h-4" /> Reject
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Approve Dialog ── */}
      <AlertDialog
        open={approveDialog.open}
        onOpenChange={(open) => !open && setApproveDialog({ open: false, request: null })}
      >
        <AlertDialogContent
          style={{
            background: T.white,
            border: `1px solid ${T.border}`,
            borderRadius: 20,
            boxShadow: T.shadowLg,
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-bold" style={{ color: T.textDark }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #10B981, #059669)" }}>
                <CheckCircle className="w-4.5 h-4.5" style={{ color: T.white, width: 18, height: 18 }} />
              </div>
              Approve Request
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 mt-4">
                <div className="p-3.5 rounded-xl text-sm" style={{ background: "#D1FAE5", color: "#065F46", border: "1px solid #A7F3D0" }}>
                  <strong>Confirm:</strong> This will{" "}
                  {approveDialog.request?.requestType === "suspension"
                    ? "suspend the license and all child licenses"
                    : "reactivate the license and all suspended child licenses"}
                  . The action will be executed immediately.
                </div>
                {approveDialog.request && (
                  <div className="text-sm space-y-3">
                    <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                      <div className="font-semibold mb-2" style={{ color: T.textDark }}>Request Details:</div>
                      <div className="space-y-1.5" style={{ color: T.textMid }}>
                        <div><span style={{ color: T.textLight }}>Requester:</span>{" "}<span className="font-semibold" style={{ color: T.textDark }}>{approveDialog.request.requestedBy?.name}</span></div>
                        <div><span style={{ color: T.textLight }}>Customer:</span>{" "}<span className="font-semibold" style={{ color: T.textDark }}>{approveDialog.request.licenseId?.ownerUserId?.name}</span></div>
                        <div><span style={{ color: T.textLight }}>Product:</span>{" "}<span className="font-semibold" style={{ color: T.textDark }}>{approveDialog.request.licenseId?.productId?.name}</span></div>
                      </div>
                    </div>
                    {approveDialog.request.requestType === "suspension" && approveDialog.request.reason && (
                      <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                        <div className="font-semibold mb-1" style={{ color: T.textDark }}>Reason:</div>
                        <div style={{ color: T.textMid }}>{approveDialog.request.reason}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel
              onClick={() => setApproveDialog({ open: false, request: null })}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold"
              style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleApprove}
              disabled={processing}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-all disabled:opacity-50"
              style={{ background: "#10B981", color: T.white, boxShadow: "0 2px 8px rgba(16,185,129,0.35)" }}
            >
              {processing ? "Processing..." : "Approve & Execute"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Reject Dialog ── */}
      <AlertDialog
        open={rejectDialog.open}
        onOpenChange={(open) => !open && setRejectDialog({ open: false, request: null, reason: "" })}
      >
        <AlertDialogContent
          style={{
            background: T.white,
            border: `1px solid ${T.border}`,
            borderRadius: 20,
            boxShadow: T.shadowLg,
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-bold" style={{ color: T.textDark }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #EF4444, #DC2626)" }}>
                <XCircle className="w-4.5 h-4.5" style={{ color: T.white, width: 18, height: 18 }} />
              </div>
              Reject Request
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 mt-4">
                <div className="p-3.5 rounded-xl text-sm" style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA" }}>
                  This will reject the request. The license status will remain unchanged.
                </div>
                {rejectDialog.request && (
                  <div className="text-sm">
                    <div className="rounded-xl p-4 mb-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                      <div className="font-semibold mb-2" style={{ color: T.textDark }}>Request Details:</div>
                      <div className="space-y-1.5" style={{ color: T.textMid }}>
                        <div><span style={{ color: T.textLight }}>Requester:</span>{" "}<span className="font-semibold" style={{ color: T.textDark }}>{rejectDialog.request.requestedBy?.name}</span></div>
                        <div><span style={{ color: T.textLight }}>Customer:</span>{" "}<span className="font-semibold" style={{ color: T.textDark }}>{rejectDialog.request.licenseId?.ownerUserId?.name}</span></div>
                      </div>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="rejection-reason" className="text-sm font-semibold" style={{ color: T.textDark }}>
                    Reason for Rejection <span style={{ color: "#EF4444" }}>*</span>
                  </Label>
                  <Input
                    id="rejection-reason"
                    placeholder="e.g., Insufficient information, policy violation..."
                    value={rejectDialog.reason}
                    onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
                    className="w-full"
                    style={{
                      background: T.skyBg,
                      border: `1px solid ${T.border}`,
                      borderRadius: 12,
                      color: T.textDark,
                    }}
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel
              onClick={() => setRejectDialog({ open: false, request: null, reason: "" })}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold"
              style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReject}
              disabled={!rejectDialog.reason.trim() || processing}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-all disabled:opacity-50"
              style={{ background: "#EF4444", color: T.white, boxShadow: "0 2px 8px rgba(239,68,68,0.35)" }}
            >
              {processing ? "Rejecting..." : "Reject Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}