import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Search, Download, Loader2, Network, Users, Package, CalendarClock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";
import { canOpenLicenseExplorer, effectiveRole } from "@/lib/access";
import { ZONES, STATE_OPTIONS } from "@/lib/zones";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

function Tile({ icon: Icon, label, value }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center gap-2 text-xs text-gray-500"><Icon className="h-4 w-4" />{label}</div>
        <div className="text-2xl font-semibold text-gray-900 mt-1">{value}</div>
      </CardContent>
    </Card>
  );
}

// Every distributor and channel partner with their pools, customers and activity
export default function PartnersOverview() {
  const { user } = useAuth();
  const isAdmin = effectiveRole(user) === "admin";
  const navigate = useNavigate();
  // Rows open the partner's licenses only for people who can use License Explorer
  const explore = canOpenLicenseExplorer(user);
  const [filters, setFilters] = useState({ q: "", role: "", status: "", organizationId: "", zone: "" });
  const [search, setSearch] = useState("");
  const [organizations, setOrganizations] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() })), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    API.get("/api/organizations").then(({ data: d }) => !cancelled && setOrganizations(d.organizations || [])).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const query = useMemo(() => new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString(), [filters]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const { data: d } = await API.get(`/api/reports/partners?${query}`);
        if (!cancelled) setData(d);
      } catch (err) {
        if (!cancelled) toast.error(err.response?.data?.message || "Could not load partners");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [query]);

  // The organization places a partner in a state (and so a zone) when it isn't known from their GSTIN or application
  const setLocation = async (p, stateCode) => {
    try {
      const { data: d } = await API.patch(`/api/user/${p.id}/location`, { state: stateCode || null });
      setData((cur) => ({ ...cur, partners: cur.partners.map((x) => (x.id === p.id ? { ...x, state: d.location?.state || null, zone: d.location?.zone || null } : x)) }));
      toast.success(d.location ? `${p.name}: ${d.location.state} (${d.location.zone} zone)` : `Location cleared for ${p.name}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not set the state");
    }
  };

  const exportCsv = () =>
    downloadFile(`/api/reports/partners?${query}${query ? "&" : ""}format=csv`, `partners-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Export failed"));

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Partners overview</h1>
          <p className="text-sm text-gray-500">Distributors and channel partners{isAdmin ? " of every organization" : ""}: stock, customers and activity. Click a partner to see their licenses.</p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!data?.partners?.length}><Download /> Export CSV</Button>
      </div>

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Tile icon={Network} label="Distributors" value={data.totals.distributors} />
          <Tile icon={Users} label="Channel partners" value={data.totals.channelPartners} />
          <Tile icon={Users} label="Active customers via partners" value={data.totals.activeCustomers} />
          <Tile icon={Package} label="Units in partner stock" value={data.totals.unitsRemaining} />
        </div>
      )}

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Partner name, email or company" aria-label="Search partners" />
            </div>
            <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })} aria-label="Role">
              <option value="">All roles</option>
              <option value="distributor">Distributors</option>
              <option value="channel_partner">Channel partners</option>
            </select>
            <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} aria-label="Status">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="deactivated">Deactivated</option>
            </select>
            <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.zone} onChange={(e) => setFilters({ ...filters, zone: e.target.value })} aria-label="Zone">
              <option value="">All zones</option>
              {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
              <option value="Unknown">Location not set</option>
            </select>
            {isAdmin && (
              <select className="border rounded-md h-9 px-2 bg-white text-sm" value={filters.organizationId} onChange={(e) => setFilters({ ...filters, organizationId: e.target.value })} aria-label="Organization">
                <option value="">All organizations</option>
                {organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
              </select>
            )}
          </div>

          {loading && !data ? (
            <div className="flex items-center gap-2 text-gray-500"><Loader2 className="animate-spin h-4 w-4" /> Loading…</div>
          ) : !data?.partners?.length ? (
            <p className="text-sm text-gray-500 py-8 text-center">No partners match.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Location</TableHead>
                    {isAdmin && <TableHead>Organization</TableHead>}
                    <TableHead>Stock (left / total)</TableHead>
                    <TableHead className="text-right">Active customers</TableHead>
                    <TableHead className="text-right">Channel partners</TableHead>
                    <TableHead className="text-right">Expiring ≤30d</TableHead>
                    <TableHead>Last allocation</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.partners.map((p) => {
                    const pct = p.units.total ? Math.round((p.units.allocated / p.units.total) * 100) : 0;
                    return (
                      <TableRow key={p.id} className={explore ? "cursor-pointer hover:bg-gray-50" : ""} onClick={explore ? () => navigate(`/license-explorer?partnerId=${p.id}`) : undefined}>
                        <TableCell>
                          <div className="font-medium">{p.name}</div>
                          <div className="text-xs text-gray-500">{p.email}{p.company ? ` · ${p.company}` : ""}</div>
                          {p.distributor && <div className="text-xs text-gray-400">under {p.distributor.name}</div>}
                        </TableCell>
                        <TableCell><Badge className={p.role === "distributor" ? "bg-cyan-100 text-cyan-800" : "bg-emerald-100 text-emerald-800"}>{p.role === "distributor" ? "Distributor" : "Channel partner"}</Badge></TableCell>
                        <TableCell className="text-xs" onClick={(e) => e.stopPropagation()}>
                          {isAdmin ? (p.state ? <>{p.state}<div className="text-gray-500">{p.zone} zone</div></> : <span className="text-gray-400">—</span>) : (
                            <>
                              <select className="border rounded h-7 px-1 bg-white text-xs max-w-[150px]" value={STATE_OPTIONS.find((s) => s.name === p.state)?.code || ""} onChange={(e) => setLocation(p, e.target.value)} aria-label={`State of ${p.name}`}>
                                <option value="">Set state…</option>
                                {STATE_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                              </select>
                              {p.zone && <div className="text-gray-500 mt-0.5">{p.zone} zone</div>}
                            </>
                          )}
                        </TableCell>
                        {isAdmin && <TableCell className="text-xs">{p.organization?.name || "—"}</TableCell>}
                        <TableCell className="min-w-[140px]">
                          <div className="text-sm">{p.units.remaining} / {p.units.total}</div>
                          <div className="h-1 rounded bg-gray-100 mt-1"><div className="h-1 rounded bg-blue-500" style={{ width: `${pct}%` }} /></div>
                        </TableCell>
                        <TableCell className="text-right">{p.activeCustomers}</TableCell>
                        <TableCell className="text-right">{p.role === "distributor" ? p.channelPartners : "—"}</TableCell>
                        <TableCell className="text-right">{p.expiringIn30 > 0 ? <span className="text-amber-600 inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" />{p.expiringIn30}</span> : 0}</TableCell>
                        <TableCell className="text-xs">{fmtDate(p.lastAllocationAt)}</TableCell>
                        <TableCell>{p.status === "active" ? <Badge className="bg-green-100 text-green-800">active</Badge> : <Badge className="bg-gray-100 text-gray-600">deactivated</Badge>}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
