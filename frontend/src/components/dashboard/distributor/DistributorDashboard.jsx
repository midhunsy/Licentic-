import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Users, 
  Package, 
  TrendingUp, 
  UserCheck, 
  ArrowUpRight, 
  ArrowDownRight, 
  Activity, 
  Award, 
  Download, 
  X,
  Calendar,
  ChevronDown,
  FileText,
  Building2,
  Mail,
  ShoppingBag,
  ChevronRight,
  Target,
  Home
} from "lucide-react";
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  PieChart, 
  Pie, 
  Cell, 
  AreaChart, 
  Area,
  ComposedChart,
  Line 
} from "recharts";
import API from "@/api/axiosInstance";
import jsPDF from 'jspdf';
import domtoimage from 'dom-to-image-more';


// ============================================================
// THEME PALETTE (matching Company Dashboard)
// ============================================================
const T = {
  navy:      "#1B3A5C",
  navyLight: "#234B73",
  blue:      "#0EA5E9",
  blueDark:  "#0284C7",
  cyan:      "#22D3EE",
  cyanSoft:  "#A5F3FC",
  skyBg:     "#E8F4FA",
  white:     "#FFFFFF",
  offWhite:  "#F0F7FB",
  textDark:  "#0F2A44",
  textMid:   "#4B6A8A",
  textLight: "#8BAAC4",
  border:    "#D0E3F0",
  shadow:    "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:  "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

// ============================================================
// DATE RANGE PICKER (matching CompanyOverview)
// ============================================================
const DateRangePicker = ({ startDate, endDate, onDateChange, onClose, onClearFilter }) => {
  const [localStartDate, setLocalStartDate] = useState(startDate || '');
  const [localEndDate, setLocalEndDate] = useState(endDate || '');

  const handleApply = () => {
    if (localStartDate && localEndDate) {
      onDateChange(localStartDate, localEndDate);
      onClose();
    }
  };

  const handleClear = () => {
    onClearFilter();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-md rounded-2xl" style={{ background: T.white, boxShadow: T.shadowLg }}>
        {/* Header */}
        <div className="flex items-center justify-between p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
          <h3 className="flex items-center gap-2 text-lg font-bold" style={{ color: T.navy }}>
            <Calendar className="h-5 w-5" style={{ color: T.blue }} />
            Select Date Range
          </h3>
          <button onClick={onClose} className="rounded-xl p-2 transition-colors hover:bg-[#E8F4FA]">
            <X className="h-5 w-5" style={{ color: T.textMid }} />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" style={{ color: T.textDark }}>Start Date</label>
            <input
              type="date"
              value={localStartDate}
              onChange={(e) => setLocalStartDate(e.target.value)}
              max={localEndDate || new Date().toISOString().split('T')[0]}
              className="w-full rounded-xl px-4 py-3 text-sm transition-all focus:outline-none"
              style={{ border: `2px solid ${T.border}`, color: T.textDark, background: T.offWhite }}
              onFocus={(e) => e.target.style.borderColor = T.blue}
              onBlur={(e) => e.target.style.borderColor = T.border}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" style={{ color: T.textDark }}>End Date</label>
            <input
              type="date"
              value={localEndDate}
              onChange={(e) => setLocalEndDate(e.target.value)}
              min={localStartDate}
              max={new Date().toISOString().split('T')[0]}
              className="w-full rounded-xl px-4 py-3 text-sm transition-all focus:outline-none"
              style={{ border: `2px solid ${T.border}`, color: T.textDark, background: T.offWhite }}
              onFocus={(e) => e.target.style.borderColor = T.blue}
              onBlur={(e) => e.target.style.borderColor = T.border}
            />
          </div>

          {localStartDate && localEndDate && (
            <div className="rounded-xl p-4" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
              <p className="text-sm" style={{ color: T.navy }}>
                <span className="font-bold">Selected Range:</span><br />
                {new Date(localStartDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - {new Date(localEndDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-6" style={{ borderTop: `1px solid ${T.border}` }}>
          <button onClick={handleClear} className="rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[#E8F4FA]" style={{ color: T.textMid }}>
            Clear Filter
          </button>
          <div className="flex gap-3">
            <button onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm transition-colors hover:bg-[#E8F4FA]" style={{ color: T.textMid }}>
              Cancel
            </button>
            <button
              onClick={handleApply}
              disabled={!localStartDate || !localEndDate}
              className="rounded-xl px-6 py-2.5 text-sm font-bold text-white transition-all"
              style={{
                background: localStartDate && localEndDate ? T.blue : T.border,
                color: localStartDate && localEndDate ? T.white : T.textLight,
                boxShadow: localStartDate && localEndDate ? "0 4px 14px rgba(14,165,233,0.4)" : "none",
                cursor: localStartDate && localEndDate ? "pointer" : "not-allowed",
              }}
            >
              Apply Filter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// EXPORT MENU (matching CompanyOverview)
// ============================================================
const ExportMenu = ({ onExport }) => (
  <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl p-2" style={{ background: T.white, boxShadow: T.shadowLg, border: `1px solid ${T.border}` }}>
    <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider" style={{ color: T.textLight }}>Export Format</div>
    {[
      { key: 'pdf', icon: FileText, color: "#ef4444", title: "PDF Report", desc: "Formatted document with charts" },
      { key: 'csv', icon: Package, color: T.blue, title: "CSV File", desc: "Comma-separated values" },
    ].map(({ key, icon: Icon, color, title, desc }) => (
      <button
        key={key}
        onClick={() => onExport(key)}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-all hover:bg-[#E8F4FA]"
      >
        <Icon className="h-5 w-5" style={{ color }} />
        <div>
          <div className="text-sm font-semibold" style={{ color: T.textDark }}>{title}</div>
          <div className="text-xs" style={{ color: T.textLight }}>{desc}</div>
        </div>
      </button>
    ))}
  </div>
);

// ============================================================
// SHARED 3D CARD WRAPPER
// ============================================================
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

// ============================================================
// ENHANCED STATS CARD
// ============================================================
const EnhancedStatsCard = ({ title, value, subtitle, icon: Icon, color, trend, trendValue, delay = 0 }) => {
  const palette = {
    blue:   { solid: T.blue, bg: T.skyBg, glow: "rgba(14,165,233,0.25)" },
    green:  { solid: "#10b981", bg: "#ecfdf5", glow: "rgba(16,185,129,0.25)" },
    cyan:   { solid: T.cyan, bg: "#ecfeff", glow: "rgba(34,211,238,0.25)" },
    orange: { solid: "#f59e0b", bg: "#fffbeb", glow: "rgba(245,158,11,0.25)" },
    purple: { solid: "#8b5cf6", bg: "#f5f3ff", glow: "rgba(139,92,246,0.25)" },
  };
  const p = palette[color] || palette.blue;
  const TrendIcon = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : Activity;
  const trendColor = trend === "up" ? "#10b981" : trend === "down" ? "#ef4444" : T.textLight;

  return (
    <Card3D delay={delay}>
      {/* Top accent bar */}
      <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: p.solid }} />
      <div className="relative p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="mb-1 text-sm font-semibold" style={{ color: T.textMid }}>{title}</p>
            <h2 className="mb-2 text-3xl font-extrabold" style={{ color: T.navy }}>{value}</h2>
            {subtitle && <p className="text-xs" style={{ color: T.textLight }}>{subtitle}</p>}
            {trendValue && (
              <div className="mt-3 flex items-center gap-1.5">
                <div className="flex items-center gap-1 rounded-full px-2.5 py-1" style={{ background: `${trendColor}15` }}>
                  <TrendIcon className="h-3.5 w-3.5" style={{ color: trendColor }} />
                  <span className="text-xs font-bold" style={{ color: trendColor }}>{trendValue}</span>
                </div>
              </div>
            )}
          </div>
          <div className="rounded-2xl p-3.5" style={{ background: p.bg, boxShadow: `0 4px 14px ${p.glow}` }}>
            <Icon className="h-6 w-6" style={{ color: p.solid }} />
          </div>
        </div>
      </div>
    </Card3D>
  );
};

// ============================================================
// CUSTOM TOOLTIP
// ============================================================
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-xl p-4" style={{ background: T.white, boxShadow: T.shadowLg, border: `1px solid ${T.border}` }}>
        <p className="mb-2 text-sm font-bold" style={{ color: T.navy }}>{label}</p>
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center gap-2 text-sm">
            <div className="h-3 w-3 rounded-full" style={{ backgroundColor: entry.color }} />
            <span style={{ color: T.textMid }}>{entry.name}:</span>
            <span className="font-bold" style={{ color: T.navy }}>{entry.value.toLocaleString()}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// ============================================================
// CUSTOM PIE CHART
// ============================================================
const CustomPieChart = ({ allocated, remaining }) => {
  const data = [
    { name: 'Allocated', value: allocated, color: T.blue },
    { name: 'Available', value: remaining, color: '#22c55e' }
  ];

  const total = allocated + remaining;
  const COLORS = [T.blue, '#22c55e'];

  return (
    <div className="flex flex-col items-center">
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
            outerRadius={85}
            innerRadius={55}
            paddingAngle={4}
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="mt-3 w-full rounded-xl p-4 text-center" style={{ background: T.skyBg }}>
        <p className="text-3xl font-bold" style={{ color: T.navy }}>{total}</p>
        <p className="mt-1 text-sm font-medium" style={{ color: T.textMid }}>Total License Pool</p>
      </div>
    </div>
  );
};

// ============================================================
// TOP PERFORMERS CARD
// ============================================================
const TopPerformersCard = ({ data }) => {
  const topPerformers = [...data].sort((a, b) => b.utilization - a.utilization).slice(0, 5);
  
  const getMedalColor = (index) => {
    switch(index) {
      case 0: return 'from-yellow-400 to-yellow-600';
      case 1: return 'from-slate-300 to-slate-500';
      case 2: return 'from-orange-400 to-orange-600';
      default: return 'from-blue-400 to-blue-600';
    }
  };

  return (
    <Card3D>
      <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
      <div className="p-6">
        <h3 className="mb-1 flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
          <Award className="h-5 w-5 text-yellow-500" />
          Top Performers
        </h3>
        <p className="mb-4 text-sm" style={{ color: T.textMid }}>Highest utilization partners</p>
        <div className="space-y-3">
          {topPerformers.map((partner, index) => (
            <div 
              key={index} 
              className="group flex items-center gap-3 rounded-xl p-3.5 transition-all duration-300"
              style={{ 
                background: `linear-gradient(90deg, ${T.skyBg} 0%, rgba(14,165,233,0.05) 100%)`,
                border: `1px solid ${T.border}`
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = "0 4px 12px rgba(14,165,233,0.15)";
                e.currentTarget.style.transform = "scale(1.02)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = "none";
                e.currentTarget.style.transform = "scale(1)";
              }}
            >
              <div 
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-white font-bold shadow-lg bg-gradient-to-br ${getMedalColor(index)}`}
              >
                {index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-bold" style={{ color: T.navy }}>{partner.user}</p>
                <p className="flex items-center gap-1 text-xs" style={{ color: T.textLight }}>
                  <Users className="h-3 w-3" />
                  {partner.customerCount} customers
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-emerald-600">{partner.utilization}%</p>
                <p className="text-xs" style={{ color: T.textLight }}>{partner.currentUsage}/{partner.allocated}</p>
              </div>
            </div>
          ))}
          {topPerformers.length === 0 && (
            <div className="py-8 text-center" style={{ color: T.textLight }}>
              <Award className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
              <p className="text-sm">No performance data available</p>
            </div>
          )}
        </div>
      </div>
    </Card3D>
  );
};

// ============================================================
// PRODUCT LICENSES CARD WITH TWO-LEVEL DRILL-DOWN
// ============================================================
const ProductLicensesCard = ({ products }) => {
  const [selectedProductName, setSelectedProductName] = useState(null);
  const [productBreakdown, setProductBreakdown] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);

  // Step 1: Show Product Breakdown Modal
  const handleProductClick = async (product) => {
    try {
      setLoadingDetails(true);
      setSelectedProductName(product.name);
      setShowProductModal(true);
      
      const res = await API.get(`/api/dashboard/distributor/product/${encodeURIComponent(product.name)}/details`);
      setProductBreakdown(res.data);
    } catch (err) {
      console.error('Failed to fetch product breakdown:', err);
      alert('Failed to load product details');
      setShowProductModal(false);
    } finally {
      setLoadingDetails(false);
    }
  };

  // Step 2: Show License Types Modal
  const handleProductItemClick = (product) => {
    setSelectedProduct(product);
    setShowProductModal(false);
    setShowLicenseModal(true);
  };

  const closeProductModal = () => {
    setShowProductModal(false);
    setSelectedProductName(null);
    setProductBreakdown(null);
  };

  const closeLicenseModal = () => {
    setShowLicenseModal(false);
    setSelectedProduct(null);
    // Reopen product modal
    setShowProductModal(true);
  };

  const closeAllModals = () => {
    setShowProductModal(false);
    setShowLicenseModal(false);
    setSelectedProductName(null);
    setProductBreakdown(null);
    setSelectedProduct(null);
  };

  return (
    <>
      <Card3D>
        <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
        <div className="p-6">
          <h3 className="mb-1 flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
            <Package className="h-5 w-5" style={{ color: T.blue }} />
            Product Licenses
          </h3>
          <p className="mb-4 text-sm" style={{ color: T.textMid }}>Click for detailed breakdown</p>
          <div className="space-y-3">
            {products && products.length > 0 ? (
              products.map((product, index) => (
                <div 
                  key={index}
                  onClick={() => handleProductClick(product)}
                  className="cursor-pointer rounded-xl p-4 transition-all hover:shadow-lg"
                  style={{ 
                    background: `linear-gradient(135deg, ${T.skyBg} 0%, rgba(139,92,246,0.05) 100%)`,
                    border: `1px solid ${T.border}`
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.boxShadow = "0 8px 20px rgba(14,165,233,0.2)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg shadow-md" style={{ background: `linear-gradient(135deg, ${T.blue}, #8b5cf6)` }}>
                        <Package className="h-4.5 w-4.5 text-white" />
                      </div>
                      <span className="text-sm font-bold" style={{ color: T.navy }}>{product.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-bold" style={{ color: T.blue }}>{product.remaining}</span>
                      <ChevronRight className="h-4 w-4" style={{ color: T.textLight }} />
                    </div>
                  </div>
                  <div className="mb-2 flex justify-between text-xs" style={{ color: T.textMid }}>
                    <span>Allocated: <span className="font-semibold">{product.allocated}</span></span>
                    <span>Total: <span className="font-semibold">{product.total}</span></span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                    <div 
                      className="h-2 rounded-full transition-all duration-700"
                      style={{ 
                        width: `${(product.allocated / product.total) * 100}%`,
                        background: `linear-gradient(90deg, ${T.blue}, #8b5cf6)`
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center" style={{ color: T.textLight }}>
                <Package className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
                <p className="text-sm">No product data available</p>
              </div>
            )}
          </div>
        </div>
      </Card3D>

      {/* LEVEL 1: Product Breakdown Modal */}
      {showProductModal && selectedProductName && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4" 
          style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}
          onClick={closeProductModal}
        >
          <div 
            className="w-full max-w-2xl rounded-2xl overflow-hidden"
            style={{ background: T.white, boxShadow: T.shadowLg }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6" style={{ background: T.white, borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `linear-gradient(135deg, ${T.blue}, #8b5cf6)` }}>
                    <Package className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold" style={{ color: T.navy }}>{selectedProductName}</h2>
                    <p className="text-sm" style={{ color: T.textMid }}>License Details & Breakdown</p>
                  </div>
                </div>
                <button 
                  onClick={closeProductModal}
                  className="rounded-xl p-2 transition-colors hover:bg-[#E8F4FA]"
                >
                  <X className="h-5 w-5" style={{ color: T.textMid }} />
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            {!loadingDetails && productBreakdown?.summary && (
              <div className="grid grid-cols-3 gap-4 p-6" style={{ background: T.skyBg, borderBottom: `1px solid ${T.border}` }}>
                <div className="rounded-xl p-4" style={{ background: "#E0F2FE", border: "1px solid #BAE6FD" }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: "#0369A1" }}>Total Units</p>
                  <p className="text-2xl font-bold" style={{ color: "#0C4A6E" }}>{productBreakdown.summary.totalUnits}</p>
                </div>
                <div className="rounded-xl p-4" style={{ background: "#DCFCE7", border: "1px solid #BBF7D0" }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: "#15803D" }}>Allocated</p>
                  <p className="text-2xl font-bold" style={{ color: "#14532D" }}>{productBreakdown.summary.allocated}</p>
                </div>
                <div className="rounded-xl p-4" style={{ background: "#FEF3C7", border: "1px solid #FDE68A" }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: "#A16207" }}>Available</p>
                  <p className="text-2xl font-bold" style={{ color: "#78350F" }}>{productBreakdown.summary.available}</p>
                </div>
              </div>
            )}

            {/* Product Items */}
            <div className="p-6 max-h-96 overflow-y-auto">
              {loadingDetails ? (
                <div className="flex items-center justify-center py-12">
                  <div className="h-12 w-12 animate-spin rounded-full border-4 border-transparent" style={{ borderTopColor: T.blue }} />
                </div>
              ) : productBreakdown?.products?.length > 0 ? (
                <div className="space-y-3">
                  {productBreakdown.products.map((product, idx) => (
                    <div 
                      key={idx}
                      onClick={() => handleProductItemClick(product)}
                      className="cursor-pointer rounded-xl p-4 transition-all hover:shadow-lg"
                      style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = "translateY(-2px)";
                        e.currentTarget.style.boxShadow = "0 8px 20px rgba(14,165,233,0.2)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = "translateY(0)";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `linear-gradient(135deg, ${T.blue}, #8b5cf6)` }}>
                            <Package className="h-4.5 w-4.5 text-white" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold" style={{ color: T.navy }}>{product.productName}</h4>
                            <p className="text-xs" style={{ color: T.textLight }}>Click to view details</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-bold" style={{ color: T.blue }}>{product.available}</span>
                          <ChevronRight className="h-4 w-4" style={{ color: T.textLight }} />
                        </div>
                      </div>
                      <div className="mb-2 flex justify-between text-xs" style={{ color: T.textMid }}>
                        <span>Allocated: <span className="font-semibold">{product.allocated}</span></span>
                        <span>Total: <span className="font-semibold">{product.totalUnits}</span></span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                        <div 
                          className="h-2 rounded-full transition-all duration-700"
                          style={{ 
                            width: `${(product.allocated / product.totalUnits) * 100}%`,
                            background: `linear-gradient(90deg, ${T.blue}, #8b5cf6)`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center">
                  <Package className="mx-auto mb-3 h-16 w-16" style={{ color: T.textLight }} />
                  <p className="font-medium" style={{ color: T.textMid }}>No product breakdown available</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 flex justify-end" style={{ borderTop: `1px solid ${T.border}` }}>
              <button 
                onClick={closeProductModal}
                className="rounded-xl px-6 py-2.5 font-semibold text-white transition-all"
                style={{ background: T.blue, boxShadow: "0 4px 14px rgba(14,165,233,0.4)" }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL 2: License Types Modal */}
      {showLicenseModal && selectedProduct && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4" 
          style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}
          onClick={closeLicenseModal}
        >
          <div 
            className="w-full max-w-2xl rounded-2xl overflow-hidden"
            style={{ background: T.white, boxShadow: T.shadowLg }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6" style={{ background: T.white, borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `linear-gradient(135deg, ${T.blue}, #8b5cf6)` }}>
                    <Package className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold" style={{ color: T.navy }}>{selectedProduct.productName}</h2>
                    <p className="text-sm" style={{ color: T.textMid }}>License Details & Breakdown</p>
                  </div>
                </div>
                <button 
                  onClick={closeLicenseModal}
                  className="rounded-xl p-2 transition-colors hover:bg-[#E8F4FA]"
                >
                  <X className="h-5 w-5" style={{ color: T.textMid }} />
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-3 gap-4 p-6" style={{ background: T.skyBg, borderBottom: `1px solid ${T.border}` }}>
              <div className="rounded-xl p-4" style={{ background: "#E0F2FE", border: "1px solid #BAE6FD" }}>
                <p className="text-xs font-semibold mb-1" style={{ color: "#0369A1" }}>Total Units</p>
                <p className="text-2xl font-bold" style={{ color: "#0C4A6E" }}>{selectedProduct.totalUnits}</p>
              </div>
              <div className="rounded-xl p-4" style={{ background: "#DCFCE7", border: "1px solid #BBF7D0" }}>
                <p className="text-xs font-semibold mb-1" style={{ color: "#15803D" }}>Allocated</p>
                <p className="text-2xl font-bold" style={{ color: "#14532D" }}>{selectedProduct.allocated}</p>
              </div>
              <div className="rounded-xl p-4" style={{ background: "#FEF3C7", border: "1px solid #FDE68A" }}>
                <p className="text-xs font-semibold mb-1" style={{ color: "#A16207" }}>Available</p>
                <p className="text-2xl font-bold" style={{ color: "#78350F" }}>{selectedProduct.available}</p>
              </div>
            </div>

            {/* License Types */}
            <div className="p-6 max-h-96 overflow-y-auto">
              <h3 className="text-sm font-bold mb-4" style={{ color: T.navy }}>License Types</h3>
              <div className="space-y-4">
                {selectedProduct.licenseTypes.map((license, idx) => (
                  <div 
                    key={idx} 
                    className="rounded-xl p-4" 
                    style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
                  >
                    {/* License Header */}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: `linear-gradient(135deg, ${T.blue}, #8b5cf6)` }}>
                          <FileText className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold" style={{ color: T.navy }}>{license.licenseTypeName}</h4>
                          <p className="text-xs" style={{ color: T.textLight }}>
                            ID: {license.licenseId.substring(0, 8)}...
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold" style={{ color: T.blue }}>
                          {license.allocatedUnits}/{license.totalUnits}
                        </span>
                        <span 
                          className="rounded-lg px-2 py-1 text-xs font-semibold"
                          style={{ 
                            background: license.status === 'active' ? '#ecfdf5' : '#f1f5f9',
                            color: license.status === 'active' ? '#10b981' : T.textMid
                          }}
                        >
                          {license.percentUsed}% used
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="mb-2">
                      <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                        <div 
                          className="h-2 rounded-full transition-all duration-700"
                          style={{ 
                            width: `${license.percentUsed}%`,
                            background: `linear-gradient(90deg, ${T.blue}, #8b5cf6)`
                          }}
                        />
                      </div>
                    </div>

                    {/* License Details */}
                    <div className="flex items-center justify-between text-xs" style={{ color: T.textMid }}>
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span>Created: {new Date(license.createdAt).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Activity className="h-3 w-3" />
                        <span>Status: {license.status}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="p-6 flex justify-end" style={{ borderTop: `1px solid ${T.border}` }}>
              <button 
                onClick={closeAllModals}
                className="rounded-xl px-6 py-2.5 font-semibold text-white transition-all"
                style={{ background: T.blue, boxShadow: "0 4px 14px rgba(14,165,233,0.4)" }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ============================================================
// PARTNER CUSTOMER MODAL
// ============================================================
const PartnerCustomerModal = ({ partner, customers, onClose, onExport }) => {
  if (!partner) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4" 
      style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}
    >
      <div className="w-full max-w-6xl max-h-[90vh] overflow-hidden rounded-2xl" style={{ background: T.white, boxShadow: T.shadowLg }}>
        {/* Header */}
        <div className="p-6" style={{ background: `linear-gradient(135deg, ${T.navy}, ${T.navyLight})`, borderBottom: `2px solid ${T.border}` }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-lg" style={{ background: T.blue }}>
                {partner.name?.charAt(0) || 'P'}
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{partner.name}'s Customers</h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm" style={{ color: T.cyanSoft }}>
                  <Mail className="h-3.5 w-3.5" />
                  {partner.email}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={onExport}
                className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all"
                style={{ background: "#10b981", boxShadow: "0 4px 14px rgba(16,185,129,0.4)" }}
              >
                <Download className="h-4 w-4" />
                Export
              </button>
              <button 
                onClick={onClose}
                className="flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition-all"
                style={{ background: "rgba(255,255,255,0.2)", color: T.white }}
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-h-[calc(90vh-140px)] overflow-y-auto p-6">
          <div className="overflow-x-auto rounded-xl" style={{ border: `1px solid ${T.border}` }}>
            <table className="min-w-full">
              <thead>
                <tr style={{ background: T.skyBg, borderBottom: `2px solid ${T.border}` }}>
                  {["Customer", "Product", "License Type", "Allocated", "Status"].map(h => (
                    <th key={h} className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {customers.map((row, index) => (
                  <tr 
                    key={index} 
                    className="transition-colors"
                    style={{ borderBottom: `1px solid ${T.border}` }}
                    onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-xl flex items-center justify-center text-white font-bold shadow-md" style={{ background: `linear-gradient(135deg, #8b5cf6, #a78bfa)` }}>
                          {row.customerName?.charAt(0) || 'C'}
                        </div>
                        <div className="flex flex-col">
                          <div className="text-sm font-bold" style={{ color: T.navy }}>{row.customerName}</div>
                          <div className="flex items-center gap-1 text-xs" style={{ color: T.textLight }}>
                            <Mail className="h-3 w-3" />
                            {row.customerEmail}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span className="rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ background: `${T.blue}15`, color: T.blue, border: `1px solid ${T.blue}30` }}>
                        {row.productName}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-semibold" style={{ color: T.navy }}>{row.licenseType}</div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-bold" style={{ color: T.blue }}>{row.licensesAllocated}</div>
                      <div className="text-xs" style={{ color: T.textLight }}>licenses</div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span 
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                        style={{ 
                          background: row.status === 'Active' ? '#ecfdf5' : '#f1f5f9',
                          color: row.status === 'Active' ? '#10b981' : T.textMid,
                          border: `1px solid ${row.status === 'Active' ? '#10b98130' : T.border}`
                        }}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {customers.length === 0 && (
                  <tr>
                    <td colSpan="5" className="px-6 py-12 text-center">
                      <Users className="mx-auto mb-3 h-12 w-12" style={{ color: T.textLight }} />
                      <p className="font-medium" style={{ color: T.textMid }}>No customers found for this partner</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// MAIN: DistributorDashboard
// ============================================================
export default function DistributorDashboard({ user }) {
  const [stats, setStats] = useState({});
  const [partnerData, setPartnerData] = useState([]);
  const [customerUsage, setCustomerUsage] = useState([]);
  const [directCustomers, setDirectCustomers] = useState([]);
  const [productLicenses, setProductLicenses] = useState([]);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedPartner, setSelectedPartner] = useState(null);
  const [partnerCustomers, setPartnerCustomers] = useState([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [dateRange, setDateRange] = useState({ start: null, end: null });

  useEffect(() => {
    fetchDashboard();
  }, [dateRange]);

  async function fetchDashboard() {
    try {
      setLoading(true);
      const params = {};
      
      if (dateRange.start && dateRange.end) {
        params.startDate = dateRange.start;
        params.endDate = dateRange.end;
      }

      const res = await API.get("/api/dashboard/overview", { params });
      const data = res.data.dashboard;

      console.log('📊 Dashboard API Response:', data);

      setStats(data.summary);

      const formattedPartnerData = (data.customerUsage || []).map(item => ({
        name: item.user,
        user: item.user,
        allocated: item.allocated,
        customersUsing: item.currentUsage,
        customerCount: item.customerCount,
        utilization: item.utilization,
        email: item.email,
        userId: item.userId,
        currentUsage: item.currentUsage
      }));

      setPartnerData(formattedPartnerData);
      setCustomerUsage(data.customerUsage || []);
      setDirectCustomers(data.directCustomers || []);
      setProductLicenses(data.productLicenses || []);
      
      if (data.monthlyTrend && data.monthlyTrend.length > 0) {
        console.log('✅ Monthly Trend Data:', data.monthlyTrend);
        setMonthlyTrend(data.monthlyTrend);
      } else {
        console.warn('⚠️ No monthly trend data available');
        setMonthlyTrend([]);
      }

    } catch (err) {
      console.error('❌ Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleDateChange = (start, end) => setDateRange({ start, end });
  const clearDateFilter = () => setDateRange({ start: null, end: null });

  const getDateRangeLabel = () => {
    if (!dateRange.start || !dateRange.end) return 'All Time';
    const start = new Date(dateRange.start);
    const end = new Date(dateRange.end);
    return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  };

const handleExport = async (format) => {
  try {
    setShowExportMenu(false);
    
    if (format === 'pdf') {
      generatePDF();  // Generate in browser
    } else if (format === 'csv') {
      generateCSV();  // Generate in browser
    }
  } catch (error) {
    console.error('Export failed:', error);
    alert('Failed to export report. Please try again.');
  }
};


const generateCSV = () => {
  const csv = [];
  
  csv.push('DISTRIBUTOR DASHBOARD EXPORT');
  csv.push(`Organization,${user?.organization || 'Distributor'}`);
  csv.push(`Export Date,${new Date().toLocaleDateString()}`);
  csv.push(`Period,${dateRange.start && dateRange.end ? `${new Date(dateRange.start).toLocaleDateString()} to ${new Date(dateRange.end).toLocaleDateString()}` : 'All Time'}`);
  csv.push('');
  
  csv.push('=== SUMMARY METRICS ===');
  csv.push(`Available Balance,${stats.licenseBalance || 0}`);
  csv.push(`Total Allocated,${stats.totalAllocated || 0}`);
  csv.push(`Channel Partners,${stats.channelPartners || 0}`);
  csv.push(`End Customers,${stats.totalCustomers || 0}`);
  csv.push(`Utilization,${stats.utilizationPercent || 0}%`);
  csv.push('');
  
  if (customerUsage.length > 0) {
    csv.push('=== CHANNEL PARTNER DETAILS ===');
    csv.push('Partner,Email,Allocated,In Use,Available,Customers,Utilization %,Status');
    
    customerUsage.forEach(p => {
      const avail = p.allocated - p.currentUsage;
      const status = p.utilization >= 90 ? 'High' : p.utilization >= 50 ? 'Active' : 'Low';
      csv.push(`${p.user},${p.email},${p.allocated},${p.currentUsage},${avail},${p.customerCount || 0},${p.utilization}%,${status}`);
    });
    csv.push('');
  }
  
  if (directCustomers.length > 0) {
    csv.push('=== DIRECT CUSTOMERS ===');
    csv.push('Customer,Email,Product,License Type,Allocated,Status');
    
    directCustomers.forEach(c => {
      csv.push(`${c.customerName},${c.email},${c.productName},${c.licenseType},${c.licensesAllocated},${c.status}`);
    });
    csv.push('');
  }
  
  if (productLicenses.length > 0) {
    csv.push('=== PRODUCT LICENSES ===');
    csv.push('Product,Total,Allocated,Remaining,Utilization %');
    
    productLicenses.forEach(p => {
      const util = p.total > 0 ? ((p.allocated / p.total) * 100).toFixed(1) : 0;
      csv.push(`${p.name},${p.total},${p.allocated},${p.remaining},${util}%`);
    });
    csv.push('');
  }
  
  if (monthlyTrend.length > 0) {
    csv.push('=== MONTHLY ALLOCATION TREND ===');
    csv.push('Month,New Allocations,To Channel Partners,To Customers');
    
    monthlyTrend.forEach(m => {
      csv.push(`${m.month},${m.newAllocations || 0},${m.toChannelPartners || 0},${m.toCustomers || 0}`);
    });
  }
  
  const content = csv.join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `distributor-dashboard-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};


const generatePDF = async () => {
  try {
    const loadingToast = document.createElement('div');
    loadingToast.id = 'pdf-loading-toast';
    loadingToast.innerHTML = `
      <div style="position: fixed; top: 20px; right: 20px; background: #1B3A5C; color: white; padding: 16px 24px; border-radius: 12px; z-index: 9999; box-shadow: 0 8px 32px rgba(0,0,0,0.3); font-family: system-ui;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <div style="width: 20px; height: 20px; border: 3px solid rgba(255,255,255,0.3); border-top-color: white; border-radius: 50%; animation: spin 1s linear infinite;"></div>
          <span style="font-weight: 600;">Generating PDF...</span>
        </div>
      </div>
      <style>
        @keyframes spin { to { transform: rotate(360deg); } }
      </style>
    `;
    document.body.appendChild(loadingToast);

    // Scroll to top and hide any modals
    window.scrollTo(0, 0);
    const modals = document.querySelectorAll('.fixed, [id*="modal"], [id*="toast"]');
    modals.forEach(modal => {
      if (modal.id !== 'pdf-loading-toast') {
        modal.style.display = 'none';
      }
    });

    await new Promise(resolve => setTimeout(resolve, 500));

    const dashboardElement = document.querySelector('[data-dashboard-container]');
    if (!dashboardElement) {
      throw new Error('Dashboard container not found');
    }

    // Use dom-to-image with proper configuration
    const dataUrl = await domtoimage.toJpeg(dashboardElement, {
      quality: 0.95,
      bgcolor: '#F0F7FB',
      width: 1400,
      height: dashboardElement.scrollHeight,
      style: {
        transform: 'scale(1)',
        transformOrigin: 'top left',
        width: '1400px',
        maxWidth: '1400px'
      },
      cacheBust: true
    });

    // Restore hidden elements
    modals.forEach(modal => {
      if (modal.id !== 'pdf-loading-toast') {
        modal.style.display = '';
      }
    });

    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Add header
    doc.setFillColor(27, 58, 92);
    doc.rect(0, 0, pageWidth, 35, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('Distributor Dashboard', 10, 15);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(user?.organization || 'Organization', 10, 22);
    doc.setFontSize(8);
    doc.text(`Export Date: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, 10, 28);
    
    if (dateRange.start && dateRange.end) {
      doc.text(
        `Period: ${new Date(dateRange.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${new Date(dateRange.end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
        10, 32
      );
    }

    // Load the captured image
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = dataUrl;
    });

    // Calculate proper scaling
    const pdfContentWidth = pageWidth - 20; // 10mm margins
    const scaledHeight = (img.height * pdfContentWidth) / img.width;
    
    let yOffset = 40; // Start below header
    let remainingImgHeight = scaledHeight;
    let srcY = 0;
    
    while (remainingImgHeight > 0) {
      const availableSpace = pageHeight - yOffset - 15;
      const heightToDraw = Math.min(remainingImgHeight, availableSpace);
      const srcHeight = (heightToDraw / scaledHeight) * img.height;
      
      // Create canvas for this slice
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = img.width;
      tempCanvas.height = srcHeight;
      const ctx = tempCanvas.getContext('2d');
      
      ctx.drawImage(
        img,
        0, srcY * img.height / scaledHeight,
        img.width, srcHeight,
        0, 0,
        img.width, srcHeight
      );
      
      const sliceDataUrl = tempCanvas.toDataURL('image/jpeg', 0.95);
      doc.addImage(sliceDataUrl, 'JPEG', 10, yOffset, pdfContentWidth, heightToDraw);
      
      remainingImgHeight -= heightToDraw;
      srcY += heightToDraw;
      
      if (remainingImgHeight > 0) {
        doc.addPage();
        yOffset = 10;
      }
    }

    // Add footers
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setDrawColor(208, 227, 240);
      doc.setLineWidth(0.5);
      doc.line(10, pageHeight - 12, pageWidth - 10, pageHeight - 12);
      doc.setTextColor(107, 114, 128);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(`${user?.organization || 'Distributor'} | Dashboard Export`, 10, pageHeight - 6);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - 10, pageHeight - 6, { align: 'right' });
    }

    doc.save(`distributor-dashboard-${new Date().toISOString().split('T')[0]}.pdf`);

    // Cleanup
    const loadingEl = document.getElementById('pdf-loading-toast');
    if (loadingEl) document.body.removeChild(loadingEl);

    // Success
    const successToast = document.createElement('div');
    successToast.innerHTML = `
      <div style="position: fixed; top: 20px; right: 20px; background: #10b981; color: white; padding: 16px 24px; border-radius: 12px; z-index: 9999; box-shadow: 0 8px 32px rgba(0,0,0,0.3); font-family: system-ui;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <svg style="width: 20px; height: 20px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
          </svg>
          <span style="font-weight: 600;">PDF exported successfully!</span>
        </div>
      </div>
    `;
    document.body.appendChild(successToast);
    setTimeout(() => {
      if (document.body.contains(successToast)) {
        document.body.removeChild(successToast);
      }
    }, 3000);

  } catch (error) {
    console.error('PDF generation failed:', error);

    const loadingEl = document.getElementById('pdf-loading-toast');
    if (loadingEl) document.body.removeChild(loadingEl);

    const errorToast = document.createElement('div');
    errorToast.innerHTML = `
      <div style="position: fixed; top: 20px; right: 20px; background: #ef4444; color: white; padding: 16px 24px; border-radius: 12px; z-index: 9999; box-shadow: 0 8px 32px rgba(0,0,0,0.3); font-family: system-ui;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <span style="font-size: 20px;">⚠</span>
          <div>
            <div style="font-weight: 600;">Failed to generate PDF</div>
            <div style="font-size: 12px; margin-top: 4px; opacity: 0.9;">${error.message}</div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(errorToast);
    setTimeout(() => {
      if (document.body.contains(errorToast)) {
        document.body.removeChild(errorToast);
      }
    }, 5000);
  }
};

  const filteredData = customerUsage.filter(item => {
    if (filterStatus === 'all') return true;
    if (filterStatus === 'high') return item.utilization >= 90;
    if (filterStatus === 'active') return item.utilization >= 50 && item.utilization < 90;
    if (filterStatus === 'low') return item.utilization < 50;
    return true;
  });

  const exportToCSV = (data, filename) => {
    if (!data || data.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(','),
      ...data.map(row => headers.map(header => {
        const value = row[header] || '';
        const escaped = String(value).replace(/"/g, '""');
        return /[,"\n]/.test(escaped) ? `"${escaped}"` : escaped;
      }).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handlePartnerClick = async (partner) => {
    try {
      const res = await API.get(`/api/dashboard/partner/${partner.userId}/customers`);
      setPartnerCustomers(res.data.customers || []);
      setSelectedPartner(partner);
    } catch (err) {
      console.error(err);
      alert('Failed to fetch partner customer details');
    }
  };

  const closePartnerModal = () => {
    setSelectedPartner(null);
    setPartnerCustomers([]);
  };

  const getCurrentDate = () => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date();
    return `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  };

  // ============================================================
  // LOADING STATE
  // ============================================================
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8" style={{ background: T.offWhite }}>
        <div className="text-center">
          <div className="relative mx-auto h-16 w-16">
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent" style={{ borderTopColor: T.blue, borderRightColor: T.cyan }} />
            <div className="absolute inset-2 animate-spin rounded-full border-4 border-transparent" style={{ borderBottomColor: T.navy, borderLeftColor: T.blue, animationDirection: "reverse", animationDuration: "1.5s" }} />
          </div>
          <p className="mt-5 text-sm font-semibold" style={{ color: T.textMid }}>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  const utilizationRate = stats.totalAllocated > 0 ? (stats.totalAllocated / (stats.totalAllocated + stats.licenseBalance)) * 100 : 0;

  return (
      <div className="min-h-screen p-6 lg:p-8" style={{ background: T.offWhite }} data-dashboard-container>
      {/* ====== HEADER ====== */}
      <div className="mb-8 rounded-2xl relative" style={{ 
        background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, 
        boxShadow: T.shadowLg, 
        zIndex: 1
      }}>
        <div className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", boxShadow: "0 4px 14px rgba(0,0,0,0.2)" }}>
              <Activity className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-white">Distributor Dashboard</h1>
              <div className="mt-1 flex items-center gap-2">
                <Building2 className="h-4 w-4" style={{ color: T.cyanSoft }} />
                <span className="font-semibold text-sm" style={{ color: T.cyanSoft }}>{user?.organization}</span>
                <span style={{ color: "rgba(255,255,255,0.5)" }}>•</span>
                <span className="text-sm" style={{ color: T.cyanSoft }}>{getCurrentDate()}</span>
              </div>
            </div>
          </div>

          {/* Date Range & Export Controls */}
          <div className="flex items-center gap-3">
            {/* Date Range Button */}
            <button 
              onClick={() => setShowDatePicker(true)}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all"
              style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(6px)", color: T.white, border: "1px solid rgba(255,255,255,0.25)" }}
            >
              <Calendar className="h-4 w-4" />
              {getDateRangeLabel()}
            </button>

            {/* Export Button with Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-all"
                style={{ background: T.blue, boxShadow: `0 4px 14px rgba(14,165,233,0.4)` }}
              >
                <Download className="h-4 w-4" />
                Export Report
                <ChevronDown className="h-4 w-4" />
              </button>

              {showExportMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowExportMenu(false)}
                  />
                  <ExportMenu onExport={handleExport} onClose={() => setShowExportMenu(false)} />
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Date Range Picker Modal */}
      {showDatePicker && (
        <DateRangePicker
          startDate={dateRange.start}
          endDate={dateRange.end}
          onDateChange={handleDateChange}
          onClearFilter={clearDateFilter}
          onClose={() => setShowDatePicker(false)}
        />
      )}

      {/* ====== STATS GRID ====== */}
      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" data-stats-section>
          <EnhancedStatsCard 
            title="Available Balance" 
            value={stats.licenseBalance || 0} 
            subtitle="Licenses ready to allocate" 
            icon={Package} 
            color="orange" 
            delay={0}
          />
          <EnhancedStatsCard 
            title="Total Allocated" 
            value={stats.totalAllocated || 0} 
            subtitle={`${stats.utilizationPercent || 0}% of total pool`} 
            icon={TrendingUp} 
            color="green" 
            trend="up"
            trendValue={`${utilizationRate.toFixed(1)}% utilization`}
            delay={80}
          />
          <EnhancedStatsCard 
            title="Channel Partners" 
            value={stats.channelPartners || 0} 
            subtitle="Active distribution partners" 
            icon={Users} 
            color="blue" 
            delay={160}
          />
          <EnhancedStatsCard 
            title="End Customers" 
            value={stats.totalCustomers || 0} 
            subtitle="Total customer base" 
            icon={UserCheck} 
            color="purple" 
            delay={240}
          />
        
      </div>

      {/* ====== CHARTS ROW ====== */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3" data-charts-row-1>
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
            <div className="p-6">
              <h3 className="mb-1 text-lg font-extrabold" style={{ color: T.navy }}>License Distribution</h3>
              <p className="mb-4 text-sm" style={{ color: T.textMid }}>Allocation overview</p>
              <CustomPieChart 
                allocated={stats.totalAllocated || 0} 
                remaining={stats.licenseBalance || 0} 
              />
            </div>
          </Card3D>

          <TopPerformersCard data={partnerData} />
          <ProductLicensesCard products={productLicenses} />
        
      </div>

      {/* ====== SIDE-BY-SIDE CHARTS ====== */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2" data-charts-row-2>
          {/* Channel Partner Allocation & Usage */}
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
            <div className="p-6">
              <h3 className="mb-1 text-lg font-extrabold" style={{ color: T.navy }}>Channel Partner Allocation & Usage</h3>
              <p className="mb-4 text-sm" style={{ color: T.textMid }}>License distribution across partners</p>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={partnerData}>
                  <defs>
                    <linearGradient id="colorAllocated" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={T.blue} stopOpacity={0.9}/>
                      <stop offset="95%" stopColor={T.blue} stopOpacity={0.4}/>
                    </linearGradient>
                    <linearGradient id="colorUsing" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.9}/>
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                  <XAxis 
                    dataKey="name" 
                    stroke={T.textMid}
                    tick={{ fontSize: 11 }} 
                    angle={-45}
                    textAnchor="end"
                    height={100}
                  />
                  <YAxis stroke={T.textMid} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  <Bar 
                    dataKey="allocated" 
                    name="Allocated Licenses" 
                    fill="url(#colorAllocated)"
                    radius={[8, 8, 0, 0]}
                  />
                  <Bar 
                    dataKey="customersUsing" 
                    name="Licenses in Use" 
                    fill="url(#colorUsing)"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card3D>

          {/* Allocation Timeline */}
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
            <div className="p-6">
              <h3 className="mb-1 flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
                <TrendingUp className="h-5 w-5 text-green-600" />
                Allocation Timeline
              </h3>
              <p className="mb-4 text-sm" style={{ color: T.textMid }}>Monthly allocation trends</p>
              {monthlyTrend && monthlyTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height={320}>
                  <ComposedChart data={monthlyTrend}>
                    <defs>
                      <linearGradient id="colorDistributors" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.2}/>
                      </linearGradient>
                      <linearGradient id="colorPartners" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={T.blue} stopOpacity={0.8}/>
                        <stop offset="95%" stopColor={T.blue} stopOpacity={0.2}/>
                      </linearGradient>
                      <linearGradient id="colorCustomers" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.2}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                    <XAxis 
                      dataKey="month" 
                      stroke={T.textMid}
                      tick={{ fontSize: 12, fontWeight: 600 }}
                    />
                    <YAxis 
                      stroke={T.textMid}
                      tick={{ fontSize: 12 }}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend 
                      wrapperStyle={{ paddingTop: '20px' }}
                      iconType="circle"
                    />
                    <Bar 
                      dataKey="toDistributors" 
                      stackId="a"
                      name="To Distributors" 
                      fill="url(#colorDistributors)"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar 
                      dataKey="toChannelPartners" 
                      stackId="a"
                      name="To Partners" 
                      fill="url(#colorPartners)"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar 
                      dataKey="toCustomers" 
                      stackId="a"
                      name="To Customers" 
                      fill="url(#colorCustomers)"
                      radius={[8, 8, 0, 0]}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="newAllocations" 
                      name="Total Allocations"
                      stroke="#10b981" 
                      strokeWidth={3}
                      dot={{ fill: '#10b981', r: 5, strokeWidth: 2, stroke: '#fff' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[320px] flex items-center justify-center" style={{ color: T.textLight }}>
                  <div className="text-center">
                    <TrendingUp className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
                    <p className="text-sm font-medium">No allocation timeline data available</p>
                    <p className="mt-1 text-xs" style={{ color: T.textLight }}>Data will appear once allocations are made</p>
                  </div>
                </div>
              )}
            </div>
          </Card3D>
        </div>

      {/* ====== UTILIZATION TREND ====== */}
      <Card3D className="mb-8" data-utilization-chart>
      <Card3D className="mb-8">
        <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
        <div className="p-6">
          <h3 className="mb-1 flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
            <Activity className="h-5 w-5" style={{ color: T.blue }} />
            Partner Utilization Trends
          </h3>
          <p className="mb-4 text-sm" style={{ color: T.textMid }}>License usage across all partners</p>
          <ResponsiveContainer width="100%" height={320}>
            <AreaChart data={partnerData}>
              <defs>
                <linearGradient id="colorUtilization" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.1}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
              <XAxis 
                dataKey="name" 
                stroke={T.textMid}
                tick={{ fontSize: 11 }}
              />
              <YAxis 
                stroke={T.textMid}
                label={{ value: 'Utilization %', angle: -90, position: 'insideLeft', style: { fill: T.textMid } }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area 
                type="monotone" 
                dataKey="utilization" 
                stroke="#10b981" 
                strokeWidth={3}
                fill="url(#colorUtilization)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card3D>
      </Card3D>

      {/* ====== CHANNEL PARTNER DETAILS TABLE ====== */}
      <Card3D className="mb-8" data-partners-table>
        <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
        <div className="p-6">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xl font-extrabold" style={{ color: T.navy }}>Channel Partner Details</h3>
              <p className="mt-1 text-sm" style={{ color: T.textMid }}>Click on any partner to view their customers</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button 
                onClick={() => exportToCSV(
                  customerUsage.map(row => ({
                    Partner: row.user,
                    Email: row.email,
                    Allocated: row.allocated,
                    'In Use': row.currentUsage,
                    Available: row.allocated - row.currentUsage,
                    Customers: row.customerCount,
                    'Utilization %': row.utilization
                  })),
                  `channel_partners_${getDateRangeLabel().replace(/\s/g, '_')}.csv`
                )}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all"
                style={{ background: "#10b981", boxShadow: "0 4px 14px rgba(16,185,129,0.3)" }}
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
              {['all', 'high', 'active', 'low'].map(status => (
                <button 
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all`}
                  style={{
                    background: filterStatus === status ? T.blue : T.skyBg,
                    color: filterStatus === status ? T.white : T.textMid,
                    boxShadow: filterStatus === status ? `0 4px 14px rgba(14,165,233,0.3)` : 'none'
                  }}
                >
                  {status === 'all' ? 'All' : status === 'high' ? 'High Usage' : status === 'active' ? 'Active' : 'Low Usage'}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl" style={{ border: `1px solid ${T.border}` }}>
            <table className="min-w-full">
              <thead>
                <tr style={{ background: T.skyBg, borderBottom: `2px solid ${T.border}` }}>
                  {["Partner", "Role", "Allocated", "In Use", "Available", "Customers", "Utilization", "Status"].map(h => (
                    <th key={h} className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, index) => {
                  const available = row.allocated - row.currentUsage;
                  const status = row.utilization >= 90 ? "High Usage" : 
                                row.utilization >= 50 ? "Active" : "Low Usage";
                  const statusColor = row.utilization >= 90 ? { bg: "#fef2f2", text: "#ef4444", border: "#fecaca" } :
                                     row.utilization >= 50 ? { bg: "#ecfdf5", text: "#10b981", border: "#a7f3d0" } : 
                                     { bg: "#fffbeb", text: "#f59e0b", border: "#fde68a" };

                  return (
                    <tr 
                      key={index} 
                      className="cursor-pointer transition-colors"
                      style={{ borderBottom: `1px solid ${T.border}` }}
                      onClick={() => handlePartnerClick(row)}
                      onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                      onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                    >
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl text-white font-bold shadow-md" style={{ background: `linear-gradient(135deg, ${T.blue}, ${T.cyan})` }}>
                            {row.user.charAt(0)}
                          </div>
                          <div className="flex flex-col">
                            <div className="text-sm font-bold" style={{ color: T.navy }}>{row.user}</div>
                            <div className="flex items-center gap-1 text-xs" style={{ color: T.textLight }}>
                              <Mail className="h-3 w-3" />
                              {row.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <span className="rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ background: `${T.blue}15`, color: T.blue, border: `1px solid ${T.blue}30` }}>
                          Channel Partner
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="text-sm font-bold" style={{ color: T.navy }}>{row.allocated}</div>
                        <div className="text-xs" style={{ color: T.textLight }}>licenses</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="text-sm font-bold" style={{ color: T.blue }}>{row.currentUsage}</div>
                        <div className="text-xs" style={{ color: T.textLight }}>in use</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="text-sm font-bold text-emerald-600">{available}</div>
                        <div className="text-xs" style={{ color: T.textLight }}>remaining</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "#f5f3ff" }}>
                            <Users className="h-4 w-4 text-purple-600" />
                          </div>
                          <span className="text-sm font-bold" style={{ color: T.navy }}>{row.customerCount || 0}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-3">
                            <div className="h-2.5 w-24 overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                              <div 
                                className={`h-2.5 rounded-full transition-all duration-500`}
                                style={{ 
                                  width: `${Math.min(row.utilization, 100)}%`,
                                  background: row.utilization >= 90 ? 'linear-gradient(90deg, #ef4444, #dc2626)' :
                                             row.utilization >= 50 ? 'linear-gradient(90deg, #10b981, #059669)' : 
                                             'linear-gradient(90deg, #f59e0b, #d97706)'
                                }}
                              />
                            </div>
                            <span className="w-12 text-sm font-bold" style={{ color: T.navy }}>{row.utilization}%</span>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <span className="rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ background: statusColor.bg, color: statusColor.text, border: `1px solid ${statusColor.border}` }}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Card3D>

      {/* ====== DIRECT CUSTOMERS TABLE ====== */}
      <Card3D data-customers-table>
        <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
        <div className="p-6">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xl font-extrabold" style={{ color: T.navy }}>Direct Customer Details</h3>
              <p className="mt-1 text-sm" style={{ color: T.textMid }}>Customers directly managed by your organization</p>
            </div>
            <button 
              onClick={() => exportToCSV(
                directCustomers.map(row => ({
                  Customer: row.customerName,
                  Email: row.email,
                  Product: row.productName,
                  'License Type': row.licenseType,
                  'Licenses Allocated': row.licensesAllocated,
                  Status: row.status
                })),
                `direct_customers_${getDateRangeLabel().replace(/\s/g, '_')}.csv`
              )}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all"
              style={{ background: "#10b981", boxShadow: "0 4px 14px rgba(16,185,129,0.3)" }}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl" style={{ border: `1px solid ${T.border}` }}>
            <table className="min-w-full">
              <thead>
                <tr style={{ background: T.skyBg, borderBottom: `2px solid ${T.border}` }}>
                  {["Customer", "Product", "License Type", "Allocated", "Status"].map(h => (
                    <th key={h} className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {directCustomers.map((row, index) => (
                  <tr 
                    key={index} 
                    className="transition-colors"
                    style={{ borderBottom: `1px solid ${T.border}` }}
                    onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl text-white font-bold shadow-md" style={{ background: "linear-gradient(135deg, #8b5cf6, #a78bfa)" }}>
                          {row.customerName?.charAt(0) || 'C'}
                        </div>
                        <div className="flex flex-col">
                          <div className="text-sm font-bold" style={{ color: T.navy }}>{row.customerName}</div>
                          <div className="flex items-center gap-1 text-xs" style={{ color: T.textLight }}>
                            <Mail className="h-3 w-3" />
                            {row.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span className="rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ background: `${T.blue}15`, color: T.blue, border: `1px solid ${T.blue}30` }}>
                        {row.productName}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-semibold" style={{ color: T.navy }}>{row.licenseType}</div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-bold" style={{ color: T.blue }}>{row.licensesAllocated}</div>
                      <div className="text-xs" style={{ color: T.textLight }}>licenses</div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span 
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                        style={{ 
                          background: row.status === 'Active' ? '#ecfdf5' : '#f1f5f9',
                          color: row.status === 'Active' ? '#10b981' : T.textMid,
                          border: `1px solid ${row.status === 'Active' ? '#10b98130' : T.border}`
                        }}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {directCustomers.length === 0 && (
                  <tr>
                    <td colSpan="5" className="px-6 py-12 text-center">
                      <ShoppingBag className="mx-auto mb-3 h-12 w-12" style={{ color: T.textLight }} />
                      <p className="font-medium" style={{ color: T.textMid }}>No direct customers found</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Card3D>

      {/* Partner Customer Modal */}
      {selectedPartner && (
        <PartnerCustomerModal
          partner={selectedPartner}
          customers={partnerCustomers}
          onClose={closePartnerModal}
          onExport={() => exportToCSV(
            partnerCustomers.map(row => ({
              Customer: row.customerName,
              Email: row.customerEmail,
              Product: row.productName,
              'License Type': row.licenseType,
              'Licenses Allocated': row.licensesAllocated,
              Status: row.status
            })),
            `${selectedPartner.name}_customers.csv`
          )}
        />
      )}
    </div>
  );
}