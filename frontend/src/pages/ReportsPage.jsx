import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Loader2, KeyRound, Users, CalendarClock, RefreshCw, IndianRupee, Gauge, AlertTriangle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { canOpenLicenseExplorer, effectiveRole } from "@/lib/access";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
};

function Kpi({ icon: Icon, label, value, hint, to }) {
  const body = (
    <Card className={to ? "hover:border-blue-300 transition-colors" : ""}>
      <CardContent className="pt-5">
        <div className="flex items-center gap-2 text-xs text-gray-500"><Icon className="h-4 w-4" />{label}</div>
        <div className="text-2xl font-semibold text-gray-900 mt-1">{value}</div>
        {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

// A link when `enabled`, plain text otherwise
function ExLink({ enabled, to, ...rest }) {
  return enabled ? <Link to={to} {...rest} /> : <span {...rest} />;
}

// Organization-wide (or platform-wide for the admin) license, revenue and partner reporting
export default function ReportsPage() {
  const { user } = useAuth();
  const isAdmin = effectiveRole(user) === "admin";
  // Figures link into License Explorer only for people who can open it
  const explore = canOpenLicenseExplorer(user);
  const ex = (to) => (explore ? to : undefined);
  const [filters, setFilters] = useState({ productId: "", organizationId: "", months: "12" });
  const [options, setOptions] = useState({ products: [], organizations: [] });
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      API.get("/api/product").then(({ data: d }) => d.products || []).catch(() => []),
      isAdmin ? API.get("/api/organizations").then(({ data: d }) => d.organizations || []).catch(() => []) : Promise.resolve([]),
    ]).then(([products, organizations]) => !cancelled && setOptions({ products, organizations }));
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
    API.get(`/api/reports/summary?${q}`)
      .then(({ data: d }) => !cancelled && setData(d))
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load reports"));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const thisMonth = data?.revenue?.find((r) => r.month === new Date().toISOString().slice(0, 7));
  const totalNet = (data?.revenue || []).reduce((n, r) => n + r.net, 0);
  const active = data?.licenses?.byStatus?.active || 0;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Reports</h1>
          <p className="text-sm text-gray-500">Licenses, renewals, revenue, usage and partners{isAdmin ? " across all organizations" : ""}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.productId} onChange={(e) => setFilters({ ...filters, productId: e.target.value })} aria-label="Product">
            <option value="">All products</option>
            {options.products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
          {isAdmin && (
            <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.organizationId} onChange={(e) => setFilters({ ...filters, organizationId: e.target.value })} aria-label="Organization">
              <option value="">All organizations</option>
              {options.organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </select>
          )}
          <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.months} onChange={(e) => setFilters({ ...filters, months: e.target.value })} aria-label="Period">
            <option value="3">Last 3 months</option>
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
            <option value="24">Last 24 months</option>
          </select>
        </div>
      </div>

      {!data ? (
        <div className="flex items-center gap-2 text-gray-500"><Loader2 className="animate-spin h-4 w-4" /> Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <Kpi icon={KeyRound} label="Active licenses" value={active.toLocaleString("en-IN")} to={ex("/license-explorer?status=active")} />
            <Kpi icon={Users} label="Active customers" value={data.licenses.activeCustomers.toLocaleString("en-IN")} />
            <Kpi icon={CalendarClock} label="Expiring in 30 days" value={(data.expiring.within7 + data.expiring.within30).toLocaleString("en-IN")} hint={`${data.expiring.within7} within 7 days`} to={ex("/license-explorer?expiringInDays=30")} />
            <Kpi icon={RefreshCw} label="Renewal rate (90 days)" value={data.renewalRate90d === null ? "—" : `${data.renewalRate90d}%`} hint="Renewed vs ended" />
            <Kpi icon={IndianRupee} label="Net revenue this month" value={inr(thisMonth?.net)} hint={`${inr(totalNet)} in the period`} />
            <Kpi icon={Gauge} label="Avg. user-limit used" value={data.utilization.averageUserLimitUsedPct === null ? "—" : `${data.utilization.averageUserLimitUsedPct}%`} hint={`${data.utilization.licensesNearLimit} near their limit`} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Revenue by month</CardTitle>
              <CardDescription>Captured payments incl. GST, minus full refunds.</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              {data.revenue.length === 0 ? <p className="text-sm text-gray-500">No payments in this period.</p> : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenue.map((r) => ({ ...r, label: monthLabel(r.month) }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                    <Tooltip formatter={(v) => inr(v)} />
                    <Legend />
                    <Bar dataKey="net" name="Net" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="refunded" name="Refunded" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Expiring licenses</CardTitle><CardDescription>Active licenses by time left. Click to see them.</CardDescription></CardHeader>
              <CardContent className="grid grid-cols-4 gap-3">
                {[["7", data.expiring.within7], ["30", data.expiring.within30], ["60", data.expiring.within60], ["90", data.expiring.within90]].map(([d, n], i) => (
                  <ExLink enabled={explore} key={d} to={`/license-explorer?expiringInDays=${d}`} className="block rounded-lg border p-3 hover:border-blue-300">
                    <div className="text-xs text-gray-500">{i === 0 ? "≤ 7 days" : `${[7, 30, 60][i - 1] + 1}–${d} days`}</div>
                    <div className="text-xl font-semibold">{n}</div>
                  </ExLink>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Licenses by product</CardTitle></CardHeader>
              <CardContent>
                {data.products.length === 0 ? <p className="text-sm text-gray-500">No allocated licenses yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Active</TableHead><TableHead className="text-right">All time</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {data.products.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell><ExLink enabled={explore} className="hover:underline" to={`/license-explorer?productId=${p.id}`}>{p.name}</ExLink></TableCell>
                          <TableCell className="text-right">{p.active}</TableCell>
                          <TableCell className="text-right">{p.total}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Top partners</CardTitle><CardDescription>By active customer licenses they issued.</CardDescription></CardHeader>
              <CardContent>
                {data.topPartners.length === 0 ? <p className="text-sm text-gray-500">No partner sales yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Customers</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {data.topPartners.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell><ExLink enabled={explore} className="hover:underline" to={`/license-explorer?partnerId=${p.id}`}>{p.name}</ExLink><div className="text-xs text-gray-500">{p.email}</div></TableCell>
                          <TableCell className="capitalize text-xs">{p.role.replace("_", " ")}</TableCell>
                          <TableCell className="text-right">{p.activeCustomers}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>License pools</CardTitle><CardDescription>Remaining units per pool, lowest first.</CardDescription></CardHeader>
              <CardContent>
                {data.pools.length === 0 ? <p className="text-sm text-gray-500">No pools.</p> : (
                  <div className="space-y-3">
                    {data.pools.slice(0, 10).map((p) => {
                      const pct = p.total ? Math.round((p.allocated / p.total) * 100) : 0;
                      return (
                        <div key={p.id}>
                          <div className="flex justify-between text-sm">
                            <span>{p.product} · {p.plan}{p.lowStock && <Badge className="ml-2 bg-red-100 text-red-700"><AlertTriangle className="h-3 w-3" /> Low stock</Badge>}</span>
                            <span className="text-gray-500">{p.remaining} of {p.total} left</span>
                          </div>
                          <div className="h-1.5 rounded bg-gray-100 mt-1"><div className={`h-1.5 rounded ${p.lowStock ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <p className="text-xs text-gray-400">Generated {new Date(data.generatedAt).toLocaleString("en-IN")}.</p>
        </>
      )}
    </div>
  );
}
