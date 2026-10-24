import { TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function StatsCard({
  title,
  value,
  subtitle,
  change,
  trend,
  icon: Icon,
  color = "blue", // Default value
}) {
  const colorClasses = {
    blue: "bg-blue-500",
    green: "bg-green-500",
    cyan: "bg-cyan-500",
    orange: "bg-orange-500",
    purple: "bg-purple-500",
    red: "bg-red-500",
  };

  // Default to blue if color is not in colorClasses
  const bgColor = colorClasses[color] || colorClasses.blue;

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="text-sm text-slate-500">{title}</div>

          {Icon && (
            <div
              className={`w-10 h-10 ${bgColor} rounded-lg flex items-center justify-center`}
            >
              <Icon className="w-5 h-5 text-white" />
            </div>
          )}
        </div>

        <div className="mb-1 text-3xl font-semibold">{value}</div>

        {(subtitle || change) && (
          <div className="flex items-center gap-2 text-sm">
            {change && (
              <span
                className={`flex items-center gap-1 ${
                  trend === "up"
                    ? "text-green-600"
                    : trend === "down"
                    ? "text-red-600"
                    : "text-slate-500"
                }`}
              >
                {trend === "up" && <TrendingUp className="w-4 h-4" />}
                {trend === "down" && <TrendingDown className="w-4 h-4" />}
                {change}
              </span>
            )}

            {subtitle && (
              <>
                {change && <span className="text-slate-500">•</span>}
                <span className="text-slate-500">{subtitle}</span>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}