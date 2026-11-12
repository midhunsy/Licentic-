import { useId } from "react";
import { BarChart3 } from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, AreaChart, Area, Legend, LabelList,
} from "recharts";

import { inr, inrShort } from "@/lib/format";

const tooltipStyle = { borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 8px 24px rgb(15 23 42 / .12)", fontSize: "0.75rem", padding: "8px 10px" };

// One chart, drawn as bar / horizontal bar / pie / donut / line / area from the same rows
export default function ChartView({ data, type, nameKey = "name", valueKey = "value", palette, colorOf, onPick, money, options = {}, height = 250, accent = "var(--accent)" }) {
  const gradientId = useId().replace(/:/g, "");
  const opts = { legend: true, labels: false, smooth: true, animate: true, grid: true, ...options };
  if (!data?.length || data.every((d) => !Number(d[valueKey]))) {
    return (
      <div className="flex flex-col items-center justify-center text-center text-sm text-gray-400 gap-2" style={{ height }}>
        <BarChart3 className="h-8 w-8 opacity-40" />
        Nothing to show for this period yet.
      </div>
    );
  }
  const fmt = (v) => (money ? inr(v) : Number(v).toLocaleString("en-IN"));
  const fmtAxis = (v) => (money ? inrShort(v) : Number(v).toLocaleString("en-IN"));
  const color = (d, i) => colorOf?.(d, i) || palette[i % palette.length];
  const pick = onPick ? (d) => onPick(d?.payload || d) : undefined;
  const cursor = onPick ? "pointer" : undefined;
  const tooltip = <Tooltip formatter={(v) => [fmt(v), money ? "Net revenue" : "Count"]} contentStyle={tooltipStyle} cursor={{ fill: "rgb(148 163 184 / .12)" }} />;
  const grid = opts.grid ? <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} /> : null;
  const curve = opts.smooth ? "monotone" : "linear";

  if (type === "pie" || type === "donut") {
    const total = data.reduce((n, d) => n + Number(d[valueKey] || 0), 0);
    return (
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data} dataKey={valueKey} nameKey={nameKey}
              innerRadius={type === "donut" ? "58%" : 0} outerRadius="82%" paddingAngle={type === "donut" ? 2 : 0} cornerRadius={type === "donut" ? 4 : 0}
              isAnimationActive={opts.animate} onClick={pick} cursor={cursor} stroke="#fff" strokeWidth={2}
              label={opts.labels ? ({ percent }) => `${Math.round(percent * 100)}%` : false} labelLine={false}
            >
              {data.map((d, i) => <Cell key={i} fill={color(d, i)} />)}
            </Pie>
            {tooltip}
            {opts.legend && <Legend verticalAlign="bottom" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "0.75rem", textTransform: "capitalize" }} />}
          </PieChart>
        </ResponsiveContainer>
        {type === "donut" && (
          <div className="absolute inset-x-0 pointer-events-none flex flex-col items-center" style={{ top: opts.legend ? "38%" : "44%" }}>
            <span className="text-xl font-semibold text-gray-900 leading-none">{money ? inrShort(total) : total.toLocaleString("en-IN")}</span>
            <span className="text-[0.6875rem] text-gray-500 mt-1">total</span>
          </div>
        )}
      </div>
    );
  }

  if (type === "line" || type === "area") {
    const Chart = type === "area" ? AreaChart : LineChart;
    return (
      <ResponsiveContainer width="100%" height={height}>
        <Chart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={0.35} />
              <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {grid}
          <XAxis dataKey={nameKey} tick={{ fontSize: "0.6875rem", fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: "0.6875rem", fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={fmtAxis} width={money ? 56 : 36} />
          {tooltip}
          {type === "area" ? (
            <Area type={curve} dataKey={valueKey} stroke={accent} strokeWidth={2.5} fill={`url(#${gradientId})`} isAnimationActive={opts.animate} dot={{ r: 3, fill: accent }} activeDot={{ r: 6, onClick: (_, e) => pick?.(e?.payload) }}>
              {opts.labels && <LabelList dataKey={valueKey} position="top" fontSize={11} formatter={fmtAxis} />}
            </Area>
          ) : (
            <Line type={curve} dataKey={valueKey} stroke={accent} strokeWidth={2.5} isAnimationActive={opts.animate} dot={{ r: 3, fill: accent }} activeDot={{ r: 6 }}>
              {opts.labels && <LabelList dataKey={valueKey} position="top" fontSize={11} formatter={fmtAxis} />}
            </Line>
          )}
        </Chart>
      </ResponsiveContainer>
    );
  }

  const horizontal = type === "hbar";
  const longest = Math.max(...data.map((d) => String(d[nameKey] ?? "").length));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 12, right: horizontal ? 28 : 8, left: 0, bottom: 0 }}>
        {opts.grid && <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={horizontal} horizontal={!horizontal} />}
        {horizontal ? (
          <>
            <XAxis type="number" tick={{ fontSize: "0.6875rem", fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={fmtAxis} />
            <YAxis type="category" dataKey={nameKey} interval={0} tick={{ fontSize: "0.6875rem", fill: "#334155" }} axisLine={false} tickLine={false} width={Math.min(130, Math.max(60, longest * 6.5))} />
          </>
        ) : (
          <>
            <XAxis dataKey={nameKey} tick={{ fontSize: "0.6875rem", fill: "#64748b" }} axisLine={false} tickLine={false} interval={0} angle={data.length > 6 ? -25 : 0} textAnchor={data.length > 6 ? "end" : "middle"} height={data.length > 6 ? 54 : 28} />
            <YAxis tick={{ fontSize: "0.6875rem", fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={fmtAxis} width={money ? 56 : 36} />
          </>
        )}
        {tooltip}
        <Bar dataKey={valueKey} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={horizontal ? 22 : 44} isAnimationActive={opts.animate} onClick={pick} cursor={cursor}>
          {data.map((d, i) => <Cell key={i} fill={colorOf || palette.length > 1 ? color(d, i) : accent} />)}
          {opts.labels && <LabelList dataKey={valueKey} position={horizontal ? "right" : "top"} fontSize={11} fill="#334155" formatter={fmtAxis} />}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
