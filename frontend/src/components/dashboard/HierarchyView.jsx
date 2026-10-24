import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChevronRight,
  ChevronDown,
  Building2,
  Users,
  UserCog,
  User as UserIcon,
  Search,
  Table as TableIcon,
  GitBranch,
  Filter,
  X,
  SlidersHorizontal,
  Hash,
  Home,
  Truck,
  Users as UsersIcon,
  Store,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  TrendingUp,
  TrendingDown,
  BarChart3,
  AlertCircle,
  Package,
  Layers,
} from "lucide-react";
import API from "@/api/axiosInstance";

// --- IMPORT PAGINATION COMPONENTS ---
import { usePagination } from "@/lib/usePagination"
import Pagination from "@/components/other/Pagination"
import { useProductFilter } from "../../context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import AlertBell from "@/components/other/AlertBell";
import { effectiveRole } from "@/lib/access";

// ============================================================
// THEME PALETTE (matching LicenseCards)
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
  green:       "#10b981",
  greenSoft:   "#D1FAE5",
  red:         "#EF4444",
  redSoft:     "#FEE2E2",
  amber:       "#F59E0B",
  amberSoft:   "#FEF3C7",
  purple:      "#8B5CF6",
  purpleSoft:  "#EDE9FE",
  indigo:      "#6366F1",
  indigoSoft:  "#E0E7FF",
  orange:      "#F97316",
  orangeSoft:  "#FFEDD5",
  shadow:      "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:    "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

// ============================================================
// CARD 3D — subtle tilt only for small stat cards
// ============================================================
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

// ============================================================
// FLAT CARD — no tilt, only shadow lift (for large containers)
// ============================================================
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

