import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users, Package, TrendingUp, Clock, Download, Filter, Search, AlertCircle,
  ChevronDown, Calendar, X, Activity, Target, Zap, Building2, Eye, Home,
  FileText, BarChart3, Award
} from "lucide-react";
import API from "@/api/axiosInstance";

// ============================================================
// THEME PALETTE (matching company dashboard)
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
// EXPORT MENU (themed)
// ============================================================
const ExportMenu = ({ onExport }) => (
  <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl p-2" style={{ background: T.white, boxShadow: T.shadowLg, border: `1px solid ${T.border}`, zIndex: 9999 }}>
    <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider" style={{ color: T.textLight }}>Export Format</div>
    {[
      { key: 'pdf', icon: Activity, color: "#ef4444", title: "PDF Report", desc: "Formatted document with charts" },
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
// ENHANCED STATS CARD (3D navy/blue theme)
// ============================================================
const EnhancedStatsCard = ({ title, value, subtitle, icon: Icon, color, trend, trendValue, delay = 0 }) => {
  const palette = {
    cyan:   { solid: T.cyan, bg: "#ecfeff", glow: "rgba(34,211,238,0.25)" },
    green:  { solid: "#10b981", bg: "#ecfdf5", glow: "rgba(16,185,129,0.25)" },
    blue:   { solid: T.blue, bg: T.skyBg, glow: "rgba(14,165,233,0.25)" },
    orange: { solid: "#f59e0b", bg: "#fffbeb", glow: "rgba(245,158,11,0.25)" },
  };
  const p = palette[color] || palette.blue;
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingUp : Activity;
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
// PIE CHART (themed)
// ============================================================
const PieChartCustom = ({ allocated, remaining }) => {
  const total = allocated + remaining;
  const allocatedPercent = total === 0 ? 0 : (allocated / total) * 100;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width={200} height={200} className="transform -rotate-90">
          <circle
            cx="100"
            cy="100"
            r={radius}
            stroke="#f3f4f6"
            strokeWidth="24"
            fill="transparent"
          />
          
          <circle
            cx="100"
            cy="100"
            r={radius}
            stroke="url(#greenGradient)"
            strokeWidth="24"
            fill="transparent"
            className="transition-all duration-700"
          />

          <circle
            cx="100"
            cy="100"
            r={radius}
            stroke="url(#blueGradient)"
            strokeWidth="24"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - allocatedPercent / 100)}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />

          <defs>
            <linearGradient id="blueGradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>

            <linearGradient id="greenGradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
        </svg>
        
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-3xl font-bold text-gray-800">{total}</p>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Total</p>
        </div>
      </div>

      <div className="mt-6 space-y-3 w-full">
        <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full"></span>
            <span className="text-sm font-medium text-gray-700">Allocated</span>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-gray-800">{allocated}</p>
            <p className="text-xs text-gray-500">{Math.round(allocatedPercent)}%</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-gradient-to-br from-green-500 to-green-700 rounded-full"></span>
            <span className="text-sm font-medium text-gray-700">Available</span>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-gray-800">{remaining}</p>
            <p className="text-xs text-gray-500">{Math.round(100 - allocatedPercent)}%</p>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// TREND LINE CHART (themed)
// ============================================================
const TrendLineChart = ({ data }) => {
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [selectedPoint, setSelectedPoint] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="text-center py-8" style={{ color: T.textMid }}>
        No trend data available
      </div>
    );
  }

  const maxValue = Math.max(...data.map(d => d.allocations), 1);
  const chartHeight = 250;
  const chartWidth = 700;
  const padding = { top: 30, right: 40, bottom: 50, left: 60 };
  
  const xStep = (chartWidth - padding.left - padding.right) / (data.length - 1 || 1);
  
  const points = data.map((d, i) => {
    const x = padding.left + i * xStep;
    const y = chartHeight - padding.bottom - ((d.allocations / maxValue) * (chartHeight - padding.top - padding.bottom));
    return { x, y, ...d, index: i };
  });

  const pathData = points.map((p, i) => 
    `${i === 0 ? 'M' : 'L'} ${p.x},${p.y}`
  ).join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <div className="relative">
        <svg width={chartWidth} height={chartHeight} className="mx-auto">
          <defs>
            <linearGradient id="lineGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8"/>
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.8"/>
            </linearGradient>
            <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3"/>
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.05"/>
            </linearGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
              <feMerge>
                <feMergeNode in="coloredBlur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
          </defs>

          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
            const y = chartHeight - padding.bottom - (ratio * (chartHeight - padding.top - padding.bottom));
            return (
              <g key={i}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={chartWidth - padding.right}
                  y2={y}
                  stroke="#e5e7eb"
                  strokeWidth="1"
                  strokeDasharray="3,3"
                />
                <text
                  x={padding.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="text-xs fill-gray-500 font-medium"
                >
                  {Math.round(maxValue * ratio)}
                </text>
              </g>
            );
          })}

          {/* Vertical hover line */}
          {hoveredPoint && (
            <line
              x1={hoveredPoint.x}
              y1={padding.top}
              x2={hoveredPoint.x}
              y2={chartHeight - padding.bottom}
              stroke="#3b82f6"
              strokeWidth="1"
              strokeDasharray="5,5"
              opacity="0.5"
            />
          )}

          {/* Area under line */}
          <path
            d={`${pathData} L ${points[points.length - 1].x},${chartHeight - padding.bottom} L ${padding.left},${chartHeight - padding.bottom} Z`}
            fill="url(#areaGradient)"
          />

          {/* Line */}
          <path
            d={pathData}
            fill="none"
            stroke="url(#lineGradient)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-all duration-300"
          />

          {/* Points */}
          {points.map((p, i) => {
            const isHovered = hoveredPoint?.index === i;
            const isSelected = selectedPoint?.index === i;
            const radius = isHovered || isSelected ? 8 : 5;
            
            return (
              <g key={i}>
                {/* Pulse animation for selected point */}
                {isSelected && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="12"
                    fill="#3b82f6"
                    opacity="0.3"
                    className="animate-ping"
                  />
                )}
                
                {/* Main point */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={radius}
                  fill="#fff"
                  stroke={isHovered || isSelected ? "#1d4ed8" : "#3b82f6"}
                  strokeWidth={isHovered || isSelected ? "3" : "2"}
                  className="transition-all duration-200 cursor-pointer hover:drop-shadow-lg"
                  filter={isHovered ? "url(#glow)" : ""}
                  onMouseEnter={() => setHoveredPoint(p)}
                  onMouseLeave={() => setHoveredPoint(null)}
                  onClick={() => setSelectedPoint(selectedPoint?.index === i ? null : p)}
                />
              </g>
            );
          })}

          {/* X-axis labels */}
          {points.map((p, i) => {
            const shouldShow = i % Math.ceil(points.length / 8) === 0 || i === points.length - 1;
            const isHighlighted = hoveredPoint?.index === i || selectedPoint?.index === i;
            
            if (shouldShow) {
              return (
                <text
                  key={i}
                  x={p.x}
                  y={chartHeight - padding.bottom + 25}
                  textAnchor="middle"
                  className={`text-xs transition-all ${
                    isHighlighted ? 'fill-blue-600 font-bold' : 'fill-gray-600'
                  }`}
                >
                  {p.date}
                </text>
              );
            }
            return null;
          })}

          {/* Axes */}
          <line
            x1={padding.left}
            y1={chartHeight - padding.bottom}
            x2={chartWidth - padding.right}
            y2={chartHeight - padding.bottom}
            stroke="#9ca3af"
            strokeWidth="2"
          />
          <line
            x1={padding.left}
            y1={padding.top}
            x2={padding.left}
            y2={chartHeight - padding.bottom}
            stroke="#9ca3af"
            strokeWidth="2"
          />

          {/* Y-axis label */}
          <text
            x={padding.left - 45}
            y={chartHeight / 2}
            textAnchor="middle"
            transform={`rotate(-90, ${padding.left - 45}, ${chartHeight / 2})`}
            className="text-xs fill-gray-600 font-medium"
          >
            Customer Allocations
          </text>
        </svg>

        {/* Interactive Tooltip */}
        {hoveredPoint && (
          <div
            className="absolute bg-white border-2 border-blue-500 rounded-lg shadow-xl p-3 pointer-events-none transition-all duration-200 z-10"
            style={{
              left: `${hoveredPoint.x}px`,
              top: `${hoveredPoint.y - 80}px`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="text-xs font-semibold text-gray-800">{hoveredPoint.date}</div>
            <div className="text-lg font-bold text-blue-600 mt-1">
              {hoveredPoint.allocations} {hoveredPoint.allocations === 1 ? 'customer' : 'customers'}
            </div>
            {hoveredPoint.index > 0 && (
              <div className={`text-xs mt-1 font-semibold ${
                hoveredPoint.allocations > points[hoveredPoint.index - 1].allocations 
                  ? 'text-green-600' 
                  : hoveredPoint.allocations < points[hoveredPoint.index - 1].allocations
                  ? 'text-red-600'
                  : 'text-gray-500'
              }`}>
                {hoveredPoint.allocations > points[hoveredPoint.index - 1].allocations && '↑ '}
                {hoveredPoint.allocations < points[hoveredPoint.index - 1].allocations && '↓ '}
                {hoveredPoint.allocations === points[hoveredPoint.index - 1].allocations && '→ '}
                {Math.abs(hoveredPoint.allocations - points[hoveredPoint.index - 1].allocations)} from previous day
              </div>
            )}
          </div>
        )}

        {/* Click instruction */}
        <div className="text-center mt-4 text-xs text-gray-500">
          Hover over points for details • Click to pin/unpin
        </div>
      </div>
    </div>
  );
};

