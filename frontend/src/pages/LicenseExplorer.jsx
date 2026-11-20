import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Search, Download, Loader2, Copy, X, ChevronLeft, ChevronRight, SlidersHorizontal, Trash2, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";
import { effectiveRole } from "@/lib/access";
import { ZONES, STATE_OPTIONS } from "@/lib/zones";
import { LAST_SEEN_OPTIONS, seenAgo } from "@/lib/lastSeen";

const STATUS_STYLE = {
  active: "bg-green-100 text-green-800",
  queued: "bg-blue-100 text-blue-800",
  inactive: "bg-slate-100 text-slate-700",
  suspended: "bg-amber-100 text-amber-800",
  expired: "bg-red-100 text-red-800",
  revoked: "bg-gray-200 text-gray-700",
  renewed: "bg-violet-100 text-violet-800",
  upgraded: "bg-violet-100 text-violet-800",
};
const STATUS_CHIPS = ["active", "queued", "suspended", "expired", "revoked", "renewed"];
const FILTER_KEYS = ["q", "productId", "planId", "status", "ownerRole", "partnerId", "organizationId", "expiringInDays", "autoRenew", "lastSeen", "kind", "zone", "state", "expiresFrom", "expiresTo", "createdFrom", "createdTo", "sort", "order", "page", "limit"];

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const errorMessage = (err, fallback) => err.response?.data?.message || fallback;
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function DaysLeft({ days, status }) {
  if (days === null || days === undefined || status !== "active") return null;
  const tone = days <= 7 ? "text-red-600" : days <= 30 ? "text-amber-600" : "text-gray-500";
  return <span className={`text-xs ${tone}`}>{days > 0 ? `${days} days left` : "ends today"}</span>;
}

const Select = ({ label, value, onChange, children }) => (
  <label className="text-xs text-gray-500 space-y-1">
    <span>{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} className="block w-full border rounded-md h-9 px-2 bg-white text-sm text-gray-900">
      {children}
    </select>
  </label>
);

