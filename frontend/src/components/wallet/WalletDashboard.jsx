import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import API from "@/api/axiosInstance";
import { money } from "@/lib/commission";

const RANGES = [["month", "This month"], ["quarter", "This quarter"], ["fy", "This financial year"], ["lastfy", "Last financial year"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Tile({ label, value, hint, tone = "text-gray-900" }) {
  return (
    <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

// A partner's numbers: what they sold, renewed and passed on, for a period
export default function WalletDashboard() {
  const [range, setRange] = useState("month");
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/wallet/dashboard?range=${range}`)
      .then(({ data: d }) => !cancelled && setData({ ...d, forRange: range }))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load your numbers"));
    return () => {
      cancelled = true;
    };
  }, [range]);

  const renewalsTotal = data ? data.renewalsBeforeExpiry + data.renewalsAfterExpiry : 0;
  const onTime = renewalsTotal ? Math.round((data.renewalsBeforeExpiry / renewalsTotal) * 100) : null;
  const chart = (data?.monthly || []).map((m) => ({ ...m, label: `${MONTHS[Number(m.month.slice(5, 7)) - 1]} ${m.month.slice(2, 4)}` }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Period">
        {RANGES.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={range === v} onClick={() => setRange(v)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${range === v ? "border-sky-600 bg-sky-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            {l}
          </button>
        ))}
      </div>

      {!data || data.forRange !== range ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="New customers" value={money(data.newRevenue)} hint={`${data.newActivations} activation${data.newActivations === 1 ? "" : "s"}`} />
            <Tile label="Renewals" value={money(data.renewalRevenue)} hint={`${data.renewals} renewal${data.renewals === 1 ? "" : "s"}${onTime !== null ? ` · ${onTime}% before expiry` : ""}`} />
            <Tile label="Users sold" value={data.usersSold.toLocaleString("en-IN")} hint={data.upgradeRevenue || data.seatsRevenue ? `Upgrades and extra users ${money(data.upgradeRevenue + data.seatsRevenue)}` : null} />
            <Tile label="Credit" value={money(data.balance)} hint={`${money(data.creditAdded)} added in the period`} tone={data.balance < 0 ? "text-red-600" : "text-emerald-700"} />
          </div>

          {data.network && (
            <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
              <div className="mb-3 text-sm font-semibold text-gray-900">Your channel partners ({data.network.channelPartners})</div>
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                <div><div className="text-xs text-gray-500">Credit passed on</div><div className="text-lg font-semibold">{money(data.network.transferred)}</div></div>
                <div><div className="text-xs text-gray-500">Your margin on it</div><div className="text-lg font-semibold text-emerald-700">{money(data.network.margin)}</div></div>
                <div><div className="text-xs text-gray-500">Still to be paid to you</div><div className={`text-lg font-semibold ${data.network.owed ? "text-amber-700" : ""}`}>{money(data.network.owed)}</div></div>
                <div><div className="text-xs text-gray-500">They sold</div><div className="text-lg font-semibold">{money(data.network.cpRevenue)}</div></div>
                <div><div className="text-xs text-gray-500">Their activations</div><div className="text-lg font-semibold">{data.network.cpActivations}</div></div>
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
              <div className="mb-2 text-sm font-semibold text-gray-900">By month</div>
              {chart.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-500">No activations in this period.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                    <XAxis dataKey="label" tick={{ fontSize: "0.75rem" }} />
                    <YAxis tick={{ fontSize: "0.75rem" }} tickFormatter={(v) => money(v, true)} width={60} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Legend wrapperStyle={{ fontSize: "0.75rem" }} />
                    <Bar dataKey="activation" name="New" stackId="a" fill="var(--chart-1)" />
                    <Bar dataKey="renewal" name="Renewals" stackId="a" fill="var(--chart-2)" />
                    <Bar dataKey="upgrade" name="Upgrades" stackId="a" fill="var(--chart-3)" />
                    <Bar dataKey="seats" name="Extra users" stackId="a" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
              <div className="mb-2 text-sm font-semibold text-gray-900">By sales person</div>
              {data.bySalesPerson.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-500">Nothing sold in this period.</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {data.bySalesPerson.map((s) => (
                    <li key={s.id || "none"} className="flex items-center justify-between py-2">
                      <span className={s.id ? "text-gray-900" : "text-gray-500"}>{s.name}</span>
                      <span className="tabular-nums text-gray-700">{money(s.amount)} · {s.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
