import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Package, TrendingUp, Users, UserPlus,
  ArrowUp, ArrowDown, Activity, Target,
  Zap, Award, X, ChevronRight, Building2,
  TrendingDown, Eye, BarChart3, PieChart as PieChartIcon,
  Network, Home, Download, Calendar, FileText
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
  LineChart, Line, ComposedChart, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, Sector
} from "recharts";
import API from "@/api/axiosInstance";
import { useProductFilter } from "../../../context/ProductFilterContext";
import ActiveProductFilter from "../../dashboard/ActiveProductFilter";

// ============================================================
// THEME PALETTE (screenshot reference: navy/blue/cyan/white)
// ============================================================
const T = {
  navy:      "#1B3A5C",   // deep sidebar navy
  navyLight: "#234B73",   // slightly lighter navy
  blue:      "#0EA5E9",   // primary bright blue (hsl 199 89% 48%)
  blueDark:  "#0284C7",   // darker blue for hover
  cyan:      "#22D3EE",   // accent cyan
  cyanSoft:  "#A5F3FC",   // soft cyan for bg tints
  skyBg:     "#E8F4FA",   // light sky background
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

const CHART_COLORS = [T.blue, "#10b981", T.cyan, "#f59e0b", T.navy];

// Shared 3D-lift card wrapper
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
// DATE RANGE PICKER (themed)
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
// EXPORT MENU (themed)
// ============================================================
const ExportMenu = ({ onExport }) => (
  <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl p-2" style={{ background: T.white, boxShadow: T.shadowLg, border: `1px solid ${T.border}`, zIndex: 9999 }}>
    <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider" style={{ color: T.textLight }}>Export Format</div>
    {[
      { key: 'pdf', icon: FileText, color: "#ef4444", title: "PDF Report", desc: "Formatted document with charts" },
      { key: 'excel', icon: BarChart3, color: "#10b981", title: "Excel Spreadsheet", desc: "Raw data in .xlsx format" },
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
// ENHANCED STATS CARD (3D navy/blue theme)
// ============================================================
const EnhancedStatsCard = ({ title, value, subtitle, icon: Icon, color, trend, trendValue, delay = 0 }) => {
  const palette = {
    blue:   { solid: T.blue, bg: T.skyBg, glow: "rgba(14,165,233,0.25)" },
    green:  { solid: "#10b981", bg: "#ecfdf5", glow: "rgba(16,185,129,0.25)" },
    cyan:   { solid: T.cyan, bg: "#ecfeff", glow: "rgba(34,211,238,0.25)" },
    orange: { solid: "#f59e0b", bg: "#fffbeb", glow: "rgba(245,158,11,0.25)" },
  };
  const p = palette[color] || palette.blue;
  const TrendIcon = trend === "up" ? ArrowUp : trend === "down" ? ArrowDown : Activity;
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
// CUSTOM TOOLTIP (themed)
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
// ALLOCATION DRILL-DOWN (themed 3D)
// ============================================================
const AllocationDrillDown = ({ allocationBreakdown, distributorDetails, channelPartnerDetails }) => {
  const [selectedLevel, setSelectedLevel] = useState('company');
  const [selectedDistributor, setSelectedDistributor] = useState(null);
  const [selectedChannelPartner, setSelectedChannelPartner] = useState(null);
  const [breadcrumb, setBreadcrumb] = useState(['Company Overview']);

  const resetToCompany = () => {
    setSelectedLevel('company');
    setSelectedDistributor(null);
    setSelectedChannelPartner(null);
    setBreadcrumb(['Company Overview']);
  };

  const navigateToDistributor = (distributor) => {
    setSelectedLevel('distributor');
    setSelectedDistributor(distributor);
    setSelectedChannelPartner(null);
    setBreadcrumb(['Company Overview', distributor.name]);
  };

  const navigateToChannelPartner = (cp) => {
    setSelectedLevel('channelPartner');
    setSelectedChannelPartner(cp);
    if (selectedDistributor) {
      setBreadcrumb(['Company Overview', selectedDistributor.name, cp.name]);
    } else {
      setBreadcrumb(['Company Overview', cp.name]);
    }
  };

  const handleBreadcrumbClick = (index) => {
    if (index === 0) resetToCompany();
    else if (index === 1 && selectedDistributor) {
      setSelectedLevel('distributor');
      setSelectedChannelPartner(null);
      setBreadcrumb(['Company Overview', selectedDistributor.name]);
    }
  };

  // ---------- Company Level ----------
  const renderCompanyLevel = () => {
    const total = allocationBreakdown.total || 0;
    const toDistributors = allocationBreakdown.toDistributors || 0;
    const toChannelPartners = allocationBreakdown.toChannelPartners || 0;
    const toCustomers = allocationBreakdown.toCustomers || 0;
    const distributorPercent = total > 0 ? (toDistributors / total) * 100 : 0;
    const cpPercent = total > 0 ? (toChannelPartners / total) * 100 : 0;
    const customerPercent = total > 0 ? (toCustomers / total) * 100 : 0;

    const items = [
      {
        label: "To Distributors", value: toDistributors, count: distributorDetails.length,
        unit: "distributor", percent: distributorPercent, icon: Building2, solid: T.blue,
        bg: T.skyBg, canClick: distributorDetails.length > 0,
        onClick: () => distributorDetails.length > 0 && setSelectedLevel('distributorList'),
      },
      {
        label: "To Channel Partners", value: toChannelPartners, count: channelPartnerDetails.length,
        unit: "partner", percent: cpPercent, icon: Users, solid: "#10b981",
        bg: "#ecfdf5", canClick: channelPartnerDetails.length > 0,
        onClick: () => channelPartnerDetails.length > 0 && setSelectedLevel('channelPartnerList'),
      },
      {
        label: "To Customers", value: toCustomers, count: null,
        unit: "Direct allocations", percent: customerPercent, icon: Target, solid: T.navy,
        bg: "#eef2ff", canClick: false, onClick: () => {},
      },
    ];

    return (
      <div className="animate-fade-in-up space-y-6">
        <div className="mb-6 text-center">
          <div className="mb-3 inline-flex items-center justify-center rounded-2xl p-4" style={{ background: T.navy, boxShadow: `0 8px 24px rgba(27,58,92,0.35)` }}>
            <Network className="h-7 w-7 text-white" />
          </div>
          <h3 className="text-2xl font-extrabold" style={{ color: T.navy }}>Allocation distribution across network</h3>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {items.map((item, i) => {
            const ItemIcon = item.icon;
            return (
              <Card3D key={i} onClick={item.canClick ? item.onClick : undefined} delay={i * 100}>
                {/* Top bar */}
                <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: item.solid }} />
                <div className="relative p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="rounded-xl p-3" style={{ background: item.solid, boxShadow: `0 4px 14px ${item.solid}40` }}>
                      <ItemIcon className="h-7 w-7 text-white" />
                    </div>
                    {item.canClick && <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" style={{ color: item.solid }} />}
                  </div>
                  <h4 className="mb-2 text-sm font-semibold" style={{ color: T.textMid }}>{item.label}</h4>
                  <p className="mb-1 text-3xl font-extrabold" style={{ color: item.solid }}>{item.value.toLocaleString()}</p>
                  <p className="mb-4 text-xs" style={{ color: T.textLight }}>
                    {item.count !== null ? `${item.count} ${item.unit}${item.count !== 1 ? 's' : ''}` : item.unit}
                  </p>
                  {/* Progress bar */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: `${item.solid}20` }}>
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${item.percent}%`, background: item.solid }} />
                  </div>
                  <p className="mt-2 text-xs font-bold" style={{ color: item.solid }}>{item.percent.toFixed(1)}% of total</p>
                </div>
              </Card3D>
            );
          })}
        </div>
      </div>
    );
  };

  // ---------- Distributor List ----------
  const renderDistributorList = () => (
    <div className="animate-fade-in-up space-y-4">
      <div className="mb-6 text-center">
        <div className="mb-3 inline-flex items-center justify-center rounded-2xl p-3" style={{ background: T.blue, boxShadow: `0 6px 20px rgba(14,165,233,0.35)` }}>
          <Building2 className="h-6 w-6 text-white" />
        </div>
        <h3 className="text-xl font-extrabold" style={{ color: T.navy }}>Select a Distributor</h3>
        <p className="text-sm" style={{ color: T.textMid }}>Click to view their channel partners and customers</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {distributorDetails.map((dist, index) => (
          <Card3D key={dist.userId} onClick={() => navigateToDistributor(dist)} delay={index * 60}>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
            <div className="relative p-5">
              <div className="mb-3 flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl p-2" style={{ background: T.skyBg }}>
                    <Building2 className="h-5 w-5" style={{ color: T.blue }} />
                  </div>
                  <div>
                    <h4 className="font-bold" style={{ color: T.navy }}>{dist.name}</h4>
                    <p className="text-xs" style={{ color: T.textLight }}>{dist.email}</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5" style={{ color: T.blue }} />
              </div>
              <div className="mb-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs" style={{ color: T.textLight }}>Allocated</p>
                  <p className="text-lg font-extrabold" style={{ color: T.blue }}>{dist.allocatedLicenses.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs" style={{ color: T.textLight }}>Used</p>
                  <p className="text-lg font-extrabold" style={{ color: "#10b981" }}>{dist.usedLicenses.toLocaleString()}</p>
                </div>
              </div>
              <div className="mb-3">
                <div className="mb-1 flex justify-between text-xs">
                  <span style={{ color: T.textMid }}>Utilization</span>
                  <span className="font-bold" style={{ color: T.blue }}>{dist.utilizationPercent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${dist.utilizationPercent}%`, background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: T.textMid }}>
                <span>{dist.channelPartners} Partners</span>
                <span>{dist.customers} Customers</span>
              </div>
            </div>
          </Card3D>
        ))}
      </div>
    </div>
  );

  // ---------- Channel Partner List ----------
  const renderChannelPartnerList = () => (
    <div className="animate-fade-in-up space-y-4">
      <div className="mb-6 text-center">
        <div className="mb-3 inline-flex items-center justify-center rounded-2xl p-3" style={{ background: "#10b981", boxShadow: "0 6px 20px rgba(16,185,129,0.35)" }}>
          <Users className="h-6 w-6 text-white" />
        </div>
        <h3 className="text-xl font-extrabold" style={{ color: T.navy }}>Select a Channel Partner</h3>
        <p className="text-sm" style={{ color: T.textMid }}>Click to view their customers</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {channelPartnerDetails.map((cp, index) => (
          <Card3D key={cp.userId} onClick={() => navigateToChannelPartner(cp)} delay={index * 60}>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: "#10b981" }} />
            <div className="relative p-5">
              <div className="mb-3 flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl p-2" style={{ background: "#ecfdf5" }}>
                    <Users className="h-5 w-5" style={{ color: "#10b981" }} />
                  </div>
                  <div>
                    <h4 className="font-bold" style={{ color: T.navy }}>{cp.name}</h4>
                    <p className="text-xs" style={{ color: T.textLight }}>{cp.email}</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5" style={{ color: "#10b981" }} />
              </div>
              <div className="mb-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs" style={{ color: T.textLight }}>Allocated</p>
                  <p className="text-lg font-extrabold" style={{ color: "#10b981" }}>{cp.allocatedLicenses.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs" style={{ color: T.textLight }}>Customers</p>
                  <p className="text-lg font-extrabold" style={{ color: T.navy }}>{cp.customers}</p>
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span style={{ color: T.textMid }}>Utilization</span>
                  <span className="font-bold" style={{ color: "#10b981" }}>{cp.utilizationPercent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(16,185,129,0.15)" }}>
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${cp.utilizationPercent}%`, background: "linear-gradient(90deg, #10b981, #22d3ee)" }} />
                </div>
              </div>
            </div>
          </Card3D>
        ))}
      </div>
    </div>
  );

  // ---------- Distributor Detail ----------
  const renderDistributorDetail = () => {
    if (!selectedDistributor) return null;
    const totalToCP = channelPartnerDetails
      .filter(cp => cp.allocatedLicenses > 0)
      .reduce((sum, cp) => sum + cp.allocatedLicenses, 0);
    const totalToCustomers = Math.max(0, selectedDistributor.usedLicenses - totalToCP);

    return (
      <div className="animate-fade-in-up space-y-6">
        {/* Header */}
        <div className="rounded-2xl p-6" style={{ background: `linear-gradient(135deg, ${T.navy}, ${T.navyLight})`, boxShadow: T.shadowLg }}>
          <div className="mb-4 flex items-center gap-4">
            <div className="rounded-xl p-3" style={{ background: T.blue, boxShadow: `0 4px 14px rgba(14,165,233,0.4)` }}>
              <Building2 className="h-7 w-7 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white">{selectedDistributor.name}</h3>
              <p className="text-sm" style={{ color: T.cyanSoft }}>{selectedDistributor.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Allocated", val: selectedDistributor.allocatedLicenses, c: T.blue },
              { label: "Used", val: selectedDistributor.usedLicenses, c: "#10b981" },
              { label: "Available", val: selectedDistributor.availableLicenses, c: T.cyan },
            ].map(({ label, val, c }, i) => (
              <div key={i} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.12)", backdropFilter: "blur(8px)" }}>
                <p className="text-xs" style={{ color: T.cyanSoft }}>{label}</p>
                <p className="text-2xl font-extrabold" style={{ color: c }}>{val.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {selectedDistributor.channelPartners > 0 && (
            <Card3D>
              <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: "#10b981" }} />
              <div className="p-6">
                <Users className="mb-4 h-8 w-8" style={{ color: "#10b981" }} />
                <h4 className="mb-2 text-sm font-semibold" style={{ color: T.textMid }}>To Channel Partners</h4>
                <p className="text-3xl font-extrabold" style={{ color: "#10b981" }}>{totalToCP.toLocaleString()}</p>
                <p className="mt-2 text-xs" style={{ color: T.textLight }}>{selectedDistributor.channelPartners} partners</p>
              </div>
            </Card3D>
          )}
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.navy }} />
            <div className="p-6">
              <Target className="mb-4 h-8 w-8" style={{ color: T.navy }} />
              <h4 className="mb-2 text-sm font-semibold" style={{ color: T.textMid }}>Direct to Customers</h4>
              <p className="text-3xl font-extrabold" style={{ color: T.navy }}>{totalToCustomers.toLocaleString()}</p>
              <p className="mt-2 text-xs" style={{ color: T.textLight }}>{selectedDistributor.customers} customers</p>
            </div>
          </Card3D>
        </div>

        {selectedDistributor.channelPartners > 0 && (
          <div>
            <h4 className="mb-4 text-lg font-extrabold" style={{ color: T.navy }}>Channel Partners</h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {channelPartnerDetails.slice(0, 6).map((cp, index) => (
                <Card3D key={cp.userId} onClick={() => navigateToChannelPartner(cp)} delay={index * 50}>
                  <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: "#10b981" }} />
                  <div className="p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg p-2" style={{ background: "#ecfdf5" }}>
                          <Users className="h-4 w-4" style={{ color: "#10b981" }} />
                        </div>
                        <div>
                          <h5 className="text-sm font-bold" style={{ color: T.navy }}>{cp.name}</h5>
                          <p className="text-xs" style={{ color: T.textLight }}>{cp.customers} customers</p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4" style={{ color: "#10b981" }} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <p className="text-xs" style={{ color: T.textLight }}>Allocated</p>
                        <p className="text-lg font-extrabold" style={{ color: "#10b981" }}>{cp.allocatedLicenses.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-xs" style={{ color: T.textLight }}>Used</p>
                        <p className="text-lg font-extrabold" style={{ color: T.navy }}>{cp.usedLicenses.toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                </Card3D>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ---------- Channel Partner Detail ----------
  const renderChannelPartnerDetail = () => {
    if (!selectedChannelPartner) return null;
    return (
      <div className="animate-fade-in-up space-y-6">
        <div className="rounded-2xl p-6" style={{ background: `linear-gradient(135deg, ${T.navy}, ${T.navyLight})`, boxShadow: T.shadowLg }}>
          <div className="mb-4 flex items-center gap-4">
            <div className="rounded-xl p-3" style={{ background: "#10b981", boxShadow: "0 4px 14px rgba(16,185,129,0.4)" }}>
              <Users className="h-7 w-7 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white">{selectedChannelPartner.name}</h3>
              <p className="text-sm" style={{ color: T.cyanSoft }}>{selectedChannelPartner.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Allocated", val: selectedChannelPartner.allocatedLicenses, c: "#10b981" },
              { label: "To Customers", val: selectedChannelPartner.usedLicenses, c: T.cyan },
              { label: "Customers", val: selectedChannelPartner.customers, c: T.blue },
            ].map(({ label, val, c }, i) => (
              <div key={i} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.12)", backdropFilter: "blur(8px)" }}>
                <p className="text-xs" style={{ color: T.cyanSoft }}>{label}</p>
                <p className="text-2xl font-extrabold" style={{ color: c }}>{val.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>

        <Card3D className="text-center">
          <div className="p-8">
            <div className="mx-auto mb-4 inline-flex rounded-2xl p-4" style={{ background: T.skyBg }}>
              <Target className="h-10 w-10" style={{ color: T.navy }} />
            </div>
            <h4 className="text-lg font-bold" style={{ color: T.navy }}>Customer Allocations</h4>
            <p className="mt-2 text-4xl font-extrabold" style={{ color: T.blue }}>{selectedChannelPartner.usedLicenses.toLocaleString()}</p>
            <p className="mt-2 text-sm" style={{ color: T.textMid }}>
              licenses allocated to {selectedChannelPartner.customers} customers
            </p>
          </div>
        </Card3D>
      </div>
    );
  };

  return (
    <Card3D>
      {/* Top navy accent */}
      <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: `linear-gradient(90deg, ${T.navy}, ${T.blue}, ${T.cyan})` }} />
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
              <Network className="h-5 w-5" style={{ color: T.blue }} />
              License Allocation Drill-Down
            </h3>
            <p className="mt-1 text-sm" style={{ color: T.textMid }}>Click to explore allocation hierarchy</p>
          </div>
          {selectedLevel !== 'company' && (
            <button
              onClick={resetToCompany}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-all"
              style={{ background: T.blue, boxShadow: `0 4px 14px rgba(14,165,233,0.35)` }}
            >
              <Home className="h-4 w-4" />
              Back to Overview
            </button>
          )}
        </div>

        {/* Breadcrumb */}
        <div className="mt-4 flex items-center gap-2 text-sm">
          {breadcrumb.map((crumb, index) => (
            <div key={index} className="flex items-center gap-2">
              {index > 0 && <ChevronRight className="h-4 w-4" style={{ color: T.textLight }} />}
              <button
                onClick={() => handleBreadcrumbClick(index)}
                className="rounded-lg px-3 py-1.5 transition-all"
                style={{
                  background: index === breadcrumb.length - 1 ? T.skyBg : "transparent",
                  color: index === breadcrumb.length - 1 ? T.blue : T.textMid,
                  fontWeight: index === breadcrumb.length - 1 ? 700 : 500,
                }}
              >
                {crumb}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="min-h-[400px] px-6 pb-6">
        {selectedLevel === 'company' && renderCompanyLevel()}
        {selectedLevel === 'distributorList' && renderDistributorList()}
        {selectedLevel === 'channelPartnerList' && renderChannelPartnerList()}
        {selectedLevel === 'distributor' && renderDistributorDetail()}
        {selectedLevel === 'channelPartner' && renderChannelPartnerDetail()}
      </div>
    </Card3D>
  );
};

// ============================================================
// PRODUCT ALLOCATION TABLE (themed)
// ============================================================
const ProductAllocationTable = ({ products }) => {
  if (!products || products.length === 0) {
    return (
      <Card3D>
        <div className="p-12 text-center">
          <Package className="mx-auto mb-4 h-12 w-12" style={{ color: T.textLight }} />
          <p style={{ color: T.textMid }}>No product data available</p>
        </div>
      </Card3D>
    );
  }

  return (
    <Card3D>
      <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.blue }} />
      <div className="p-6">
        <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
          <Package className="h-5 w-5" style={{ color: T.blue }} />
          Product-wise License Allocation
        </h3>
        <p className="mt-1 text-sm" style={{ color: T.textMid }}>Real-time license distribution across all products</p>
      </div>
      <div className="overflow-x-auto px-6 pb-6">
        <table className="min-w-full">
          <thead>
            <tr style={{ borderBottom: `2px solid ${T.border}` }}>
              {["Product", "Total Pool", "Allocated", "Available", "Utilization"].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid, background: T.skyBg }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map((product, index) => {
              const utilization = product.totalUnits > 0 ? Math.round((product.allocatedUnits / product.totalUnits) * 100) : 0;
              return (
                <tr key={index} className="transition-colors" style={{ borderBottom: `1px solid ${T.border}` }}
                  onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                  onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                >
                  <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full" style={{ background: T.blue }} />
                      <span className="font-bold" style={{ color: T.navy }}>{product.productName}</span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 font-bold" style={{ color: T.navy }}>{product.totalUnits.toLocaleString()}</td>
                  <td className="whitespace-nowrap px-4 py-4 font-bold" style={{ color: "#10b981" }}>{product.allocatedUnits.toLocaleString()}</td>
                  <td className="whitespace-nowrap px-4 py-4 font-semibold" style={{ color: T.cyan }}>{product.availableUnits.toLocaleString()}</td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 w-32 overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(utilization, 100)}%`,
                            background: utilization > 90 ? '#ef4444' : utilization > 70 ? '#f59e0b' : T.blue,
                          }}
                        />
                      </div>
                      <span className="w-12 text-sm font-bold" style={{ color: T.navy }}>{utilization}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card3D>
  );
};

// ============================================================
// DISTRIBUTOR DETAIL MODAL (themed)
// ============================================================
const DistributorDetailModal = ({ distributor, onClose, isChannelPartner }) => {
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (distributor) fetchDetails();
  }, [distributor]);

  const fetchDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const endpoint = isChannelPartner
        ? `/api/dashboard/channel-partner/${distributor.userId}`
        : `/api/dashboard/distributor/${distributor.userId}`;
      const res = await API.get(endpoint);
      setDetails(res.data.data || res.data);
    } catch (error) {
      console.error("Error fetching details:", error);
      setError(error.response?.data?.message || "Failed to fetch details");
    } finally {
      setLoading(false);
    }
  };

  if (!distributor) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}>
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl" style={{ background: T.white, boxShadow: T.shadowLg }}>
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-6" style={{ background: T.white, borderBottom: `2px solid ${T.border}` }}>
          <div className="flex items-center gap-4">
            <div className="rounded-xl p-3" style={{ background: T.skyBg }}>
              <Building2 className="h-6 w-6" style={{ color: T.blue }} />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold" style={{ color: T.navy }}>{distributor.name}</h2>
              <p className="text-sm" style={{ color: T.textMid }}>{distributor.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 transition-colors hover:bg-[#E8F4FA]">
            <X className="h-5 w-5" style={{ color: T.textMid }} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-16">
            <div className="text-center">
              <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-transparent" style={{ borderTopColor: T.blue, borderRightColor: T.cyan }} />
              <p className="mt-4" style={{ color: T.textMid }}>Loading details...</p>
            </div>
          </div>
        ) : error ? (
          <div className="p-12 text-center">
            <div className="mb-2 text-lg font-bold" style={{ color: "#ef4444" }}>Error</div>
            <p style={{ color: T.textMid }}>{error}</p>
            <button onClick={fetchDetails} className="mt-4 rounded-xl px-5 py-2.5 text-sm font-bold text-white" style={{ background: T.blue }}>
              Retry
            </button>
          </div>
        ) : details ? (
          <div className="space-y-6 p-6">
            {/* Summary cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {[
                { label: "Allocated Licenses", val: distributor.allocatedLicenses, c: T.blue },
                { label: "Used Licenses", val: distributor.usedLicenses, c: "#10b981" },
                { label: "Available", val: distributor.availableLicenses, c: T.cyan },
                { label: "Utilization", val: `${distributor.utilizationPercent}%`, c: T.navy },
              ].map(({ label, val, c }, i) => (
                <Card3D key={i} delay={i * 50}>
                  <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: c }} />
                  <div className="p-4">
                    <p className="mb-1 text-xs font-semibold" style={{ color: T.textMid }}>{label}</p>
                    <p className="text-2xl font-extrabold" style={{ color: c }}>{typeof val === "number" ? val.toLocaleString() : val}</p>
                  </div>
                </Card3D>
              ))}
            </div>

            {/* Info cards row */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                { label: "Channel Partners", val: details.channelPartners?.length || 0, icon: Users, c: T.cyan },
                { label: "Total Customers", val: details.totalCustomers || 0, icon: Target, c: "#10b981" },
                { label: "Status", val: "Active", icon: Activity, c: T.blue },
              ].map(({ label, val, icon: Icon, c }, i) => (
                <Card3D key={i}>
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm" style={{ color: T.textMid }}>{label}</p>
                        <p className="text-xl font-extrabold" style={{ color: T.navy }}>{val}</p>
                      </div>
                      <div className="rounded-xl p-2" style={{ background: `${c}20` }}>
                        <Icon className="h-7 w-7" style={{ color: c }} />
                      </div>
                    </div>
                  </div>
                </Card3D>
              ))}
            </div>

            {/* Channel Partner chart */}
            {!isChannelPartner && details.channelPartners && details.channelPartners.length > 0 && (
              <>
                <Card3D>
                  <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: T.blue }} />
                  <div className="p-6">
                    <h3 className="mb-4 flex items-center gap-2 text-base font-extrabold" style={{ color: T.navy }}>
                      <BarChart3 className="h-5 w-5" style={{ color: T.blue }} />
                      Channel Partner License Distribution
                    </h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={details.channelPartners}>
                        <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                        <XAxis dataKey="name" stroke={T.textMid} style={{ fontSize: '12px' }} />
                        <YAxis stroke={T.textMid} style={{ fontSize: '12px' }} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" />
                        <Bar dataKey="allocated" fill={T.blue} radius={[8, 8, 0, 0]} name="Allocated" />
                        <Bar dataKey="used" fill="#10b981" radius={[8, 8, 0, 0]} name="Used" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card3D>

                {/* Partner detail table */}
                <Card3D>
                  <div className="p-6">
                    <h3 className="mb-4 font-extrabold" style={{ color: T.navy }}>Channel Partner Details</h3>
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr style={{ borderBottom: `2px solid ${T.border}` }}>
                            {["Partner", "Allocated", "Used", "Available", "Utilization"].map(h => (
                              <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid, background: T.skyBg }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {details.channelPartners.map((partner, index) => {
                            const available = partner.allocated - partner.used;
                            const utilization = partner.allocated > 0 ? Math.round((partner.used / partner.allocated) * 100) : 0;
                            return (
                              <tr key={index} className="transition-colors" style={{ borderBottom: `1px solid ${T.border}` }}
                                onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                              >
                                <td className="whitespace-nowrap px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                                    <span className="font-bold" style={{ color: T.navy }}>{partner.name}</span>
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 font-semibold" style={{ color: T.navy }}>{partner.allocated}</td>
                                <td className="whitespace-nowrap px-4 py-3 font-bold" style={{ color: "#10b981" }}>{partner.used}</td>
                                <td className="whitespace-nowrap px-4 py-3 font-semibold" style={{ color: T.cyan }}>{available}</td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 w-24 overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                                      <div
                                        className="h-full rounded-full"
                                        style={{
                                          width: `${Math.min(utilization, 100)}%`,
                                          background: utilization > 90 ? '#ef4444' : utilization > 70 ? '#f59e0b' : '#10b981',
                                        }}
                                      />
                                    </div>
                                    <span className="text-sm font-bold" style={{ color: T.navy }}>{utilization}%</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </Card3D>
              </>
            )}

            {/* Customer table for channel partner */}
            {isChannelPartner && details.customers && details.customers.length > 0 && (
              <Card3D>
                <div className="p-6">
                  <h3 className="mb-4 font-extrabold" style={{ color: T.navy }}>Customer Details</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr style={{ borderBottom: `2px solid ${T.border}` }}>
                          {["Customer", "Email", "Allocated", "Used", "Utilization"].map(h => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider" style={{ color: T.textMid, background: T.skyBg }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {details.customers.map((customer, index) => {
                          const utilization = customer.allocated > 0 ? Math.round((customer.used / customer.allocated) * 100) : 0;
                          return (
                            <tr key={index} className="transition-colors" style={{ borderBottom: `1px solid ${T.border}` }}
                              onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-bold" style={{ color: T.navy }}>{customer.name}</td>
                              <td className="whitespace-nowrap px-4 py-3" style={{ color: T.textMid }}>{customer.email}</td>
                              <td className="whitespace-nowrap px-4 py-3 font-semibold" style={{ color: T.navy }}>{customer.allocated}</td>
                              <td className="whitespace-nowrap px-4 py-3 font-bold" style={{ color: "#10b981" }}>{customer.used}</td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <div className="h-2 w-24 overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${Math.min(utilization, 100)}%`,
                                        background: utilization > 90 ? '#ef4444' : utilization > 70 ? '#f59e0b' : '#10b981',
                                      }}
                                    />
                                  </div>
                                  <span className="text-sm font-bold" style={{ color: T.navy }}>{utilization}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card3D>
            )}
          </div>
        ) : (
          <div className="p-12 text-center" style={{ color: T.textMid }}>No details available</div>
        )}
      </div>
    </div>
  );
};

// ============================================================
// DISTRIBUTOR CARD (themed 3D)
// ============================================================
const DistributorCard = ({ distributor, onClick, isChannelPartner }) => {
  const IconComponent = isChannelPartner ? Users : Building2;
  const iconColor = isChannelPartner ? T.cyan : T.blue;
  const iconBg = isChannelPartner ? "#ecfeff" : T.skyBg;

  return (
    <Card3D onClick={() => onClick(distributor, isChannelPartner)}>
      <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: iconColor }} />
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2.5" style={{ background: iconBg, boxShadow: `0 3px 10px ${iconColor}30` }}>
              <IconComponent className="h-5 w-5" style={{ color: iconColor }} />
            </div>
            <div>
              <h3 className="font-bold" style={{ color: T.navy }}>{distributor.name}</h3>
              <p className="text-xs" style={{ color: T.textLight }}>{distributor.email}</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5" style={{ color: T.textLight }} />
        </div>

        <div className="mb-4 grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs" style={{ color: T.textLight }}>Allocated</p>
            <p className="text-lg font-extrabold" style={{ color: T.navy }}>{distributor.allocatedLicenses}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: T.textLight }}>Utilization</p>
            <p className="text-lg font-extrabold" style={{ color: T.blue }}>{distributor.utilizationPercent}%</p>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between text-xs font-semibold" style={{ color: T.textMid }}>
          {!isChannelPartner && <span>{distributor.channelPartners} Partners</span>}
          <span>{distributor.customers} Customers</span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${distributor.utilizationPercent}%`,
              background: distributor.utilizationPercent > 90 ? '#ef4444' :
                distributor.utilizationPercent > 70 ? '#f59e0b' : `linear-gradient(90deg, ${T.blue}, ${T.cyan})`,
            }}
          />
        </div>
      </div>
    </Card3D>
  );
};

// ============================================================
// MAIN: CompanyOverview (themed)
// ============================================================
export default function CompanyOverview() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDistributor, setSelectedDistributor] = useState(null);
  const [isChannelPartnerModal, setIsChannelPartnerModal] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [dateRange, setDateRange] = useState({ start: null, end: null });
  const { selectedProduct } = useProductFilter();

  useEffect(() => {
    fetchDashboard();
  }, [selectedProduct, dateRange]);

  const fetchDashboard = async () => {
    try {
      const params = {
        ...(selectedProduct && { productId: selectedProduct._id }),
        ...(dateRange.start && dateRange.end && { startDate: dateRange.start, endDate: dateRange.end }),
      };
      const res = await API.get("/api/dashboard/overview", { params });
      setDashboard(res?.data?.dashboard || null);
    } catch (error) {
      console.error("Error fetching dashboard:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCardClick = (item, isChannelPartner = false) => {
    setSelectedDistributor(item);
    setIsChannelPartnerModal(isChannelPartner);
  };

  const handleDateChange = (start, end) => setDateRange({ start, end });
  const clearDateFilter = () => setDateRange({ start: null, end: null });

  const handleExport = async (format) => {
    try {
      setShowExportMenu(false);
      const params = {
        ...(selectedProduct && { productId: selectedProduct._id }),
        ...(dateRange.start && dateRange.end && { startDate: dateRange.start, endDate: dateRange.end }),
        format,
      };
      const response = await API.get("/api/dashboard/export", { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      const extension = format === 'excel' ? 'xlsx' : format === 'pdf' ? 'pdf' : 'csv';
      link.setAttribute('download', `dashboard-report-${new Date().toISOString().split('T')[0]}.${extension}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export report. Please try again.');
    }
  };

  const getDateRangeLabel = () => {
    if (!dateRange.start || !dateRange.end) return 'All Time';
    const start = new Date(dateRange.start);
    const end = new Date(dateRange.end);
    return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  };

  const getCurrentDate = () => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date();
    return `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  };

  // ---------- LOADING STATE ----------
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

  if (!dashboard) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8" style={{ background: T.offWhite }}>
        <Card3D className="max-w-md text-center">
          <div className="p-12">
            <BarChart3 className="mx-auto mb-4 h-14 w-14" style={{ color: T.textLight }} />
            <p className="text-lg font-bold" style={{ color: T.navy }}>No data found</p>
            <p className="mt-2 text-sm" style={{ color: T.textMid }}>Dashboard data is not available yet.</p>
          </div>
        </Card3D>
      </div>
    );
  }

  const summary = dashboard.summary || {};
  const distributorDetails = dashboard.distributorDetails || [];
  const channelPartnerDetails = dashboard.channelPartnerDetails || [];
  const productBreakdown = dashboard.productBreakdown || [];
  const allocationBreakdown = dashboard.allocationBreakdown || null;
  const monthlyTrend = dashboard.monthlyTrend || [];
  const hasValidTrendData = monthlyTrend.length > 0 &&
    monthlyTrend.some(item => item.newAllocations > 0 || item.users > 0 || item.distributors > 0 || item.channelPartners > 0 || item.customers > 0);

  return (
    <div className="min-h-screen p-6 lg:p-8" style={{ background: T.offWhite }}>
      {/* ====== HEADER ====== */}
      <div className="mb-8 rounded-2xl relative" style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, boxShadow: T.shadowLg, zIndex: 1 }}>
        <div className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", boxShadow: "0 4px 14px rgba(0,0,0,0.2)" }}>
              <Activity className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-white">Company Dashboard</h1>
              <div className="mt-1 flex items-center gap-2">
                <Building2 className="h-4 w-4" style={{ color: T.cyanSoft }} />
                <span className="text-sm" style={{ color: T.cyanSoft }}>{getCurrentDate()}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowDatePicker(true)}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all"
              style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(6px)", color: T.white, border: "1px solid rgba(255,255,255,0.25)" }}
            >
              <Calendar className="h-4 w-4" />
              {getDateRangeLabel()}
            </button>

            <div className="relative" style={{ zIndex: 9999 }}>
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-all"
                style={{ background: T.blue, boxShadow: `0 4px 14px rgba(14,165,233,0.4)` }}
              >
                <Download className="h-4 w-4" />
                Export Report
              </button>
              {showExportMenu && (
                <>
                  <div 
                    className="fixed inset-0" 
                    style={{ zIndex: 9998 }}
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

      <ActiveProductFilter />

      {/* ====== STAT CARDS ====== */}
      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <EnhancedStatsCard title="Total License Pool" value={summary.totalLicensePool?.toLocaleString() || 0} icon={Package} color="blue" delay={0} />
        <EnhancedStatsCard title="Allocated Licenses" value={summary.allocatedLicenses?.toLocaleString() || 0} subtitle={`${summary.utilizationPercent || 0}% utilized`} icon={TrendingUp} color="green" trend="up" trendValue={`${summary.utilizationPercent || 0}% utilization`} delay={80} />
        <EnhancedStatsCard title="Active Distributors" value={summary.activeDistributors || 0} subtitle={`+${summary.newDistributorsThisMonth || 0} this month`} icon={Users} color="cyan" trend="up" trendValue={`${summary.newDistributorsThisMonth || 0} new`} delay={160} />
        <EnhancedStatsCard title="Total Products" value={summary.totalProducts || 0} subtitle="All software products" icon={Package} color="orange" delay={240} />
      </div>

      {/* ====== SECONDARY STATS ====== */}
      <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {[
          { label: "Channel Partners", val: summary.activeChannelPartners || 0, sub: `+${summary.newChannelPartnersThisMonth || 0} new this month`, icon: UserPlus, c: T.cyan },
          { label: "Active Customers", val: summary.activeCustomers || 0, sub: `+${summary.newCustomersThisMonth || 0} new this month`, icon: Target, c: "#10b981" },
          { label: "Available Licenses", val: ((summary.totalLicensePool || 0) - (summary.allocatedLicenses || 0)).toLocaleString(), sub: "Ready to allocate", icon: Zap, c: T.blue },
        ].map(({ label, val, sub, icon: Icon, c }, i) => (
          <Card3D key={i} delay={i * 70}>
            <div className="absolute left-0 right-0 top-0 h-1 rounded-t-2xl" style={{ background: c }} />
            <div className="p-6">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold" style={{ color: T.textMid }}>{label}</p>
                <div className="rounded-xl p-2" style={{ background: `${c}18` }}>
                  <Icon className="h-5 w-5" style={{ color: c }} />
                </div>
              </div>
              <h3 className="text-2xl font-extrabold" style={{ color: T.navy }}>{val}</h3>
              <p className="mt-1 text-xs" style={{ color: T.textLight }}>{sub}</p>
            </div>
          </Card3D>
        ))}
      </div>

      {/* ====== ALLOCATION DRILL-DOWN ====== */}
      {allocationBreakdown && (
        <div className="mb-8">
          <AllocationDrillDown
            allocationBreakdown={allocationBreakdown}
            distributorDetails={distributorDetails}
            channelPartnerDetails={channelPartnerDetails}
          />
        </div>
      )}

      {/* ====== PRODUCT TABLE ====== */}
      {productBreakdown.length > 0 && (
        <div className="mb-8">
          <ProductAllocationTable products={productBreakdown} />
        </div>
      )}

      {/* ====== CHARTS ====== */}
      {hasValidTrendData ? (
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* License Allocation Activity */}
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.blue }} />
            <div className="p-6">
              <h3 className="mb-1 flex items-center gap-2 text-base font-extrabold" style={{ color: T.navy }}>
                <TrendingUp className="h-5 w-5" style={{ color: T.blue }} />
                License Allocation Activity
              </h3>
              <p className="mb-4 text-sm" style={{ color: T.textMid }}>New licenses allocated across the network each month</p>
              <ResponsiveContainer width="100%" height={350}>
                <ComposedChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                  <XAxis dataKey="month" stroke={T.textMid} style={{ fontSize: '12px' }} />
                  <YAxis stroke={T.textMid} style={{ fontSize: '12px' }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} iconType="circle" />
                  <Bar dataKey="toDistributors" stackId="allocations" fill={T.blue} radius={[0, 0, 0, 0]} name="To Distributors" />
                  <Bar dataKey="toChannelPartners" stackId="allocations" fill="#10b981" radius={[0, 0, 0, 0]} name="To Channel Partners" />
                  <Bar dataKey="toCustomers" stackId="allocations" fill={T.navy} radius={[8, 8, 0, 0]} name="To Customers" />
                  <Line type="monotone" dataKey="newAllocations" stroke={T.cyan} strokeWidth={3} dot={{ fill: T.cyan, r: 5, stroke: T.white, strokeWidth: 2 }} name="Total New Allocations" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card3D>

          {/* Network Growth */}
          <Card3D>
            <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.navy }} />
            <div className="p-6">
              <h3 className="mb-1 flex items-center gap-2 text-base font-extrabold" style={{ color: T.navy }}>
                <BarChart3 className="h-5 w-5" style={{ color: T.navy }} />
                Network Growth by Role
              </h3>
              <p className="mb-4 text-sm" style={{ color: T.textMid }}>User growth breakdown by distributor, channel partner, and customer roles</p>
              <ResponsiveContainer width="100%" height={350}>
                <ComposedChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                  <XAxis dataKey="month" stroke={T.textMid} style={{ fontSize: '12px' }} />
                  <YAxis stroke={T.textMid} style={{ fontSize: '12px' }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} iconType="circle" />
                  <Bar dataKey="distributors" stackId="stack" fill={T.blue} radius={[0, 0, 0, 0]} name="Distributors" />
                  <Bar dataKey="channelPartners" stackId="stack" fill="#10b981" radius={[0, 0, 0, 0]} name="Channel Partners" />
                  <Bar dataKey="customers" stackId="stack" fill={T.navy} radius={[8, 8, 0, 0]} name="Customers" />
                  <Line type="monotone" dataKey="users" stroke={T.cyan} strokeWidth={3} dot={{ fill: T.cyan, r: 4, stroke: T.white, strokeWidth: 2 }} name="Total Users" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card3D>
        </div>
      ) : (
        <Card3D className="mb-8">
          <div className="p-12 text-center">
            <BarChart3 className="mx-auto mb-4 h-14 w-14" style={{ color: T.textLight }} />
            <p className="text-lg font-bold" style={{ color: T.navy }}>No trend data available yet</p>
            <p className="mt-2 text-sm" style={{ color: T.textMid }}>Trend charts will appear once you start allocating licenses</p>
          </div>
        </Card3D>
      )}

      {/* ====== DISTRIBUTOR / CP SCROLLABLE SECTIONS ====== */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Active Distributors */}
        <div>
          <h2 className="mb-2 flex items-center gap-2 text-2xl font-extrabold" style={{ color: T.navy }}>
            <Building2 className="h-6 w-6" style={{ color: T.blue }} />
            Active Distributors
          </h2>
          <p className="mb-4 text-sm" style={{ color: T.textMid }}>Click on any distributor to view detailed information</p>

          {distributorDetails.length > 0 ? (
            <div className="relative">
              <div className="scrollbar-hide snap-x snap-mandatory overflow-x-auto">
                <div className="flex gap-4 pb-4">
                  {distributorDetails.map((distributor, index) => (
                    <div key={distributor.userId || index} className="w-full flex-shrink-0 snap-start">
                      <DistributorCard distributor={distributor} onClick={handleCardClick} isChannelPartner={false} />
                    </div>
                  ))}
                </div>
              </div>
              {distributorDetails.length > 1 && (
                <div className="mt-2 flex justify-center gap-1.5">
                  {distributorDetails.map((_, index) => (
                    <div key={index} className="h-2 w-2 rounded-full" style={{ background: T.blue, opacity: 0.4 }} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Card3D className="text-center">
              <div className="p-8">
                <Building2 className="mx-auto mb-3 h-10 w-10" style={{ color: T.textLight }} />
                <p className="font-semibold" style={{ color: T.textMid }}>No distributors found</p>
                <p className="mt-1 text-sm" style={{ color: T.textLight }}>Allocate licenses to distributors to see them here</p>
              </div>
            </Card3D>
          )}
        </div>

        {/* Active Channel Partners */}
        <div>
          <h2 className="mb-2 flex items-center gap-2 text-2xl font-extrabold" style={{ color: T.navy }}>
            <Users className="h-6 w-6" style={{ color: T.cyan }} />
            Active Channel Partners
          </h2>
          <p className="mb-4 text-sm" style={{ color: T.textMid }}>Click on any channel partner to view detailed information</p>

          {channelPartnerDetails.length > 0 ? (
            <div className="relative">
              <div className="scrollbar-hide snap-x snap-mandatory overflow-x-auto">
                <div className="flex gap-4 pb-4">
                  {channelPartnerDetails.map((partner, index) => (
                    <div key={partner.userId || index} className="w-full flex-shrink-0 snap-start">
                      <DistributorCard distributor={partner} onClick={handleCardClick} isChannelPartner={true} />
                    </div>
                  ))}
                </div>
              </div>
              {channelPartnerDetails.length > 1 && (
                <div className="mt-2 flex justify-center gap-1.5">
                  {channelPartnerDetails.map((_, index) => (
                    <div key={index} className="h-2 w-2 rounded-full" style={{ background: T.cyan, opacity: 0.4 }} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Card3D className="text-center">
              <div className="p-8">
                <Users className="mx-auto mb-3 h-10 w-10" style={{ color: T.textLight }} />
                <p className="font-semibold" style={{ color: T.textMid }}>No channel partners found</p>
                <p className="mt-1 text-sm" style={{ color: T.textLight }}>Allocate licenses to channel partners to see them here</p>
              </div>
            </Card3D>
          )}
        </div>
      </div>

      {/* Distributor Detail Modal */}
      {selectedDistributor && (
        <DistributorDetailModal
          distributor={selectedDistributor}
          onClose={() => { setSelectedDistributor(null); setIsChannelPartnerModal(false); }}
          isChannelPartner={isChannelPartnerModal}
        />
      )}
    </div>
  );
}