// Suspend / reactivate from the detail view. The organization acts directly; distributors and
// channel partners send a request the organization approves (same rules as the Licenses page).
function LicenseActions({ license, role, onDone }) {
  const [mode, setMode] = useState(null); // "suspend" | "reactivate"
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const direct = role === "company";
  const canAct = (direct || ["distributor", "channel_partner"].includes(role)) && license.owner?.role !== "company";
  const suspendable = ["active", "queued", "inactive"].includes(license.status);
  const reactivatable = license.status === "suspended";
  if (!canAct || (!suspendable && !reactivatable)) return null;

  const submit = async () => {
    if (mode === "suspend" && !reason.trim()) return toast.error("Give a reason for the suspension");
    setBusy(true);
    try {
      const id = license.id;
      const url = mode === "suspend"
        ? direct ? `/api/license/suspend/${id}` : `/api/license/request-suspension/${id}`
        : direct ? `/api/license/reactivate/${id}` : `/api/license/request-reactivation/${id}`;
      const { data } = await API.post(url, mode === "suspend" ? { reason: reason.trim() } : {});
      toast.success(
        direct
          ? mode === "suspend"
            ? `License suspended${data.totalSuspended > 1 ? ` (${data.totalSuspended} including licenses allocated from it)` : ""}`
            : "License reactivated"
          : `${mode === "suspend" ? "Suspension" : "Reactivation"} request sent to the organization for approval`
      );
      setMode(null);
      setReason("");
      onDone();
    } catch (err) {
      toast.error(errorMessage(err, `Could not ${mode} the license`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border p-3 bg-gray-50">
      {!mode ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500 mr-auto">Actions</span>
          {suspendable && (
            <Button size="sm" variant="outline" className="text-amber-700 border-amber-300" onClick={() => setMode("suspend")}>
              {direct ? "Suspend license" : "Request suspension"}
            </Button>
          )}
          {reactivatable && (
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setMode("reactivate")}>
              {direct ? "Reactivate license" : "Request reactivation"}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm">
            {mode === "suspend"
              ? "The license stops working in the product (and so do licenses allocated from it). Reactivating later extends its end date by the days it was off."
              : "The license works again; its end date is extended by the days it was suspended."}
          </p>
          {mode === "suspend" && (
            <textarea
              className="w-full border rounded-md p-2 text-sm"
              rows={2}
              placeholder="Reason (the owner sees this in their email)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              autoFocus
            />
          )}
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="ghost" onClick={() => { setMode(null); setReason(""); }} disabled={busy}>Cancel</Button>
            <Button size="sm" onClick={submit} disabled={busy} className={mode === "suspend" ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"}>
              {busy && <Loader2 className="animate-spin" />} {mode === "suspend" ? (direct ? "Suspend" : "Send request") : direct ? "Reactivate" : "Send request"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function LicenseDetail({ licenseId, onClose, canRemoveDevices, role, onChanged }) {
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: d } = await API.get(`/api/reports/licenses/${licenseId}`);
      return d;
    } catch (err) {
      toast.error(errorMessage(err, "Could not load the license"));
      return null;
    }
  }, [licenseId]);

  useEffect(() => {
    let cancelled = false;
    load().then((d) => !cancelled && setData(d));
    return () => {
      cancelled = true;
    };
  }, [load]);

  const removeDevice = async (device) => {
    if (!window.confirm(`Remove "${device.name || device.deviceId}"? It frees a device seat; the app on that device stops validating.`)) return;
    try {
      await API.delete(`/api/reports/licenses/${licenseId}/devices/${device.id}`);
      toast.success("Device removed");
      setData(await load());
    } catch (err) {
      toast.error(errorMessage(err, "Could not remove the device"));
    }
  };

  const l = data?.license;
  const limits = Object.entries(l?.limits || {}).filter(([, v]) => typeof v === "number" && v > 0);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{l?.licenseKey || "License"}</DialogTitle>
          <DialogDescription>{l ? `${l.product?.name || "Product"} · ${l.plan?.name || "Plan"}` : "Loading…"}</DialogDescription>
        </DialogHeader>
        {!data ? (
          <div className="py-8 flex justify-center"><Loader2 className="animate-spin h-5 w-5 text-gray-400" /></div>
        ) : (
          <div className="space-y-6 text-sm">
            <div className="grid sm:grid-cols-3 gap-4">
              <div><div className="text-gray-500 text-xs">Status</div><Badge className={STATUS_STYLE[l.status]}>{l.status}</Badge></div>
              <div><div className="text-gray-500 text-xs">Valid</div><div>{fmtDate(l.startDate)} – {fmtDate(l.endDate)}</div><DaysLeft days={l.daysLeft} status={l.status} /></div>
              <div><div className="text-gray-500 text-xs">Auto-renew</div><div>{l.autoRenew ? "On" : "Off"}</div></div>
              <div><div className="text-gray-500 text-xs">Owner</div><div className="font-medium">{l.owner?.name}</div><div className="text-xs text-gray-500">{l.owner?.email} · {l.owner?.role?.replace("_", " ")}</div></div>
              <div><div className="text-gray-500 text-xs">Allocated by</div><div>{l.allocatedBy ? `${l.allocatedBy.name} (${l.allocatedBy.role.replace("_", " ")})` : "Direct"}</div></div>
              <div><div className="text-gray-500 text-xs">Last seen by the app</div><div>{l.lastSeenAt ? new Date(l.lastSeenAt).toLocaleString("en-IN") : "Never"}</div></div>
              {l.kind === "pool" || l.units?.total > 1 ? (
                <div><div className="text-gray-500 text-xs">Units</div><div>{l.units.remaining} of {l.units.total} remaining</div></div>
              ) : null}
              {l.organization && <div><div className="text-gray-500 text-xs">Organization</div><div>{l.organization.name}</div></div>}
              <div><div className="text-gray-500 text-xs">License ID</div><code className="text-xs">{l.id}</code></div>
            </div>

            <LicenseActions
              license={l}
              role={role}
              onDone={async () => {
                setData(await load());
                onChanged?.();
              }}
            />

            {limits.length > 0 && (
              <section>
                <h3 className="font-medium mb-2">Limits and usage</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {limits.map(([slug, max]) => {
                    const used = l.usage?.[slug] || 0;
                    const pct = Math.min(100, Math.round((used / max) * 100));
                    return (
                      <div key={slug}>
                        <div className="flex justify-between text-xs text-gray-600"><span className="capitalize">{slug.replace(/-/g, " ")}</span><span>{used} / {max}</span></div>
                        <div className="h-1.5 rounded bg-gray-100"><div className={`h-1.5 rounded ${pct >= 90 ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} /></div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section>
              <h3 className="font-medium mb-2">Devices ({data.devices.length})</h3>
              {data.devices.length === 0 ? <p className="text-gray-500 text-xs">No devices activated through the API.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Device</TableHead><TableHead>Platform</TableHead><TableHead>Activated</TableHead><TableHead>Last seen</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>
                    {data.devices.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell><div>{d.name || "Unnamed"}</div><code className="text-xs text-gray-500">{d.deviceId}</code></TableCell>
                        <TableCell>{d.platform || "—"}{d.appVersion ? ` · v${d.appVersion}` : ""}</TableCell>
                        <TableCell>{fmtDate(d.activatedAt)}</TableCell>
                        <TableCell>{fmtDate(d.lastSeenAt)}</TableCell>
                        <TableCell className="text-right">{canRemoveDevices && <Button size="sm" variant="ghost" onClick={() => removeDevice(d)}><Trash2 /> Remove</Button>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            <section>
              <h3 className="font-medium mb-2">Payments</h3>
              {data.payments.length === 0 ? <p className="text-gray-500 text-xs">No payments on this license (allocated from a pool).</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Invoice</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{fmtDate(p.createdAt)}</TableCell>
                        <TableCell className="capitalize">{p.kind.replace("_", " ")}</TableCell>
                        <TableCell>
                          {p.invoiceNumber ? (
                            <button className="text-blue-600 hover:underline inline-flex items-center gap-1 font-mono text-xs" onClick={() => downloadFile(`/api/payment/invoice/${p.id}`, `invoice-${p.invoiceNumber.replace(/\//g, "-")}.pdf`).catch(() => toast.error("Could not download the invoice"))}>
                              <FileText className="h-3 w-3" />{p.invoiceNumber}
                            </button>
                          ) : "—"}
                          {p.creditNoteNumber && <div className="text-xs text-gray-500 font-mono">CN {p.creditNoteNumber}</div>}
                        </TableCell>
                        <TableCell>{p.status}</TableCell>
                        <TableCell className="text-right">{inr(p.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            <section>
              <h3 className="font-medium mb-2">History</h3>
              {data.history.length === 0 ? <p className="text-gray-500 text-xs">No recorded actions.</p> : (
                <ul className="space-y-1">
                  {data.history.map((h, i) => (
                    <li key={i} className="flex justify-between text-xs border-b py-1">
                      <span className="font-mono">{h.action}</span>
                      <span className="text-gray-500">{h.actorRole || "system"} · {new Date(h.at).toLocaleString("en-IN")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Search every license by key, customer, email, company or invoice number, with filters and CSV export
export default function LicenseExplorer() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const isAdmin = role === "admin";
  const isPartner = ["distributor", "channel_partner"].includes(role);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [options, setOptions] = useState({ products: [], plans: [], partners: [], organizations: [] });
  const [openId, setOpenId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0); // bumped after a suspend/reactivate

  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ""])), [params]);
  const setFilter = useCallback(
    (key, value) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  // Debounced search box
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") || "") !== search.trim()) setFilter("q", search.trim());
    }, 350);
    return () => clearTimeout(t);
  }, [search, params, setFilter]);

  // Filter options (each may be unavailable for some roles; missing ones simply hide)
  useEffect(() => {
    let cancelled = false;
    const get = (url, pick) => API.get(url).then(({ data: d }) => pick(d)).catch(() => []);
    Promise.all([
      isPartner ? Promise.resolve([]) : get("/api/product", (d) => d.products || []),
      isPartner ? Promise.resolve([]) : get("/api/licenseType", (d) => d.types || d.licenseTypes || []),
      isPartner ? Promise.resolve([]) : get("/api/reports/partners", (d) => d.partners || []),
      isAdmin ? get("/api/organizations", (d) => d.organizations || []) : Promise.resolve([]),
    ]).then(([products, plans, partners, organizations]) => {
      if (!cancelled) setOptions({ products, plans, partners, organizations });
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, isPartner]);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) q.set(k, v);
    return q.toString();
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const { data: d } = await API.get(`/api/reports/licenses?${query}`);
        if (!cancelled) {
          setData(d);
          // A link with an exact license key opens that license straight away
          const key = (new URLSearchParams(query).get("q") || "").trim().toUpperCase();
          const hit = key.startsWith("LIC-") && (d.rows || []).find((r) => r.licenseKey === key);
          if (hit) setOpenId(hit.id);
        }
      } catch (err) {
        if (!cancelled) toast.error(errorMessage(err, "Search failed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [query, refreshKey]);

  const exportCsv = async () => {
    try {
      await downloadFile(`/api/reports/licenses?${query}${query ? "&" : ""}format=csv`, `licenses-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      toast.error(errorMessage(err, "Export failed"));
    }
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  const activeStatus = filters.status;
  const page = data?.page || 1;
  const activeFilterCount = FILTER_KEYS.filter((k) => !["q", "page", "sort", "order", "limit"].includes(k) && filters[k]).length;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">License explorer</h1>
          <p className="text-sm text-gray-500">
            {isPartner ? "Every license in your part of the network." : isAdmin ? "Every license across all organizations." : "Every license in your organization."} Search by license key, customer, email, company or invoice number.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!data?.total}><Download /> Export CSV</Button>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="LIC-XXXXX…, customer name, email, company, or invoice number (e.g. LIC/2026-27/00042)" aria-label="Search licenses" />
            </div>
            <Button variant="outline" onClick={() => setMoreFilters((v) => !v)}>
              <SlidersHorizontal /> Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </Button>
            {(activeFilterCount > 0 || filters.q) && (
              <Button variant="ghost" onClick={() => { setSearch(""); setParams(new URLSearchParams(), { replace: true }); }}><X /> Clear</Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => setFilter("status", "")} className={`px-3 py-1 rounded-full text-xs border ${!activeStatus ? "bg-gray-900 text-white border-gray-900" : "bg-white"}`}>All</button>
            {STATUS_CHIPS.map((s) => (
              <button key={s} onClick={() => setFilter("status", activeStatus === s ? "" : s)} className={`px-3 py-1 rounded-full text-xs border capitalize ${activeStatus === s ? "bg-gray-900 text-white border-gray-900" : "bg-white"}`}>
                {s}{data?.byStatus?.[s] !== undefined && !activeStatus ? ` · ${data.byStatus[s]}` : ""}
              </button>
            ))}
            <button onClick={() => setFilter("expiringInDays", filters.expiringInDays === "30" ? "" : "30")} className={`px-3 py-1 rounded-full text-xs border ${filters.expiringInDays === "30" ? "bg-amber-600 text-white border-amber-600" : "bg-white"}`}>Expiring in 30 days</button>
          </div>

          {moreFilters && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t pt-4">
              <Select label="Product" value={filters.productId} onChange={(v) => setFilter("productId", v)}>
                <option value="">All products</option>
                {options.products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </Select>
              <Select label="Plan" value={filters.planId} onChange={(v) => setFilter("planId", v)}>
                <option value="">All plans</option>
                {options.plans.filter((p) => !filters.productId || String(p.productId?._id || p.productId) === filters.productId).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </Select>
              <Select label="Holder" value={filters.ownerRole} onChange={(v) => setFilter("ownerRole", v)}>
                <option value="">Everyone</option>
                <option value="customer">Customers</option>
                <option value="channel_partner">Channel partners</option>
                <option value="distributor">Distributors</option>
                {!isPartner && <option value="company">Organization (pools)</option>}
              </Select>
              {!isPartner && (
                <Select label="Partner network" value={filters.partnerId} onChange={(v) => setFilter("partnerId", v)}>
                  <option value="">All partners</option>
                  {options.partners.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role.replace("_", " ")}){isAdmin && p.organization?.name ? ` · ${p.organization.name}` : ""}</option>)}
                </Select>
              )}
              {isAdmin && (
                <Select label="Organization" value={filters.organizationId} onChange={(v) => setFilter("organizationId", v)}>
                  <option value="">All organizations</option>
                  {options.organizations.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
                </Select>
              )}
              <Select label="Expiring within" value={filters.expiringInDays} onChange={(v) => setFilter("expiringInDays", v)}>
                <option value="">Any time</option>
                {[7, 30, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
              </Select>
              <Select label="Auto-renew" value={filters.autoRenew} onChange={(v) => setFilter("autoRenew", v)}>
                <option value="">Any</option>
                <option value="true">On</option>
                <option value="false">Off</option>
              </Select>
              <Select label="Last seen" value={filters.lastSeen} onChange={(v) => setFilter("lastSeen", v)}>
                {LAST_SEEN_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
              <Select label="Type" value={filters.kind} onChange={(v) => setFilter("kind", v)}>
                <option value="">Pools and allocations</option>
                <option value="allocated">Allocated licenses</option>
                <option value="pool">Pools only</option>
              </Select>
              <Select label="Zone" value={filters.zone} onChange={(v) => { const next = new URLSearchParams(params); next.delete("state"); next.delete("page"); if (v) next.set("zone", v); else next.delete("zone"); setParams(next, { replace: true }); }}>
                <option value="">All zones</option>
                {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
                <option value="Unknown">Location not set</option>
              </Select>
              <Select label="State" value={filters.state} onChange={(v) => setFilter("state", v)}>
                <option value="">All states</option>
                {STATE_OPTIONS.filter((s) => !filters.zone || s.zone === filters.zone).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </Select>
              {[["expiresFrom", "Ends from"], ["expiresTo", "Ends to"], ["createdFrom", "Created from"], ["createdTo", "Created to"]].map(([k, label]) => (
                <label key={k} className="text-xs text-gray-500 space-y-1">
                  <span>{label}</span>
                  <Input type="date" value={filters[k]} onChange={(e) => setFilter(k, e.target.value)} />
                </label>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-3 text-sm text-gray-500">
            <span>{loading ? "Searching…" : `${data?.total ?? 0} license${data?.total === 1 ? "" : "s"}`}</span>
            <div className="flex items-center gap-2">
              <span>Sort</span>
              <select className="border rounded-md h-8 px-2 bg-white text-sm" value={`${filters.sort || "endDate"}:${filters.order || "asc"}`} onChange={(e) => { const [s, o] = e.target.value.split(":"); const next = new URLSearchParams(params); next.set("sort", s); next.set("order", o); setParams(next, { replace: true }); }}>
                <option value="endDate:asc">Ending soonest</option>
                <option value="endDate:desc">Ending latest</option>
                <option value="createdAt:desc">Newest</option>
                <option value="customer:asc">Customer A–Z</option>
                <option value="lastSeen:desc">Recently seen</option>
              </select>
            </div>
          </div>

          {data && data.rows.length === 0 && !loading ? (
            <p className="text-sm text-gray-500 py-8 text-center">No licenses match. Try fewer filters or a shorter search.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>License</TableHead>
                    <TableHead>Holder</TableHead>
                    <TableHead>Product · plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ends</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Allocated by</TableHead>
                    <TableHead>Location</TableHead>
                    {isAdmin && <TableHead>Organization</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.rows || []).map((r) => (
                    <TableRow key={r.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpenId(r.id)}>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <code className="text-xs">{r.licenseKey || r.id.slice(-8)}</code>
                          {r.licenseKey && <button aria-label="Copy license key" className="text-gray-400 hover:text-gray-700" onClick={(e) => { e.stopPropagation(); copy(r.licenseKey); }}><Copy className="h-3 w-3" /></button>}
                        </div>
                        {r.kind === "pool" && <span className="text-xs text-gray-500">Pool · {r.units.remaining}/{r.units.total} left</span>}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{r.owner?.name || "—"}</div>
                        <div className="text-xs text-gray-500">{r.owner?.email}{r.owner?.role && r.owner.role !== "customer" ? ` · ${r.owner.role.replace("_", " ")}` : ""}</div>
                      </TableCell>
                      <TableCell>{r.product?.name || "—"}<div className="text-xs text-gray-500">{r.plan?.name}</div></TableCell>
                      <TableCell>
                        <Badge className={STATUS_STYLE[r.status] || ""}>{r.status}</Badge>
                        {r.autoRenew && <div className="text-xs text-gray-500 mt-1">auto-renew</div>}
                        {r.kind !== "pool" && <div className="text-xs text-gray-500 mt-1" title={r.lastSeenAt ? new Date(r.lastSeenAt).toLocaleString("en-IN") : "The product app hasn't checked in for this license"}>{seenAgo(r.lastSeenAt) ? `seen ${seenAgo(r.lastSeenAt)}` : "never seen"}</div>}
                      </TableCell>
                      <TableCell>{fmtDate(r.endDate)}<div><DaysLeft days={r.daysLeft} status={r.status} /></div></TableCell>
                      <TableCell>{r.users ? `${r.users.used}/${r.users.limit}` : "—"}</TableCell>
                      <TableCell className="text-xs">{r.allocatedBy ? `${r.allocatedBy.name}` : "Direct"}</TableCell>
                      <TableCell className="text-xs">{r.owner?.state ? <>{r.owner.state}<div className="text-gray-500">{r.owner.zone} zone</div></> : <span className="text-gray-400">—</span>}</TableCell>
                      {isAdmin && <TableCell className="text-xs">{r.organization?.name || "—"}</TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {data?.pages > 1 && (
            <div className="flex items-center justify-end gap-2 mt-4 text-sm">
              <span className="text-gray-500">Page {page} of {data.pages}</span>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setFilter("page", String(page - 1))}><ChevronLeft /></Button>
              <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setFilter("page", String(page + 1))}><ChevronRight /></Button>
            </div>
          )}
        </CardContent>
      </Card>

      {openId && <LicenseDetail licenseId={openId} onClose={() => setOpenId(null)} canRemoveDevices={["company", "admin"].includes(role)} role={role} onChanged={() => setRefreshKey((k) => k + 1)} />}
    </div>
  );
}
