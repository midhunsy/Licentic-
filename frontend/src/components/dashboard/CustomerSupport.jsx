import React, { useEffect, useState } from "react";
import API from "@/api/axiosInstance";
import {
  Mail,
  Phone,
  Building2,
  Calendar,
  RefreshCw,
  Search,
  Eye,
  CheckCircle,
  Clock,
  AlertCircle,
  XCircle,
  Download,
  User,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { toast } from "react-toastify";
import Pagination from "../other/Pagination";
import { usePagination } from "@/lib/usePagination";
import { useProductFilter } from "@/context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import { effectiveRole } from "@/lib/access";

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
      transform: "perspective(1200px) rotateX(0deg)",
      animationDelay: `${delay}ms`,
      ...style,
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.boxShadow = T.shadowHover;
      e.currentTarget.style.transform = "perspective(1200px) rotateX(0.4deg) translateY(-3px)";
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.boxShadow = T.shadow;
      e.currentTarget.style.transform = "perspective(1200px) rotateX(0deg) translateY(0)";
    }}
  >
    {children}
  </div>
);

// Flat card — no tilt, shadow lift only (for large table containers)
const FlatCard = ({ children, className = "", style = {} }) => (
  <div
    className={`relative rounded-2xl transition-all duration-300 ${className}`}
    style={{
      background: T.white,
      border: `1px solid ${T.border}`,
      boxShadow: T.shadow,
      ...style,
    }}
    onMouseEnter={(e) => { e.currentTarget.style.boxShadow = T.shadowHover; }}
    onMouseLeave={(e) => { e.currentTarget.style.boxShadow = T.shadow; }}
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
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Mail,        label: "Total Leads" },
  { bg: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)", icon: AlertCircle, label: "Open" },
  { bg: "linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)", icon: Clock,       label: "In Progress" },
  { bg: "linear-gradient(135deg, #10B981 0%, #059669 100%)", icon: CheckCircle, label: "Resolved" },
  { bg: "linear-gradient(135deg, #6B7280 0%, #4B5563 100%)", icon: XCircle,     label: "Closed" },
];