// ============================================================
// PRODUCT DETAIL MODAL
// ============================================================
const ProductDetailModal = ({ product, onClose, licenses }) => {
  if (!product) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,42,68,0.55)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-2xl rounded-2xl" style={{ background: T.white, boxShadow: T.shadowLg, maxHeight: '90vh', overflow: 'hidden' }}>
        {/* Header */}
        <div className="flex items-center justify-between p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center gap-3">
            <div className="rounded-lg p-3" style={{ background: T.skyBg }}>
              <Package className="h-6 w-6" style={{ color: T.blue }} />
            </div>
            <div>
              <h3 className="text-xl font-bold" style={{ color: T.navy }}>{product.productName}</h3>
              <p className="text-sm" style={{ color: T.textMid }}>License Details & Breakdown</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 transition-colors hover:bg-[#E8F4FA]">
            <X className="h-5 w-5" style={{ color: T.textMid }} />
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4 p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
          {/* Total Units Card */}
          <div className="relative rounded-xl overflow-hidden" style={{ background: T.white, border: `1px solid ${T.border}` }}>
            <div className="absolute left-0 right-0 top-0 h-1" style={{ background: "#22D3EE" }} />
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold" style={{ color: T.navy }}>Total Units</p>
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#E0F2FE" }}>
                  <Package className="h-5 w-5" style={{ color: "#22D3EE" }} />
                </div>
              </div>
              <p className="text-3xl font-extrabold" style={{ color: T.navy }}>{product.totalUnits}</p>
            </div>
          </div>

          {/* Allocated Card */}
          <div className="relative rounded-xl overflow-hidden" style={{ background: T.white, border: `1px solid ${T.border}` }}>
            <div className="absolute left-0 right-0 top-0 h-1" style={{ background: "#21933d" }} />
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold" style={{ color: T.navy }}>Allocated</p>
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#FEE2E2" }}>
                  <Activity className="h-5 w-5" style={{ color: "#21933d" }} />
                </div>
              </div>
              <p className="text-3xl font-extrabold" style={{ color: T.navy }}>{product.allocatedUnits}</p>
            </div>
          </div>

          {/* Available Card */}
          <div className="relative rounded-xl overflow-hidden" style={{ background: T.white, border: `1px solid ${T.border}` }}>
            <div className="absolute left-0 right-0 top-0 h-1" style={{ background: "#F59E0B" }} />
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold" style={{ color: T.navy }}>Available</p>
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#FEF3C7" }}>
                  <TrendingUp className="h-5 w-5" style={{ color: "#F59E0B" }} />
                </div>
              </div>
              <p className="text-3xl font-extrabold" style={{ color: T.navy }}>{product.availableUnits}</p>
            </div>
          </div>
        </div>

        {/* License Types Breakdown */}
        <div className="p-6 overflow-y-auto" style={{ maxHeight: '50vh' }}>
          <h4 className="text-sm font-bold mb-4" style={{ color: T.navy }}>License Types</h4>
          
          {licenses && licenses.length > 0 ? (
            <div className="space-y-3">
              {licenses.map((license, index) => {
                const utilization = license.totalUnits > 0 
                  ? Math.round((license.allocatedUnits / license.totalUnits) * 100) 
                  : 0;

                return (
                  <div key={index} className="rounded-xl p-4 transition-all hover:shadow-md" style={{ background: T.offWhite, border: `1px solid ${T.border}` }}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: T.blue }}>
                          <FileText className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="font-bold" style={{ color: T.navy }}>{license.licenseTypeName}</p>
                          <p className="text-xs" style={{ color: T.textLight }}>ID: {license.licenseId.slice(0, 8)}...</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold" style={{ color: T.blue }}>{license.allocatedUnits}/{license.totalUnits}</p>
                        <p className="text-xs" style={{ color: T.textMid }}>{utilization}% used</p>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}15` }}>
                      <div 
                        className="h-full rounded-full transition-all duration-500"
                        style={{ 
                          width: `${utilization}%`, 
                          background: utilization > 90 ? "#ef4444" : utilization > 70 ? "#f59e0b" : T.blue
                        }}
                      />
                    </div>

                    {/* Additional Details */}
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3 w-3" style={{ color: T.textLight }} />
                        <span style={{ color: T.textMid }}>Created: {new Date(license.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Activity className="h-3 w-3" style={{ color: T.textLight }} />
                        <span style={{ color: T.textMid }}>Status: {license.status || 'Active'}</span>
                      </div>
                    </div>

                    {license.expiryDate && (
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <Calendar className="h-3 w-3" style={{ color: T.textLight }} />
                        <span style={{ color: T.textMid }}>Expires: {new Date(license.expiryDate).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8">
              <Package className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
              <p className="text-sm" style={{ color: T.textMid }}>No license details available</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end p-6" style={{ borderTop: `1px solid ${T.border}` }}>
          <button
            onClick={onClose}
            className="rounded-xl px-6 py-2.5 text-sm font-bold text-white transition-all"
            style={{ background: T.blue, boxShadow: "0 4px 14px rgba(14,165,233,0.4)" }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// MAIN: ChannelPartnerDashboard
// ============================================================
export default function ChannelPartnerDashboard({ user }) {
  const [stats, setStats] = useState({});
  const [usage, setUsage] = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState("customer");
  const [dateRange, setDateRange] = useState({ start: null, end: null });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productLicenses, setProductLicenses] = useState([]);
  const [showProductDetail, setShowProductDetail] = useState(false);

  useEffect(() => {
    loadDashboard();
  }, [dateRange.start, dateRange.end]);

  async function loadDashboard() {
    try {
      setLoading(true);
      const params = {
        ...(dateRange.start && dateRange.end && { 
          startDate: dateRange.start, 
          endDate: dateRange.end 
        }),
      };
      const res = await API.get(`/api/dashboard/overview`, { params });
      const data = res.data.dashboard;

      setStats(data.summary);
      setUsage(data.customerUsage || []);
      setTrendData(data.trendData || []);
      
      // ✅ Get product data directly from dashboard API
      setProducts(data.productLicenses || []);
      
      console.log('📦 Product Licenses:', data.productLicenses);
    } catch (err) {
      console.error("CP Dashboard Error:", err);
    } finally {
      setLoading(false);
    }
  }

  // ✅ NEW FUNCTION: Fetch Product License Details
  const handleProductClick = async (product) => {
  try {
      console.log('🎯 Product clicked:', product);
      console.log('📝 Product name being sent:', product.productName);
      
      setSelectedProduct(product);
      setShowProductDetail(true);
      setProductLicenses([]);

      const encodedName = encodeURIComponent(product.productName);
      console.log('🔗 Encoded name:', encodedName);
      
      const res = await API.get(`/api/dashboard/product-licenses/${encodedName}`);
      console.log('✅ Full Response:', res.data);
      console.log('📊 Licenses received:', res.data.licenses?.length || 0);
      
      if (res.data.debug) {
        console.log('🐛 Debug info:', res.data.debug);
      }
      
      setProductLicenses(res.data.licenses || []);
    } catch (err) {
      console.error("❌ Error fetching product licenses:", err);
      console.error("Error response:", err.response?.data);
      setProductLicenses([]);
    }
  };

  // Export functionality
  const handleExport = async (format) => {
    try {
      setShowExportMenu(false);
      
      if (format === 'csv') {
        // CSV export
        const headers = ["Customer", "Email", "Allocated", "Used", "Available", "Utilization (%)", "Status"];
        
        const rows = usage.map(row => {
          const available = row.allocated - row.currentUsage;
          const status = row.currentUsage > row.allocated ? "Over Limit" : "Active";
          
          return [
            row.user,
            row.email || "N/A",
            row.allocated,
            row.currentUsage,
            available,
            row.utilization,
            status
          ];
        });

        const csvContent = [
          headers.join(","),
          ...rows.map(row => row.join(","))
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        
        link.setAttribute("href", url);
        link.setAttribute("download", `channel_partner_report_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = "hidden";
        
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        // PDF and Excel export via API
        const params = {
          ...(dateRange.start && dateRange.end && { startDate: dateRange.start, endDate: dateRange.end }),
          format,
        };
        const response = await API.get("/api/dashboard/export", { params, responseType: 'blob' });
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        const extension = format === 'excel' ? 'xlsx' : format === 'pdf' ? 'pdf' : 'csv';
        link.setAttribute('download', `channel_partner_report_${new Date().toISOString().split('T')[0]}.${extension}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export report. Please try again.');
    }
  };

  // Filter and sort logic
  const filteredUsage = usage
    .filter(row => {
      const matchesSearch = row.user.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (row.email && row.email.toLowerCase().includes(searchTerm.toLowerCase()));
      const status = row.currentUsage > row.allocated ? "over" : "active";
      const matchesFilter = filterStatus === "all" || 
        (filterStatus === "over" && status === "over") ||
        (filterStatus === "active" && status === "active");
      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => {
      if (sortBy === "customer") return a.user.localeCompare(b.user);
      if (sortBy === "allocated") return b.allocated - a.allocated;
      if (sortBy === "utilization") return b.utilization - a.utilization;
      return 0;
    });

  const getCurrentDate = () => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date();
    return `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  };

  const handleDateChange = (start, end) => setDateRange({ start, end });
  const clearDateFilter = () => setDateRange({ start: null, end: null });

  const getDateRangeLabel = () => {
    if (!dateRange.start || !dateRange.end) return 'All Time';
    const start = new Date(dateRange.start);
    const end = new Date(dateRange.end);
    return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  };

  // ========== LOADING STATE ==========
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

  if (!stats) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8" style={{ background: T.offWhite }}>
        <Card3D className="max-w-md text-center">
          <div className="p-12">
            <Package className="mx-auto mb-4 h-14 w-14" style={{ color: T.textLight }} />
            <p className="text-lg font-bold" style={{ color: T.navy }}>No data found</p>
          </div>
        </Card3D>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 lg:p-8" style={{ background: T.offWhite }}>
      {/* ====== HEADER ====== */}
      <div className="mb-8 rounded-2xl relative" style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, boxShadow: T.shadowLg, zIndex: 1 }}>
        <div className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", boxShadow: "0 4px 14px rgba(0,0,0,0.2)" }}>
              <Users className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-white">Channel Partner Dashboard</h1>
              <div className="mt-1 flex items-center gap-2">
                <Building2 className="h-4 w-4" style={{ color: T.cyanSoft }} />
                <span className="text-sm" style={{ color: T.cyanSoft }}>{user?.organization || getCurrentDate()}</span>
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

      {/* ====== SUMMARY CARDS ====== */}
      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <EnhancedStatsCard
          title="License Balance"
          value={stats.licenseBalance || 0}
          subtitle="Available for allocation"
          icon={Package}
          color="cyan"
          delay={0}
        />

        <EnhancedStatsCard
          title="Allocated Licenses"
          value={stats.totalAllocated || 0}
          subtitle={`${stats.utilizationPercent || 0}% overall utilization`}
          icon={TrendingUp}
          color="green"
          trend="up"
          trendValue={`${stats.utilizationPercent || 0}%`}
          delay={80}
        />

        <EnhancedStatsCard
          title="Active Customers"
          value={stats.activeCustomers || 0}
          subtitle="Currently using licenses"
          icon={Users}
          color="blue"
          delay={160}
        />

        <EnhancedStatsCard
          title="Pending Requests"
          value={stats.pendingRequests || 0}
          subtitle="Awaiting your approval"
          icon={Clock}
          color="orange"
          delay={240}
        />
      </div>

      {/* ====== TREND CHART ====== */}
      <Card3D className="mb-8">
        <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: `linear-gradient(90deg, ${T.navy}, ${T.blue}, ${T.cyan})` }} />
        <div className="p-6">
          <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
            <Activity className="h-5 w-5" style={{ color: T.blue }} />
            Customer Allocation Trends {dateRange.start && dateRange.end ? `(${getDateRangeLabel()})` : ''}
          </h3>
          <p className="mt-1 text-sm" style={{ color: T.textMid }}>Track customer growth and license allocation over time</p>
        </div>
        <div className="px-6 pb-6">
          <TrendLineChart data={trendData} />
        </div>
      </Card3D>

      {/* ====== CHARTS ROW ====== */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Pie Chart */}
        <Card3D className="lg:col-span-1">
          <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.blue }} />
          <div className="p-6">
            <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
              <Package className="h-5 w-5" style={{ color: T.blue }} />
              License Distribution
            </h3>
            <p className="mt-1 text-sm" style={{ color: T.textMid }}>Allocated vs available licenses</p>
          </div>
          <div className="px-6 pb-6">
            <PieChartCustom
              allocated={stats.totalAllocated || 0}
              remaining={stats.licenseBalance || 0}
            />
          </div>
        </Card3D>

        {/* Top Performers */}
        <Card3D className="lg:col-span-1">
          <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: "#f59e0b" }} />
          <div className="p-6">
            <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
              <Award className="h-5 w-5" style={{ color: "#f59e0b" }} />
              Top Performers
            </h3>
            <p className="mt-1 text-sm" style={{ color: T.textMid }}>Customers by license usage</p>
          </div>
          <div className="px-6 pb-6">
            {usage.length > 0 ? (
              <div className="space-y-3">
                {usage
                  .sort((a, b) => b.allocated - a.allocated)
                  .slice(0, 5)
                  .map((customer, index) => {
                    const utilizationPercent = customer.allocated > 0 
                      ? Math.round((customer.currentUsage / customer.allocated) * 100) 
                      : 0;
                    
                    return (
                      <div key={index} className="flex items-center gap-3 rounded-xl p-3 transition-all hover:bg-[#E8F4FA]">
                        <div 
                          className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white"
                          style={{ 
                            background: index === 0 ? '#f59e0b' : index === 1 ? '#10b981' : index === 2 ? T.blue : T.textMid 
                          }}
                        >
                          {index + 1}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold" style={{ color: T.navy }}>{customer.user}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-bold" style={{ color: T.blue }}>{utilizationPercent}%</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="py-8 text-center">
                <Award className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
                <p className="text-sm" style={{ color: T.textMid }}>No customer data available</p>
              </div>
            )}
          </div>
        </Card3D>

        {/* Product Licenses */}
        <Card3D className="lg:col-span-1">
          <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: T.blue }} />
          <div className="p-6">
            <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
              <Package className="h-5 w-5" style={{ color: T.blue }} />
              Product Licenses
            </h3>
            <p className="mt-1 text-sm" style={{ color: T.textMid }}>Click for detailed breakdown</p>
          </div>
          <div className="px-6 pb-6">
            {products && products.length > 0 ? (
              <div className="space-y-4">
                {products.map((product, index) => {
                  const utilization = product.totalUnits > 0 
                    ? Math.round((product.allocatedUnits / product.totalUnits) * 100) 
                    : 0;
                  
                  return (
                    <div 
                      key={index} 
                      className="rounded-xl p-4 cursor-pointer transition-all hover:shadow-lg" 
                      style={{ background: T.skyBg }}
                      onClick={() => handleProductClick(product)}
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="rounded-lg p-2" style={{ background: T.blue }}>
                            <Package className="h-4 w-4 text-white" />
                          </div>
                          <div>
                            <p className="font-bold" style={{ color: T.navy }}>{product.productName}</p>
                            <p className="text-xs" style={{ color: T.textLight }}>Click to view details</p>
                          </div>
                        </div>
                        <p className="text-2xl font-extrabold" style={{ color: T.blue }}>{product.availableUnits}</p>
                      </div>
                      
                      <div className="mb-2 flex justify-between text-xs">
                        <span style={{ color: T.textMid }}>Allocated: {product.allocatedUnits}</span>
                        <span style={{ color: T.textMid }}>Total: {product.totalUnits}</span>
                      </div>
                      
                      <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: `${T.blue}20` }}>
                        <div 
                          className="h-full rounded-full transition-all duration-500"
                          style={{ 
                            width: `${utilization}%`, 
                            background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` 
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center">
                <Package className="mx-auto mb-2 h-12 w-12" style={{ color: T.textLight }} />
                <p className="text-sm" style={{ color: T.textMid }}>No product data available</p>
              </div>
            )}
          </div>
        </Card3D>
      </div>

      {/* ====== CUSTOMER TABLE ====== */}
      <Card3D>
        <div className="absolute left-0 right-0 top-0 h-1.5 rounded-t-2xl" style={{ background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="p-6" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-extrabold" style={{ color: T.navy }}>
                <Users className="h-5 w-5" style={{ color: T.blue }} />
                Customer License Usage
              </h3>
              <p className="mt-1 text-sm" style={{ color: T.textMid }}>Monitor and manage customer allocations</p>
            </div>
            
            <div className="flex gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4" style={{ color: T.textLight }} />
                <input
                  type="text"
                  placeholder="Search customers..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 rounded-lg text-sm focus:outline-none transition-all"
                  style={{ border: `2px solid ${T.border}`, color: T.textDark }}
                  onFocus={(e) => e.target.style.borderColor = T.blue}
                  onBlur={(e) => e.target.style.borderColor = T.border}
                />
              </div>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-4 py-2 rounded-lg text-sm focus:outline-none transition-all"
                style={{ border: `2px solid ${T.border}`, color: T.textDark }}
                onFocus={(e) => e.target.style.borderColor = T.blue}
                onBlur={(e) => e.target.style.borderColor = T.border}
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="over">Over Limit</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-4 py-2 rounded-lg text-sm focus:outline-none transition-all"
                style={{ border: `2px solid ${T.border}`, color: T.textDark }}
                onFocus={(e) => e.target.style.borderColor = T.blue}
                onBlur={(e) => e.target.style.borderColor = T.border}
              >
                <option value="customer">Sort by Name</option>
                <option value="allocated">Sort by Allocated</option>
                <option value="utilization">Sort by Utilization</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr style={{ borderBottom: `2px solid ${T.border}`, background: T.skyBg }}>
                {["Customer", "Allocated", "Used", "Available", "Utilization", "Status"].map(
                  (header) => (
                    <th
                      key={header}
                      className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider"
                      style={{ color: T.textMid }}
                    >
                      {header}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody>
              {filteredUsage.map((row, i) => {
                const status = row.currentUsage > row.allocated ? "Over Limit" : "Active";
                const available = row.allocated - row.currentUsage;

                return (
                  <tr
                    key={i}
                    className="transition-colors"
                    style={{ borderBottom: `1px solid ${T.border}` }}
                    onMouseEnter={(e) => e.currentTarget.style.background = T.skyBg}
                    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold" style={{ background: `linear-gradient(135deg, ${T.blue}, ${T.cyan})` }}>
                          {row.user.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold" style={{ color: T.navy }}>{row.user}</p>
                          <span className="text-xs rounded-full px-2 py-1" style={{ background: T.skyBg, color: T.textMid }}>
                            {row.email || row.role}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4 font-medium" style={{ color: T.navy }}>{row.allocated}</td>
                    <td className="px-6 py-4 font-medium" style={{ color: T.navy }}>{row.currentUsage}</td>
                    <td className="px-6 py-4">
                      <span className={available < 0 ? "font-semibold" : ""} style={{ color: available < 0 ? "#ef4444" : T.navy }}>
                        {available}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 rounded-full h-2 max-w-[100px]" style={{ background: `${T.blue}20` }}>
                          <div
                            className="h-2 rounded-full transition-all"
                            style={{
                              width: `${Math.min(row.utilization, 100)}%`,
                              background: row.utilization > 100 ? "#ef4444" : 
                                row.utilization > 90 ? "#f59e0b" : "#10b981"
                            }}
                          ></div>
                        </div>
                        <span className="text-sm font-semibold" style={{ color: T.navy }}>{row.utilization}%</span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className="px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1"
                        style={{
                          background: status === "Over Limit" ? "#fee2e2" : "#d1fae5",
                          color: status === "Over Limit" ? "#dc2626" : "#059669"
                        }}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ background: status === "Over Limit" ? "#dc2626" : "#059669" }}></span>
                        {status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredUsage.length === 0 && (
          <div className="text-center py-12">
            <Users className="mx-auto mb-3 h-12 w-12" style={{ color: T.textLight }} />
            <p style={{ color: T.textMid }}>No customers found matching your criteria</p>
          </div>
        )}
      </Card3D>

      {/* ✅ PRODUCT DETAIL MODAL */}
      {showProductDetail && (
        <ProductDetailModal 
          product={selectedProduct} 
          licenses={productLicenses}
          onClose={() => {
            setShowProductDetail(false);
            setSelectedProduct(null);
            setProductLicenses([]);
          }}
        />
      )}
    </div>
  );
}