// ============================================================
// PILL BADGE
// ============================================================
const Pill = ({ children, bg, color, border: borderColor, onClick }) => (
  <span
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${onClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}`}
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

// ============================================================
// MAIN COMPONENT
// ============================================================
const HierarchyView = ({ user }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedNodes, setExpandedNodes] = useState(new Set());
  const [hierarchyData, setHierarchyData] = useState([]);
  const [tableViewData, setTableViewData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState("table");
  const [sortConfig, setSortConfig] = useState({ key: 'owner', direction: 'asc' });
  const [partnerCustomerOnly, setPartnerCustomerOnly] = useState(false);
  
  const [statusFilter, setStatusFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [licenseTypeFilter, setLicenseTypeFilter] = useState("all");
  const [ownerRoleFilter, setOwnerRoleFilter] = useState("all");

  const { selectedProduct } = useProductFilter();
  
  const [availableProducts, setAvailableProducts] = useState([]);
  const [availableLicenseTypes, setAvailableLicenseTypes] = useState([]);
  const [availableOwnerRoles, setAvailableOwnerRoles] = useState([]);
  
  const availableStatuses = ['active', 'inactive', 'upgraded', 'suspended', 'expired'];

// Only company users see Partner→Customer alert features
const isCompany = effectiveRole(user)?.toLowerCase() === "company";
const isDistributor = user?.role?.toLowerCase() === "distributor";

// Called when user clicks an alert in the bell dropdown
const handleAlertNavigate = () => {
  setViewMode("table");
  setPartnerCustomerOnly(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
};

  function capitalizeFirst(str) {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  const parseLicenseTypeAndProduct = (node) => {
    let product = null;
    let licenseType = null;
    const combinedField = node.licenseTypeId || node.licenseType;
    if (combinedField && combinedField.includes(' - ')) {
      const parts = combinedField.split(' - ');
      licenseType = parts[0].trim();
      product = parts[1].trim();
    } else {
      licenseType = combinedField;
      product = node.product || node.productId || node.productName;
    }
    return { product, licenseType };
  };

  const extractFilterOptions = (hierarchyData, tableData) => {
    const products = new Set();
    const licenseTypes = new Set();
    const ownerRoles = new Set();
    
    const processNode = (node) => {
      let nodeProduct = null;
      let nodeLicenseType = null;
      if (node.licenseTypeId && node.licenseTypeId.includes(' - ')) {
        const parts = node.licenseTypeId.split(' - ');
        nodeLicenseType = parts[0].trim();
        nodeProduct = parts[1].trim();
      } else if (node.licenseType && node.licenseType.includes(' - ')) {
        const parts = node.licenseType.split(' - ');
        nodeLicenseType = parts[0].trim();
        nodeProduct = parts[1].trim();
      } else {
        nodeLicenseType = node.licenseTypeId || node.licenseType;
        nodeProduct = node.product || node.productId || node.productName;
      }
      if (nodeProduct && nodeProduct !== "N/A" && nodeProduct !== "") products.add(nodeProduct);
      if (nodeLicenseType && nodeLicenseType !== "N/A" && nodeLicenseType !== "") licenseTypes.add(nodeLicenseType);
      if (node.ownerRole && node.ownerRole !== "N/A" && node.ownerRole !== "") ownerRoles.add(node.ownerRole);
      if (node.children && node.children.length > 0) node.children.forEach(processNode);
    };
    
    if (hierarchyData && Array.isArray(hierarchyData)) hierarchyData.forEach(processNode);
    if (tableData && Array.isArray(tableData)) tableData.forEach(processNode);
    
    setAvailableProducts(Array.from(products).sort());
    setAvailableLicenseTypes(Array.from(licenseTypes).sort());
    setAvailableOwnerRoles(Array.from(ownerRoles).sort());
  };

  useEffect(() => {
    const fetchHierarchy = async () => {
      try {
        setLoading(true);
        const params = selectedProduct ? { productId: selectedProduct._id } : {};
        const response = await API.get("/api/license/tabular-hierarchy", { params });
        const hierarchyData = response.data.hierarchy || [];
        const tableData = response.data.tableView || [];
        setHierarchyData(hierarchyData);
        setTableViewData(tableData);
        extractFilterOptions(hierarchyData, tableData);
      } catch (err) {
        setError("Failed to fetch hierarchy data");
        console.error("Error fetching hierarchy:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchHierarchy();
  }, [selectedProduct]);

  // Build a quick map of licenseId → { ownerRole, ownerName } for parent lookup
  const licenseRoleMap = useMemo(() => {
    const map = {};
    tableViewData.forEach(node => {
      if (node._id) map[String(node._id)] = {
        ownerRole: node.ownerRole,
        ownerName: node.owner,
      };
    });
    return map;
  }, [tableViewData]);

  const getFilteredTableViewData = () => {
    let data = tableViewData.filter(node => {
      const { product: nodeProduct, licenseType: nodeLicenseType } = parseLicenseTypeAndProduct(node);
      if (searchQuery) {
        const lowerQuery = searchQuery.toLowerCase();
        const matchesNode =
          (nodeProduct?.toLowerCase() || "").includes(lowerQuery) ||
          (nodeLicenseType?.toLowerCase() || "").includes(lowerQuery) ||
          (node.owner?.toLowerCase() || "").includes(lowerQuery) ||
          (node.ownerRole?.toLowerCase() || "").includes(lowerQuery) ||
          (node.status?.toLowerCase() || "").includes(lowerQuery) ||
          (node._id?.toLowerCase() || "").includes(lowerQuery) ||
          (node.totalUnits?.toString() || "").includes(lowerQuery) ||
          (node.allocatedUnits?.toString() || "").includes(lowerQuery) ||
          (node.remainingUnits?.toString() || "").includes(lowerQuery);
        if (!matchesNode) return false;
      }
      if (statusFilter !== "all" && node.status !== statusFilter) return false;
      if (productFilter !== "all" && nodeProduct !== productFilter) return false;
      if (licenseTypeFilter !== "all" && nodeLicenseType !== licenseTypeFilter) return false;
      if (ownerRoleFilter !== "all" && node.ownerRole !== ownerRoleFilter) return false;

      // Partner → Customer filter
      if (partnerCustomerOnly) {
        if (node.ownerRole !== "customer") return false;
        
        const parentId = node.parentLicenseId?._id 
          ? String(node.parentLicenseId._id) 
          : String(node.parentLicenseId);
          
        const parentInfo = licenseRoleMap[parentId];
        const parentRole = parentInfo?.ownerRole;
        
        if (!["distributor", "channel_partner"].includes(parentRole)) return false;
      }

      return true;
    });

    if (sortConfig.key) {
      data = [...data].sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];
        if (aVal == null) aVal = '';
        if (bVal == null) bVal = '';
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return data;
  };

  const filteredData = getFilteredTableViewData();

  const { 
    currentItems, currentPage, setCurrentPage, totalPages,
    indexOfFirstItem, indexOfLastItem, totalItems,
    itemsPerPage, setItemsPerPage, resetPage 
  } = usePagination(filteredData, 10);

  useEffect(() => {
    resetPage();
  }, [searchQuery, statusFilter, productFilter, licenseTypeFilter, ownerRoleFilter, sortConfig]);

  const resetFilters = () => {
    setStatusFilter("all");
    setProductFilter("all");
    setLicenseTypeFilter("all");
    setOwnerRoleFilter("all");
    setSearchQuery("");
    setPartnerCustomerOnly(false);
    resetPage();
  };

  const isAnyFilterActive = () =>
    statusFilter !== "all" || productFilter !== "all" ||
    licenseTypeFilter !== "all" || ownerRoleFilter !== "all" || 
    searchQuery !== "" || partnerCustomerOnly;

  const toggleNode = (nodeId) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(nodeId)) newExpanded.delete(nodeId);
    else newExpanded.add(nodeId);
    setExpandedNodes(newExpanded);
  };

  const getNodeIcon = (ownerRole) => {
    switch (ownerRole?.toLowerCase()) {
      case "company":        return <Building2 className="w-4 h-4" />;
      case "distributor":    return <Truck className="w-4 h-4" />;
      case "channel_partner":return <Store className="w-4 h-4" />;
      case "customer":       return <UsersIcon className="w-4 h-4" />;
      default:               return <UserIcon className="w-4 h-4" />;
    }
  };

  const getNodeColor = (ownerRole) => {
    switch (ownerRole?.toLowerCase()) {
      case "company":        return { bg: T.skyBg,     color: T.blue,   border: T.border    };
      case "distributor":    return { bg: T.purpleSoft, color: T.purple, border: "#C4B5FD"  };
      case "channel_partner":return { bg: T.greenSoft,  color: T.green,  border: "#A7F3D0"  };
      case "customer":       return { bg: T.amberSoft,  color: T.amber,  border: "#FDE68A"  };
      default:               return { bg: T.offWhite,   color: T.textMid,border: T.border   };
    }
  };

  const getStatusColor = (status) => {
    switch(status?.toLowerCase()) {
      case "active":    return { bg: T.greenSoft,  color: T.green,  border: "#A7F3D0" };
      case "inactive":  return { bg: T.offWhite,   color: T.textMid,border: T.border  };
      case "upgraded":  return { bg: T.skyBg,      color: T.blue,   border: T.border  };
      case "suspended": return { bg: T.redSoft,    color: T.red,    border: "#FECACA" };
      case "expired":   return { bg: T.orangeSoft, color: T.orange, border: "#FED7AA" };
      default:          return { bg: T.offWhite,   color: T.textMid,border: T.border  };
    }
  };

  const getUtilizationColor = (utilization) => {
    if (utilization >= 90) return T.red;
    if (utilization >= 70) return T.orange;
    if (utilization >= 50) return T.amber;
    return T.green;
  };

  const filterHierarchyNodes = (node) => {
    const { product: nodeProduct, licenseType: nodeLicenseType } = parseLicenseTypeAndProduct(node);
    if (searchQuery) {
      const lowerQuery = searchQuery.toLowerCase();
      const matchesNode =
        (nodeProduct?.toLowerCase() || "").includes(lowerQuery) ||
        (nodeLicenseType?.toLowerCase() || "").includes(lowerQuery) ||
        (node.owner?.toLowerCase() || "").includes(lowerQuery) ||
        (node.ownerRole?.toLowerCase() || "").includes(lowerQuery) ||
        (node.status?.toLowerCase() || "").includes(lowerQuery) ||
        (node._id?.toLowerCase() || "").includes(lowerQuery);
      if (!matchesNode) return false;
    }
    if (statusFilter !== "all" && node.status !== statusFilter) return false;
    if (productFilter !== "all" && nodeProduct !== productFilter) return false;
    if (licenseTypeFilter !== "all" && nodeLicenseType !== licenseTypeFilter) return false;
    if (ownerRoleFilter !== "all" && node.ownerRole !== ownerRoleFilter) return false;
    return true;
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const getSortIcon = (columnKey) => {
    if (sortConfig.key !== columnKey) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortConfig.direction === 'asc'
      ? <ArrowUp className="w-3 h-3" />
      : <ArrowDown className="w-3 h-3" />;
  };

  const handleStatusFilterClick = (status) => {
    setStatusFilter(statusFilter === status ? 'all' : status);
  };

  // ============================================================
  // HIERARCHY NODE RENDERER
  // ============================================================
  const renderHierarchyNode = (node, depth = 0) => {
    if (!filterHierarchyNodes(node)) return null;

    const isExpanded = expandedNodes.has(node._id);
    const hasChildren = node.children && node.children.length > 0;
    const utilization = node.totalUnits > 0
      ? Math.round((node.allocatedUnits / node.totalUnits) * 100)
      : 0;
    const isOverLimit = node.remainingUnits < 0;
    const { product, licenseType } = parseLicenseTypeAndProduct(node);
    const owner = node.owner || "N/A";
    const ownerRole = node.ownerRole || "N/A";
    const nodeColors = getNodeColor(ownerRole);
    const statusColors = getStatusColor(node.status);

    return (
      <div key={node._id} className="mb-3">
        {/* Hierarchy cards keep subtle Card3D tilt — they're small enough */}
        <Card3D
          delay={depth * 50}
          className="overflow-hidden"
          style={{ marginLeft: depth * 24 }}
        >
          <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: nodeColors.color }} />
          <div className="p-5">
            <div className="flex items-start gap-4">
              {/* Expand/Collapse */}
              <button
                onClick={() => hasChildren && toggleNode(node._id)}
                className="shrink-0 mt-1 p-1 rounded-lg hover:bg-opacity-20 transition-colors"
                style={{ background: hasChildren ? nodeColors.bg : 'transparent' }}
              >
                {hasChildren ? (
                  isExpanded
                    ? <ChevronDown className="w-5 h-5" style={{ color: nodeColors.color }} />
                    : <ChevronRight className="w-5 h-5" style={{ color: nodeColors.color }} />
                ) : (
                  <div className="w-5" />
                )}
              </button>

              {/* Node Icon */}
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: nodeColors.bg, border: `1px solid ${nodeColors.border}` }}
              >
                {getNodeIcon(ownerRole)}
              </div>

              {/* Node Info */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <div className="font-bold text-lg" style={{ color: T.textDark }}>
                        {capitalizeFirst(owner)}
                      </div>
                      <Pill bg={nodeColors.bg} color={nodeColors.color} border={nodeColors.border}>
                        {ownerRole === 'channel_partner' ? 'Channel Partner' : capitalizeFirst(ownerRole)}
                      </Pill>
                      {isOverLimit && (
                        <Pill bg={T.redSoft} color={T.red} border="#FECACA">
                          <AlertCircle className="w-3 h-3" />
                          Over Limit
                        </Pill>
                      )}
                    </div>
                    <div className="text-sm mb-1" style={{ color: T.textMid }}>
                      <span className="font-medium">Product:</span> {capitalizeFirst(product || "N/A")}
                    </div>
                    <div className="text-sm mb-1" style={{ color: T.textMid }}>
                      <span className="font-medium">License Type:</span> {capitalizeFirst(licenseType || "N/A")}
                    </div>
                    <div className="text-sm" style={{ color: T.textLight }}>
                      Level: {depth} • ID: {node._id?.substring(0, 8) || ""}...
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-2">
                    <div className="flex flex-wrap gap-2">
                      <Pill bg={statusColors.bg} color={statusColors.color} border={statusColors.border}>
                        {node.status}
                      </Pill>
                      {depth > 0 && (
                        <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                          Level {depth}
                        </Pill>
                      )}
                    </div>
                  </div>
                </div>

                {/* License Stats */}
                <div className="grid grid-cols-4 gap-3 mb-4">
                  {[
                    { label: "Total",     val: node.totalUnits,     bg: T.skyBg,                          color: T.textDark },
                    { label: "Allocated", val: node.allocatedUnits, bg: T.purpleSoft,                     color: T.purple   },
                    { label: "Remaining", val: node.remainingUnits, bg: isOverLimit ? T.redSoft : T.greenSoft, color: isOverLimit ? T.red : T.green },
                    { label: "Usage",     val: `${utilization}%`,   bg: T.amberSoft,                      color: getUtilizationColor(utilization) },
                  ].map(({ label, val, bg, color }) => (
                    <div key={label} className="p-3 rounded-xl text-center" style={{ background: bg }}>
                      <div className="text-xs mb-1" style={{ color: T.textLight }}>{label}</div>
                      <div className="text-sm font-bold" style={{ color }}>
                        {typeof val === 'number' ? val?.toLocaleString() : val || 0}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Utilization Bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: T.offWhite }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(utilization, 100)}%`, background: getUtilizationColor(utilization) }}
                    />
                  </div>
                  <span className="text-sm font-bold w-16 text-right" style={{ color: getUtilizationColor(utilization) }}>
                    {utilization}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card3D>

        {hasChildren && isExpanded && (
          <div className="mt-3">
            {node.children.map((child) => renderHierarchyNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  // ============================================================
  // TABLE VIEW
  // ============================================================
  const renderTableView = () => (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl" style={{ border: `1px solid ${T.border}` }}>
        <Table style={{ tableLayout: "fixed", minWidth: 900 }}>
          <TableHeader style={{ background: T.offWhite }}>
            <TableRow>
              {[
                { label: "Product",      key: "product",        width: "13%" },
                { label: "License Type", key: "licenseTypeId",  width: "13%" },
                { label: "Customer",     key: "owner",          width: "12%" },
                ...(partnerCustomerOnly ? [{ label: "Allocated By", key: null, width: "14%" }] : [
                  { label: "Role",       key: "ownerRole",      width: "14%" },
                ]),
                { label: "Total",        key: "totalUnits",     width: "7%"  },
                { label: "Allocated",    key: "allocatedUnits", width: "8%"  },
                { label: "Remaining",    key: "remainingUnits", width: "9%"  },
                { label: "Status",       key: "status",         width: "9%"  },
                { label: "Utilization",  key: null,             width: "11%" },
              ].map((col) => (
                <TableHead
                  key={col.label}
                  className={col.key ? "cursor-pointer hover:bg-opacity-50 transition-colors" : ""}
                  onClick={col.key ? () => handleSort(col.key) : undefined}
                  style={{ background: T.offWhite, width: col.width }}
                >
                  <div className="flex items-center gap-2 font-semibold" style={{ color: T.textDark }}>
                    {col.label === "Utilization" && <BarChart3 className="w-4 h-4" />}
                    {col.label}
                    {col.key && getSortIcon(col.key)}
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentItems.map((node, index) => {
              const { product, licenseType } = parseLicenseTypeAndProduct(node);
              const utilization = node.totalUnits > 0
                ? Math.round((node.allocatedUnits / node.totalUnits) * 100)
                : 0;
              const owner = node.owner || "N/A";
              const ownerRole = node.ownerRole || "N/A";
              const isOverLimit = (node.remainingUnits || 0) < 0;
              const nodeColors = getNodeColor(ownerRole);
              const statusColors = getStatusColor(node.status);

              return (
                <TableRow
                  key={node._id || index}
                  className="transition-colors"
                  style={{
                    borderBottom: `1px solid ${T.border}`,
                    transform: "none",        // ← prevent any inherited 3D tilt
                    background: index % 2 === 0 ? T.white : T.offWhite,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = T.skyBg;
                    e.currentTarget.style.transform = "none";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = index % 2 === 0 ? T.white : T.offWhite;
                    e.currentTarget.style.transform = "none";
                  }}
                >
                  {/* Product */}
                  <TableCell style={{ overflow: "hidden" }}>
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 shrink-0" style={{ color: T.textLight }} />
                      <Pill bg={T.skyBg} color={T.blue} border={T.border}>
                        {capitalizeFirst(product || "N/A")}
                      </Pill>
                    </div>
                  </TableCell>

                  {/* License Type */}
                  <TableCell style={{ overflow: "hidden" }}>
                    <Pill bg={T.purpleSoft} color={T.purple} border="#C4B5FD">
                      {capitalizeFirst(licenseType || "N/A")}
                    </Pill>
                  </TableCell>

                  {/* Owner */}
                  <TableCell
                    className="font-semibold"
                    style={{ color: T.textDark, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {capitalizeFirst(owner)}
                  </TableCell>

                  {/* Role OR Allocated By */}
                  {partnerCustomerOnly ? (() => {
                    const parentId = node.parentLicenseId?._id
                      ? String(node.parentLicenseId._id)
                      : String(node.parentLicenseId);
                    const parentInfo = licenseRoleMap[parentId];
                    const allocatorRole = parentInfo?.ownerRole;
                    const allocatorName = parentInfo?.ownerName || "Unknown";
                    const allocatorColors = getNodeColor(allocatorRole);
                    return (
                      <TableCell style={{ overflow: "hidden" }}>
                        <div className="flex flex-col" style={{ gap: "2px" }}>
                          <span className="font-semibold text-sm leading-tight" style={{ color: T.textDark }}>
                            {capitalizeFirst(allocatorName)}
                          </span>
                          <span
                            style={{
                              color: allocatorColors.color,
                              background: allocatorColors.bg,
                              border: `1px solid ${allocatorColors.border}`,
                              borderRadius: "4px",
                              padding: "1px 6px",
                              fontSize: "11px",
                              fontWeight: 600,
                              display: "inline-block",
                              lineHeight: "1.4",
                              width: "fit-content",
                            }}
                          >
                            {allocatorRole === 'channel_partner' ? 'Channel Partner' : capitalizeFirst(allocatorRole || "Unknown")}
                          </span>
                        </div>
                      </TableCell>
                    );
                  })() : (
                    <TableCell style={{ overflow: "hidden" }}>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: nodeColors.bg, border: `1px solid ${nodeColors.border}` }}
                        >
                          {getNodeIcon(ownerRole)}
                        </div>
                        <Pill bg={nodeColors.bg} color={nodeColors.color} border={nodeColors.border}>
                          {ownerRole === 'channel_partner' ? 'Channel Partner' : capitalizeFirst(ownerRole)}
                        </Pill>
                      </div>
                    </TableCell>
                  )}

                  {/* Total */}
                  <TableCell className="font-semibold" style={{ color: T.textDark }}>
                    {node.totalUnits?.toLocaleString() || 0}
                  </TableCell>

                  {/* Allocated */}
                  <TableCell className="font-semibold" style={{ color: T.purple }}>
                    {node.allocatedUnits?.toLocaleString() || 0}
                  </TableCell>

                  {/* Remaining */}
                  <TableCell className="font-semibold" style={{ color: isOverLimit ? T.red : T.green }}>
                    <div className="flex items-center gap-1">
                      {isOverLimit
                        ? <TrendingDown className="w-4 h-4" />
                        : <TrendingUp className="w-4 h-4" />
                      }
                      {node.remainingUnits?.toLocaleString() || 0}
                    </div>
                  </TableCell>

                  {/* Status */}
                  <TableCell>
                    <Pill bg={statusColors.bg} color={statusColors.color} border={statusColors.border}>
                      {node.status || "N/A"}
                    </Pill>
                  </TableCell>

                  {/* Utilization */}
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: T.border }}>
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.min(utilization, 100)}%`, background: getUtilizationColor(utilization) }}
                        />
                      </div>
                      <span className="text-xs font-semibold w-9 text-right shrink-0" style={{ color: getUtilizationColor(utilization) }}>
                        {utilization}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {filteredData.length === 0 && (
          <div className="text-center py-12" style={{ background: T.offWhite }}>
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: T.skyBg }}>
              <Search className="w-8 h-8" style={{ color: T.textLight }} />
            </div>
            <div className="font-medium mb-1" style={{ color: T.textDark }}>No licenses found</div>
            <div className="text-sm" style={{ color: T.textMid }}>Try adjusting your filters or search query</div>
          </div>
        )}
      </div>

      {filteredData.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          startIndex={indexOfFirstItem}
          endIndex={indexOfLastItem}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={setItemsPerPage}
          pageSizeOptions={[5, 10, 20, 50, 100]}
        />
      )}
    </div>
  );

  // ============================================================
  // LOADING STATE
  // ============================================================
  if (loading) {
    return (
      <div className="space-y-6" style={{ background: T.offWhite, minHeight: "100vh", padding: "1.5rem" }}>
        <FlatCard className="p-12">
          <div className="flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: T.skyBg }}>
              <Layers className="w-8 h-8 animate-pulse" style={{ color: T.blue }} />
            </div>
            <p className="text-lg font-medium" style={{ color: T.textMid }}>Loading hierarchy...</p>
          </div>
        </FlatCard>
      </div>
    );
  }

  // ============================================================
  // ERROR STATE
  // ============================================================
  if (error) {
    return (
      <div className="space-y-6" style={{ background: T.offWhite, minHeight: "100vh", padding: "1.5rem" }}>
        <FlatCard className="p-12">
          <div className="flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: T.redSoft }}>
              <AlertCircle className="w-8 h-8" style={{ color: T.red }} />
            </div>
            <div className="text-lg font-medium mb-4" style={{ color: T.red }}>{error}</div>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105"
              style={{ background: T.blue, color: T.white }}
            >
              Try Again
            </button>
          </div>
        </FlatCard>
      </div>
    );
  }

  // ============================================================
  // MAIN RENDER
  // ============================================================
  return (
    <div className="space-y-6" style={{ background: T.offWhite, minHeight: "100vh", padding: "1.5rem" }}>
      <ActiveProductFilter />

      {/* ── Header ── */}
      <div
        className="rounded-2xl p-6"
        style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`, boxShadow: T.shadowLg }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>License Hierarchy</h1>
            <p className="mt-1 text-sm" style={{ color: T.textLight }}>
              Complete view of your license distribution structure
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Bell — company only */}
            {isCompany && (
              <AlertBell onNavigateToHierarchy={handleAlertNavigate} />
            )}
            {isDistributor && (
              <AlertBell userRole="distributor" onNavigateToHierarchy={handleAlertNavigate} />
            )}

            <div className="flex gap-2 p-1 rounded-xl" style={{ background: "rgba(255,255,255,0.12)", backdropFilter: "blur(8px)" }}>
              {[
                { mode: "hierarchy", icon: <GitBranch className="w-4 h-4" />, label: "Hierarchy" },
                { mode: "table",     icon: <TableIcon className="w-4 h-4" />,  label: "Table"     },
              ].map(({ mode, icon, label }) => (
                <button
                  key={mode}
                  onClick={() => { setViewMode(mode); setPartnerCustomerOnly(false); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: viewMode === mode && !partnerCustomerOnly ? "rgba(255,255,255,0.2)" : "transparent",
                    color: T.white,
                    border: viewMode === mode && !partnerCustomerOnly ? "1px solid rgba(255,255,255,0.3)" : "1px solid transparent",
                  }}
                >
                  {icon}
                  {label}
                </button>
              ))}

              
            </div>
          </div>
        </div>
      </div>

      {/* ── Search & Filters — FlatCard (no tilt) ── */}
      <FlatCard className="overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.indigo }} />
        <div className="p-6 space-y-6">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" style={{ color: T.textLight }} />
            <Input
              placeholder="Search by owner, role, product, license type, status, or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-12 text-base rounded-xl"
              style={{ border: `2px solid ${T.border}` }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 hover:opacity-70"
                style={{ color: T.textLight }}
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Filter header */}
          <div className="flex items-center justify-between pb-4" style={{ borderBottom: `1px solid ${T.border}` }}>
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="w-5 h-5" style={{ color: T.indigo }} />
              <span className="text-base font-semibold" style={{ color: T.textDark }}>Filters</span>
              {isAnyFilterActive() && (
                <Pill bg={T.skyBg} color={T.blue} border={T.border}>
                  {[searchQuery && 1, statusFilter !== "all" && 1, productFilter !== "all" && 1,
                    licenseTypeFilter !== "all" && 1, ownerRoleFilter !== "all" && 1].filter(Boolean).length} Active
                </Pill>
              )}
            </div>
            {isAnyFilterActive() && (
              <button
                onClick={resetFilters}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors"
                style={{ background: T.offWhite, color: T.textMid }}
              >
                <X className="w-4 h-4" />
                Clear All
              </button>
            )}
          </div>

          {/* Filter dropdowns */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Status */}
            <div className="space-y-2">
              <Label className="text-sm font-medium" style={{ color: T.textDark }}>Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-11 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {availableStatuses.map((status) => {
                    const colors = getStatusColor(status);
                    return (
                      <SelectItem key={status} value={status}>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ background: colors.color }} />
                          {capitalizeFirst(status)}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Product */}
            <div className="space-y-2">
              <Label className="text-sm font-medium" style={{ color: T.textDark }}>Product</Label>
              <Select value={productFilter} onValueChange={setProductFilter}>
                <SelectTrigger className="h-11 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="All Products" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Products</SelectItem>
                  {availableProducts.map((product) => (
                    <SelectItem key={product} value={product}>
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4" style={{ color: T.textLight }} />
                        {capitalizeFirst(product)}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* License Type */}
            <div className="space-y-2">
              <Label className="text-sm font-medium" style={{ color: T.textDark }}>License Type</Label>
              <Select value={licenseTypeFilter} onValueChange={setLicenseTypeFilter}>
                <SelectTrigger className="h-11 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="All License Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All License Types</SelectItem>
                  {availableLicenseTypes.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Owner Role */}
            <div className="space-y-2">
              <Label className="text-sm font-medium" style={{ color: T.textDark }}>Owner Role</Label>
              <Select value={ownerRoleFilter} onValueChange={setOwnerRoleFilter}>
                <SelectTrigger className="h-11 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="All Roles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Roles</SelectItem>
                  {availableOwnerRoles.map((role) => {
                    const colors = getNodeColor(role);
                    return (
                      <SelectItem key={role} value={role}>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-6 h-6 rounded flex items-center justify-center"
                            style={{ background: colors.bg, border: `1px solid ${colors.border}` }}
                          >
                            {getNodeIcon(role)}
                          </div>
                          {role === 'channel_partner' ? 'Channel Partner' : capitalizeFirst(role)}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Active filter pills */}
          {isAnyFilterActive() && (
            <div className="flex flex-wrap gap-2 pt-4" style={{ borderTop: `1px solid ${T.border}` }}>
              {searchQuery && (
                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                  Search: &ldquo;{searchQuery}&rdquo;
                  <button onClick={() => setSearchQuery("")} className="ml-2 hover:opacity-70"><X className="w-3.5 h-3.5" /></button>
                </Pill>
              )}
              {statusFilter !== "all" && (
                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                  Status: {capitalizeFirst(statusFilter)}
                  <button onClick={() => setStatusFilter("all")} className="ml-2 hover:opacity-70"><X className="w-3.5 h-3.5" /></button>
                </Pill>
              )}
              {productFilter !== "all" && (
                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                  Product: {capitalizeFirst(productFilter)}
                  <button onClick={() => setProductFilter("all")} className="ml-2 hover:opacity-70"><X className="w-3.5 h-3.5" /></button>
                </Pill>
              )}
              {licenseTypeFilter !== "all" && (
                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                  Type: {licenseTypeFilter}
                  <button onClick={() => setLicenseTypeFilter("all")} className="ml-2 hover:opacity-70"><X className="w-3.5 h-3.5" /></button>
                </Pill>
              )}
              {ownerRoleFilter !== "all" && (
                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                  Role: {ownerRoleFilter === 'channel_partner' ? 'Channel Partner' : capitalizeFirst(ownerRoleFilter)}
                  <button onClick={() => setOwnerRoleFilter("all")} className="ml-2 hover:opacity-70"><X className="w-3.5 h-3.5" /></button>
                </Pill>
              )}
            </div>
          )}

          {/* Results count */}
          <div className="flex items-center gap-2 text-sm pt-2" style={{ color: T.textMid }}>
            <BarChart3 className="w-4 h-4" />
            {viewMode === "hierarchy"
              ? `Showing ${hierarchyData.filter(filterHierarchyNodes).length} nodes`
              : `Showing ${indexOfFirstItem + 1}–${Math.min(indexOfLastItem, filteredData.length)} of ${filteredData.length} licenses`
            }
          </div>
        </div>
      </FlatCard>

      {/* ── Summary Stats (table view only) — small cards keep Card3D tilt ── */}
      {viewMode === "table" && filteredData.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: "Total Licenses", value: filteredData.length,                                         icon: TableIcon,    color: T.blue,    bg: T.skyBg      },
              { label: "Active",         value: filteredData.filter(n => n.status === 'active').length,      icon: TrendingUp,   color: T.green,   bg: T.greenSoft  },
              { label: "Inactive",       value: filteredData.filter(n => n.status === 'inactive').length,    icon: TrendingDown, color: T.textMid, bg: T.offWhite   },
              { label: "Upgraded",       value: filteredData.filter(n => n.status === 'upgraded').length,    icon: TrendingUp,   color: T.blue,    bg: T.skyBg      },
              { label: "Expired",        value: filteredData.filter(n => n.status === 'expired').length,     icon: AlertCircle,  color: T.orange,  bg: T.orangeSoft },
            ].map((stat, idx) => (
              <Card3D key={stat.label} delay={idx * 50}>
                <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: stat.color }} />
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm mb-1" style={{ color: T.textLight }}>{stat.label}</div>
                      <div className="text-2xl font-bold" style={{ color: stat.color }}>{stat.value}</div>
                    </div>
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: stat.bg }}>
                      <stat.icon className="w-6 h-6" style={{ color: stat.color }} />
                    </div>
                  </div>
                </div>
              </Card3D>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Suspended",      value: filteredData.filter(n => n.status === 'suspended').length,   icon: AlertCircle, color: T.red,   bg: T.redSoft    },
              { label: "Total Units",    value: filteredData.reduce((s, n) => s + (n.totalUnits || 0), 0).toLocaleString(), icon: Package, color: T.purple, bg: T.purpleSoft },
              { label: "Allocated Units",value: filteredData.reduce((s, n) => s + (n.allocatedUnits || 0), 0).toLocaleString(), icon: UsersIcon, color: T.cyan, bg: T.cyanSoft },
              {
                label: "Avg Utilization",
                value: filteredData.length > 0
                  ? Math.round(filteredData.reduce((s, n) => {
                      const u = (n.totalUnits || 0) > 0 ? ((n.allocatedUnits || 0) / (n.totalUnits || 1)) * 100 : 0;
                      return s + u;
                    }, 0) / filteredData.length) + '%'
                  : '0%',
                icon: BarChart3, color: T.amber, bg: T.amberSoft,
              },
            ].map((stat, idx) => (
              <Card3D key={stat.label} delay={idx * 50 + 250}>
                <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: stat.color }} />
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm mb-1" style={{ color: T.textLight }}>{stat.label}</div>
                      <div className="text-2xl font-bold" style={{ color: stat.color }}>{stat.value}</div>
                    </div>
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: stat.bg }}>
                      <stat.icon className="w-6 h-6" style={{ color: stat.color }} />
                    </div>
                  </div>
                </div>
              </Card3D>
            ))}
          </div>
        </>
      )}

      {/* ── Main Content — FlatCard (no tilt on large container) ── */}
      <FlatCard className="overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.navy }} />

        {/* Tab header */}
        <div className="p-5" style={{ background: T.offWhite, borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <span className="text-xl font-bold" style={{ color: T.textDark }}>
              {viewMode === "hierarchy" ? "Hierarchy View" : "Table View"}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {availableStatuses.map((status) => {
                const colors = getStatusColor(status);
                return (
                  <Pill
                    key={status}
                    bg={statusFilter === status ? colors.bg : T.offWhite}
                    color={statusFilter === status ? colors.color : T.textMid}
                    border={statusFilter === status ? colors.border : T.border}
                    onClick={() => handleStatusFilterClick(status)}
                  >
                    <div className="w-3 h-3 rounded-full" style={{ background: colors.color }} />
                    {capitalizeFirst(status)}
                  </Pill>
                );
              })}
            </div>
          </div>
        </div>

        {/* Partner → Customer active banner */}
        {partnerCustomerOnly && (
          <div
            className="flex items-center gap-3 px-6 py-3"
            style={{ background: T.amberSoft, borderBottom: `1px solid #FDE68A` }}
          >
            <span className="text-sm font-semibold" style={{ color: T.amber }}>
              Partner → Customer Filter Active
            </span>
            <span className="text-sm" style={{ color: "#92400e" }}>
              — Showing {filteredData.length} license{filteredData.length !== 1 ? "s" : ""} allocated by Distributors / Channel Partners to Customers
            </span>
            <button
              onClick={() => setPartnerCustomerOnly(false)}
              className="ml-auto flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-lg"
              style={{ background: T.amber, color: T.white }}
            >
              <X className="w-3 h-3" /> Clear
            </button>
          </div>
        )}

        <div className="p-6">
          {viewMode === "hierarchy" ? (
            hierarchyData.filter(filterHierarchyNodes).length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: T.skyBg }}>
                  <Search className="w-8 h-8" style={{ color: T.textLight }} />
                </div>
                <div className="font-medium mb-1" style={{ color: T.textDark }}>No hierarchy data found</div>
                <div className="text-sm" style={{ color: T.textMid }}>Try adjusting your filters or search query</div>
              </div>
            ) : (
              <div className="space-y-3">
                {hierarchyData.map((node) => renderHierarchyNode(node))}
              </div>
            )
          ) : (
            renderTableView()
          )}
        </div>
      </FlatCard>
    </div>
  );
};

export default HierarchyView;