export default function CustomerSupport() {
  const [userRole, setUserRole] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [viewDialog, setViewDialog] = useState(false);
  const [processing, setProcessing] = useState(false);

  const { selectedProduct } = useProductFilter();

  // Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [inquiryFilter, setInquiryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Sorting state
  const [sortField, setSortField] = useState("createdAt");
  const [sortDirection, setSortDirection] = useState("desc");

  // Must match the source enum in backend/src/models/customerSupport.model.js
  const sources = ["all", "LICENTIC", "CALLIFO", "WORKEYE", "TALLY", "MEETHUB", "GEOTRACK", "HRMS", "INTRO_INDIAMART", "OTHER"];
  const inquiryTypes = [
    "all",
    "TECHNICAL_SUPPORT",
    "SALES_INQUIRY",
    "BILLING_QUESTION",
    "DEMO_REQUEST",
    "FEATURE_REQUEST",
    "BUG_REPORT",
    "ENTERPRISE_CUSTOM_PLAN",
    "OTHER",
  ];
  const statuses = ["all", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

  // Fetch user role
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

  const fetchTickets = async () => {
    if (userRole !== "company") {
      setTickets([]);
      setLoading(false);
      return;
    }

    try {
      setRefreshing(true);
      const query = new URLSearchParams();
      
      if (selectedProduct) {
        query.append('source', selectedProduct.name.toUpperCase());
      }
      
      const queryString = query.toString();
      const response = await API.get(`/api/customer-support${queryString ? `?${queryString}` : ''}`);
      console.log("API Response:", response.data);
      setTickets(response.data.data || []);
    } catch (error) {
      if (error.response?.status !== 401) {
        toast.error("Failed to fetch customer support tickets");
      }
      console.error("Error fetching tickets:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (userRole) {
      fetchTickets();
    }
  }, [userRole, selectedProduct]);

  const updateTicketStatus = async (ticketId, newStatus) => {
    try {
      setProcessing(true);
      await API.patch(`/api/customer-support/${ticketId}`, { status: newStatus });
      toast.success("Ticket status updated successfully");

      setTickets((prev) =>
        prev.map((ticket) =>
          ticket._id === ticketId ? { ...ticket, status: newStatus } : ticket
        )
      );

      if (selectedTicket && selectedTicket._id === ticketId) {
        setSelectedTicket({ ...selectedTicket, status: newStatus });
      }
    } catch (error) {
      toast.error("Failed to update ticket status");
      console.error("Error updating ticket:", error);
    } finally {
      setProcessing(false);
    }
  };

  const exportToCSV = () => {
    const headers = [
      "Date",
      "Name",
      "Email",
      "Phone",
      "Company",
      "Source",
      "Inquiry Type",
      "Subject",
      "Status",
    ];
    const rows = filteredAndSortedTickets.map((ticket) => [
      new Date(ticket.createdAt).toLocaleDateString(),
      ticket.fullName,
      ticket.email,
      ticket.phoneNumber || "N/A",
      ticket.companyName || "N/A",
      ticket.source,
      ticket.inquiryType,
      ticket.subject,
      ticket.status,
    ]);

    const csvContent = [headers, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `customer-support-leads-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  const formatInquiryType = (type) => {
    return type.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());
  };

  const getStatusBadge = (status) => {
    const configs = {
      OPEN: { bg: "#FEF3C7", color: "#92400E", border: "#FDE68A", icon: AlertCircle },
      IN_PROGRESS: { bg: "#DBEAFE", color: "#1E40AF", border: "#93C5FD", icon: Clock },
      RESOLVED: { bg: "#D1FAE5", color: "#065F46", border: "#A7F3D0", icon: CheckCircle },
      CLOSED: { bg: T.skyBg, color: T.textMid, border: T.border, icon: XCircle },
    };

    const config = configs[status] || configs.OPEN;
    const Icon = config.icon;

    return (
      <Pill bg={config.bg} color={config.color} borderColor={config.border} icon={Icon}>
        {status.replace(/_/g, " ")}
      </Pill>
    );
  };

  const getSourceBadge = (source) => {
    const colors = {
      CALLIFO: { bg: "#DBEAFE", color: "#1E40AF", border: "#93C5FD" },
      WORKEYE: { bg: "#D1FAE5", color: "#065F46", border: "#A7F3D0" },
      TALLY: { bg: "#FEF3C7", color: "#92400E", border: "#FDE68A" },
      MEETHUB: { bg: "#E9D5FF", color: "#6B21A8", border: "#C4B5FD" },
      GEOTRACK: { bg: "#FCE7F3", color: "#9F1239", border: "#FBCFE8" },
      HRMS: { bg: "#e7fcf8", color: "#e3547c", border: "#d66da8" },
      INTRO_INDIAMART: { bg: "#fce7e8", color: "#660f28", border: "#723d44" },
      LICENTIC: { bg: "#E0F2FE", color: "#075985", border: "#7DD3FC" },
      OTHER: { bg: T.skyBg, color: T.textMid, border: T.border },
    };
    const color = colors[source] || colors.OTHER;

    return (
      <Pill bg={color.bg} color={color.color} borderColor={color.border}>
        {source}
      </Pill>
    );
  };

  // Filter tickets
  const filteredTickets = tickets.filter((ticket) => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      ticket.fullName.toLowerCase().includes(searchLower) ||
      ticket.email.toLowerCase().includes(searchLower) ||
      ticket.subject.toLowerCase().includes(searchLower) ||
      ticket.message.toLowerCase().includes(searchLower) ||
      (ticket.companyName && ticket.companyName.toLowerCase().includes(searchLower));

    const matchesSource = sourceFilter === "all" || ticket.source === sourceFilter;
    const matchesInquiry = inquiryFilter === "all" || ticket.inquiryType === inquiryFilter;
    const matchesStatus = statusFilter === "all" || ticket.status === statusFilter;

    const matchesProduct =
      !selectedProduct ||
      ticket.source === selectedProduct.name.toUpperCase();

    return matchesSearch && matchesSource && matchesInquiry && matchesStatus && matchesProduct;
  });

  // Sort tickets
  const filteredAndSortedTickets = [...filteredTickets].sort((a, b) => {
    let aValue = a[sortField];
    let bValue = b[sortField];

    if (sortField === "createdAt") {
      aValue = new Date(aValue);
      bValue = new Date(bValue);
    }

    if (typeof aValue === "string") {
      aValue = aValue.toLowerCase();
      bValue = bValue.toLowerCase();
    }

    if (sortDirection === "asc") {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  });

  // Pagination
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
  } = usePagination(filteredAndSortedTickets, 10);

  // Stats
  const stats = {
    total: tickets.length,
    open: tickets.filter((t) => t.status === "OPEN").length,
    inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
    resolved: tickets.filter((t) => t.status === "RESOLVED").length,
    closed: tickets.filter((t) => t.status === "CLOSED").length,
  };
  const statValues = [stats.total, stats.open, stats.inProgress, stats.resolved, stats.closed];

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <ChevronDown className="w-3.5 h-3.5" style={{ color: T.textLight, opacity: 0.4 }} />;
    }
    return sortDirection === "asc"
      ? <ChevronUp className="w-3.5 h-3.5" style={{ color: T.blue }} />
      : <ChevronDown className="w-3.5 h-3.5" style={{ color: T.blue }} />;
  };

  // Loading skeleton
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
              Customer Support Leads
            </h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>
              {selectedProduct 
                ? `Manage ${selectedProduct.name} inquiries`
                : 'Manage inquiries from all your products'
              }
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={fetchTickets}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
              style={{
                background: "rgba(255,255,255,0.15)",
                color: T.white,
                border: "1px solid rgba(255,255,255,0.25)",
                backdropFilter: "blur(10px)",
                cursor: "pointer"
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.25)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.15)"; }}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
            <button
              onClick={exportToCSV}
              disabled={filteredAndSortedTickets.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
              style={{
                background: T.white,
                color: T.navy,
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                cursor: "pointer"
              }}
              onMouseEnter={(e) => { 
                if (!e.currentTarget.disabled) {
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.2)";
                }
              }}
              onMouseLeave={(e) => { 
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.15)";
              }}
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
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

      {/* Filters */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-5">
          <div className={`grid grid-cols-1 gap-4 ${selectedProduct ? 'md:grid-cols-3' : 'md:grid-cols-4'}`}>
            {/* Search */}
            <div className="relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                style={{ color: T.textLight }}
              />
              <Input
                placeholder="Search by name, email, subject..."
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

            {/* Source Filter - only show if no global product selected */}
            {!selectedProduct && (
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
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
                {sources.map((source) => (
                  <option key={source} value={source}>
                    {source === "all" ? "All Sources" : source}
                  </option>
                ))}
              </select>
            )}

            {/* Inquiry Type Filter */}
            <select
              value={inquiryFilter}
              onChange={(e) => setInquiryFilter(e.target.value)}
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
              {inquiryTypes.map((type) => (
                <option key={type} value={type}>
                  {type === "all" ? "All Types" : formatInquiryType(type)}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status === "all" ? "All Status" : status.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card3D>

      {/* Table */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.navy}, ${T.blue})` }} />
        <div className="p-5" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold" style={{ color: T.textDark }}>Support Tickets</h2>
            <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
              {filteredAndSortedTickets.length} {filteredAndSortedTickets.length === 1 ? "Ticket" : "Tickets"}
            </Pill>
          </div>
        </div>

        {filteredAndSortedTickets.length === 0 ? (
          <div className="text-center py-16">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
            >
              <Mail className="w-7 h-7" style={{ color: T.textLight }} />
            </div>
            <h3 className="font-semibold text-base" style={{ color: T.textDark }}>No tickets found</h3>
            <p className="text-sm mt-1" style={{ color: T.textMid }}>
              {searchTerm ||
              sourceFilter !== "all" ||
              inquiryFilter !== "all" ||
              statusFilter !== "all"
                ? "Try adjusting your filters"
                : "All inquiries have been processed"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full" style={{ tableLayout: "fixed", minWidth: 900 }}>
              <thead>
                <tr style={{ background: T.skyBg }}>
                  {[
                    { field: "createdAt", label: "Date",    width: "10%" },
                    { field: "fullName",  label: "Contact", width: "18%" },
                    { field: "subject",   label: "Subject", width: "23%" },
                    { field: "source",    label: "Source",  width: "12%" },
                    { field: "inquiryType", label: "Type",  width: "13%" },
                    { field: "status",    label: "Status",  width: "12%" },
                  ].map((col) => (
                    <th
                      key={col.field}
                      onClick={() => handleSort(col.field)}
                      className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      style={{ color: T.textMid, borderBottom: `2px solid ${T.border}`, width: col.width }}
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
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {currentItems.map((ticket) => (
                  <tr
                    key={ticket._id}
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
                            {new Date(ticket.createdAt).toLocaleDateString()}
                          </div>
                          <div className="text-xs" style={{ color: T.textMid }}>
                            {new Date(ticket.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Contact */}
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" style={{ color: T.textLight }} />
                          <span className="text-sm font-semibold" style={{ color: T.textDark }}>
                            {ticket.fullName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4" style={{ color: T.textLight }} />
                          <span className="text-xs" style={{ color: T.textMid }}>{ticket.email}</span>
                        </div>
                        {ticket.phoneNumber && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4" style={{ color: T.textLight }} />
                            <span className="text-xs" style={{ color: T.textMid }}>
                              {ticket.phoneNumber}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Subject */}
                    <td className="px-5 py-4">
                      <div className="max-w-xs">
                        <div className="text-sm font-semibold truncate" style={{ color: T.textDark }}>
                          {ticket.subject}
                        </div>
                        <div className="text-xs truncate mt-1" style={{ color: T.textMid }}>
                          {ticket.message}
                        </div>
                        {ticket.companyName && (
                          <div className="flex items-center gap-1 mt-1">
                            <Building2 className="w-3 h-3" style={{ color: T.textLight }} />
                            <span className="text-xs" style={{ color: T.textMid }}>
                              {ticket.companyName}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Source */}
                    <td className="py-4 whitespace-nowrap">
                      {getSourceBadge(ticket.source)}
                    </td>

                    {/* Type */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-xs" style={{ color: T.textMid }}>
                        {formatInquiryType(ticket.inquiryType)}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(ticket.status)}
                    </td>

                    {/* Action */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center">
                        <button
                          onClick={() => {
                            setSelectedTicket(ticket);
                            setViewDialog(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-300"
                          style={{
                            background: T.blue,
                            color: T.white,
                            boxShadow: "0 2px 8px rgba(14,165,233,0.35)", cursor: "pointer"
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
                          <Eye className="w-3.5 h-3.5" />
                          View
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
      {filteredAndSortedTickets.length > 0 && (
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

      {/* View Dialog */}
      <AlertDialog open={viewDialog} onOpenChange={setViewDialog}>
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
                <Mail className="w-4.5 h-4.5" style={{ color: T.white, width: 18, height: 18 }} />
              </div>
              Ticket Details
            </AlertDialogTitle>
          </AlertDialogHeader>

          {selectedTicket && (
            <div className="space-y-5 mt-2">
              {/* Badges row */}
              <div className="flex items-center gap-3 flex-wrap">
                {getStatusBadge(selectedTicket.status)}
                {getSourceBadge(selectedTicket.source)}
                <Pill bg={T.skyBg} color={T.navy} borderColor={T.border}>
                  {formatInquiryType(selectedTicket.inquiryType)}
                </Pill>
              </div>

              {/* Contact Information */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-3" style={{ color: T.textMid }}>
                  Contact Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4" style={{ color: T.textLight }} />
                      <span className="font-semibold" style={{ color: T.textDark }}>{selectedTicket.fullName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Mail className="w-4 h-4" style={{ color: T.textLight }} />
                      <a
                        href={`mailto:${selectedTicket.email}`}
                        className="transition-colors"
                        style={{ color: T.blue }}
                        onMouseEnter={(e) => { e.currentTarget.style.textDecoration = "underline"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.textDecoration = "none"; }}
                      >
                        {selectedTicket.email}
                      </a>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {selectedTicket.phoneNumber && (
                      <div className="flex items-center gap-2 text-sm">
                        <Phone className="w-4 h-4" style={{ color: T.textLight }} />
                        <a
                          href={`tel:${selectedTicket.phoneNumber}`}
                          className="transition-colors"
                          style={{ color: T.blue }}
                          onMouseEnter={(e) => { e.currentTarget.style.textDecoration = "underline"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.textDecoration = "none"; }}
                        >
                          {selectedTicket.phoneNumber}
                        </a>
                      </div>
                    )}
                    {selectedTicket.companyName && (
                      <div className="flex items-center gap-2 text-sm">
                        <Building2 className="w-4 h-4" style={{ color: T.textLight }} />
                        <span style={{ color: T.textDark }}>{selectedTicket.companyName}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Subject */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: T.textMid }}>
                  Subject
                </h3>
                <p style={{ color: T.textDark }}>{selectedTicket.subject}</p>
              </div>

              {/* Message */}
              <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: T.textMid }}>
                  Message
                </h3>
                <p className="whitespace-pre-wrap" style={{ color: T.textDark }}>
                  {selectedTicket.message}
                </p>
              </div>

              {/* Created Date */}
              <div className="flex items-center gap-2 text-sm" style={{ color: T.textMid }}>
                <Calendar className="w-4 h-4" />
                <span>
                  Submitted on {new Date(selectedTicket.createdAt).toLocaleString()}
                </span>
              </div>

              {/* Status Update */}
              <div className="rounded-xl p-4" style={{ background: "#DBEAFE", border: "1px solid #93C5FD" }}>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: "#1E40AF" }}>
                  Update Status
                </label>
                <select
                  value={selectedTicket.status}
                  onChange={(e) => updateTicketStatus(selectedTicket._id, e.target.value)}
                  disabled={processing}
                  className="w-full px-4 py-2 rounded-lg outline-none disabled:opacity-50 transition-colors"
                  style={{
                    background: T.white,
                    border: `1px solid ${T.border}`,
                    color: T.textDark,
                  }}
                >
                  {statuses
                    .filter((s) => s !== "all")
                    .map((status) => (
                      <option key={status} value={status}>
                        {status.replace(/_/g, " ")}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}

          <AlertDialogFooter className="mt-4">
            <AlertDialogCancel
              onClick={() => setViewDialog(false)}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors"
              style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
            >
              Close
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}