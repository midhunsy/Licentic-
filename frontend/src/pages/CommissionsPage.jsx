import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useSearchParams } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import {
  IndianRupee, Loader2, Download, Wallet, Hourglass, CheckCircle2, Users, Percent, Plus, Trash2, Save, RefreshCw, Banknote, Info,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";
import { effectiveRole } from "@/lib/access";
import { money, STAGE_STYLE, STAGE_TEXT, KIND_TEXT, ROLE_TEXT, fmtDate } from "@/lib/commission";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "partners", label: "Partners" },
  { key: "earnings", label: "Earnings" },
  { key: "payouts", label: "Payouts" },
  { key: "rates", label: "Rates & rules", org: true },
];
const METHODS = { bank_transfer: "Bank transfer", upi: "UPI", cheque: "Cheque", cash: "Cash", other: "Other", wallet: "Partner's wallet" };
const selectCls = "border rounded-md h-9 px-2 text-sm text-gray-900 bg-white";

function Tile({ icon: Icon, label, value, hint, tone = "text-gray-900", onClick }) {
  const body = (
    <CardContent className="pt-5">
      <div className="flex items-center gap-2 text-xs text-gray-500"><Icon className="h-4 w-4" />{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${tone}`}>{value}</div>
      {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
    </CardContent>
  );
  return onClick ? (
    <button onClick={onClick} className="text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
      <Card className="h-full hover:shadow-md hover:border-sky-200 transition">{body}</Card>
    </button>
  ) : (
    <Card>{body}</Card>
  );
}

const Pager = ({ pg, onPage }) =>
  pg?.totalPages > 1 ? (
    <div className="flex items-center justify-end gap-2 px-4 py-3 border-t text-sm">
      <span className="text-gray-500">Page {pg.page} of {pg.totalPages}</span>
      <Button size="sm" variant="outline" disabled={pg.page <= 1} onClick={() => onPage(pg.page - 1)}>Previous</Button>
      <Button size="sm" variant="outline" disabled={pg.page >= pg.totalPages} onClick={() => onPage(pg.page + 1)}>Next</Button>
    </div>
  ) : null;

// ─── Pay a partner ────────────────────────────────────────────
function PayDialog({ row, tdsRate, tenantId, onClose, onPaid }) {
  const [form, setForm] = useState({ method: "bank_transfer", reference: "", paidAt: new Date().toISOString().slice(0, 10), note: "" });
  const [saving, setSaving] = useState(false);
  const gross = row?.payable || 0;
  const tds = Math.round(gross * (tdsRate || 0)) / 100;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.post("/api/commissions/payouts", { ...form, partnerId: row.partner.id, ...(tenantId ? { tenantId } : {}) });
      toast.success(data.message || "Payout recorded");
      onPaid();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not record the payout");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Pay {row?.partner.name}</DialogTitle>
            <DialogDescription>Record money you've sent. Every earning that's ready is marked paid, and refunds since the last payout are taken off.</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-gray-50 border p-3 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-gray-600">Ready to pay</span><span className="font-medium">{money(gross)}</span></div>
            {tdsRate > 0 && <div className="flex justify-between"><span className="text-gray-600">TDS ({tdsRate}%)</span><span>− {money(tds)}</span></div>}
            <div className="flex justify-between border-t pt-1 font-semibold"><span>Send to partner</span><span>{money(gross - tds)}</span></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-gray-600 space-y-1">Method
              <select className={`${selectCls} w-full`} value={form.method} onChange={(e) => set("method", e.target.value)}>
                {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-600 space-y-1">Paid on
              <Input type="date" value={form.paidAt} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("paidAt", e.target.value)} />
            </label>
          </div>
          {form.method === "wallet" ? (
            <p className="text-xs text-gray-500">The amount goes into their wallet as credit straight away, so no bank payment is needed.</p>
          ) : (
            <label className="text-xs text-gray-600 space-y-1 block">Bank / UPI reference (UTR)
              <Input required minLength={3} maxLength={100} value={form.reference} onChange={(e) => set("reference", e.target.value)} placeholder="e.g. UTR 4123 5678 9012" />
            </label>
          )}
          <label className="text-xs text-gray-600 space-y-1 block">Note (optional)
            <Input maxLength={500} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. October commission" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving || gross <= 0}>{saving ? <Loader2 className="animate-spin" /> : <Banknote />} Record payout</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Rates & rules ────────────────────────────────────────────
function RatesTab({ tenantId, onSaved }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [since, setSince] = useState("");
  const [rechecking, setRechecking] = useState(false);
  const q = tenantId ? `?tenantId=${tenantId}` : "";

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/commissions/settings${q}`)
      .then(({ data: d }) => {
        if (cancelled) return;
        setData(d);
        setForm(d.settings);
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load commission settings"));
    return () => {
      cancelled = true;
    };
  }, [q]);

  if (!form) return <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const productRate = (pid) => form.productRates.find((r) => String(r.productId) === String(pid)) || { productId: pid, distributor: null, channel_partner: null };
  const setProductRate = (pid, role, value) =>
    setForm((f) => {
      const rest = f.productRates.filter((r) => String(r.productId) !== String(pid));
      const next = { ...productRate(pid), [role]: value === "" ? null : Number(value) };
      return { ...f, productRates: next.distributor === null && next.channel_partner === null ? rest : [...rest, next] };
    });
  const partnerName = (id) => data.partners.find((p) => String(p.id) === String(id));

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, partnerRates: form.partnerRates.filter((r) => r.partnerId && r.rate !== "" && r.rate !== null), ...(tenantId ? { tenantId } : {}) };
      const { data: d } = await API.put(`/api/commissions/settings${q}`, body);
      setForm(d.settings);
      toast.success("Commission rates saved");
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the rates");
    } finally {
      setSaving(false);
    }
  };

  const recheck = async () => {
    setRechecking(true);
    try {
      const { data: d } = await API.post(`/api/commissions/recalculate${q}`, { from: since || undefined, ...(tenantId ? { tenantId } : {}) });
      toast.success(d.message);
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not check past payments");
    } finally {
      setRechecking(false);
    }
  };

  const pct = (value, onChange, placeholder = "0") => (
    <div className="relative w-24">
      <Input type="number" min="0" max="100" step="0.01" value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="pr-6" />
      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
            <span>
              <span className="font-semibold text-gray-900">Pay commission to partners</span>
              <span className="block text-sm text-gray-500">When a customer pays, the channel partner who sold to them and the distributor above that partner each earn their rate on the amount before GST. Sales from your own pool earn nothing.</span>
            </span>
          </label>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="text-sm font-medium text-gray-700">Distributor rate</div>
              {pct(form.defaultRates.distributor, (v) => set("defaultRates", { ...form.defaultRates, distributor: v === "" ? 0 : Number(v) }))}
            </div>
            <div className="space-y-1">
              <div className="text-sm font-medium text-gray-700">Channel partner rate</div>
              {pct(form.defaultRates.channel_partner, (v) => set("defaultRates", { ...form.defaultRates, channel_partner: v === "" ? 0 : Number(v) }))}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-gray-700 mb-1">Earn on</div>
            <div className="flex flex-wrap gap-4 text-sm">
              <span className="text-gray-500">New sales (always)</span>
              {[["renewal", "Renewals"], ["upgrade", "Plan upgrades"], ["seats", "Extra users"]].map(([k, label]) => (
                <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={!!form.earnOn[k]} onChange={(e) => set("earnOn", { ...form.earnOn, [k]: e.target.checked })} />{label}</label>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-sm font-medium text-gray-700 block">Hold period (days)
              <Input type="number" min="0" max="365" className="w-28" value={form.holdDays} onChange={(e) => set("holdDays", e.target.value === "" ? 0 : parseInt(e.target.value, 10))} />
              <span className="block text-xs font-normal text-gray-500">Earnings become payable after this many days, so a refund can still cancel them.</span>
            </label>
            <label className="space-y-1 text-sm font-medium text-gray-700 block">TDS deducted at payout
              {pct(form.tdsRate, (v) => set("tdsRate", v === "" ? 0 : Number(v)))}
              <span className="block text-xs font-normal text-gray-500">Usually 5% under section 194H for commission. Check with your accountant.</span>
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Rates by product</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-gray-500">Leave blank to use the default rate.</p>
          {data.products.length === 0 && <p className="text-sm text-gray-500">No products yet.</p>}
          {data.products.map((p) => {
            const r = productRate(p.id);
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-3 border-b last:border-b-0 py-2">
                <span className="flex-1 min-w-40 text-sm font-medium text-gray-800">{p.name}</span>
                <span className="text-xs text-gray-500">Distributor</span>
                {pct(r.distributor, (v) => setProductRate(p.id, "distributor", v), String(form.defaultRates.distributor))}
                <span className="text-xs text-gray-500">Channel partner</span>
                {pct(r.channel_partner, (v) => setProductRate(p.id, "channel_partner", v), String(form.defaultRates.channel_partner))}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Special rates for individual partners</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-gray-500">A partner's own rate beats the product and default rates. Choose a product, or "Every product".</p>
          {form.partnerRates.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-b last:border-b-0 py-2">
              <select className={`${selectCls} flex-1 min-w-48`} value={r.partnerId || ""} onChange={(e) => set("partnerRates", form.partnerRates.map((x, j) => (j === i ? { ...x, partnerId: e.target.value } : x)))} aria-label="Partner">
                <option value="">Choose a partner…</option>
                {data.partners.map((p) => <option key={p.id} value={p.id}>{p.name} · {ROLE_TEXT[p.role]}</option>)}
              </select>
              <select className={`${selectCls} min-w-40`} value={r.productId || ""} onChange={(e) => set("partnerRates", form.partnerRates.map((x, j) => (j === i ? { ...x, productId: e.target.value || null } : x)))} aria-label="Product">
                <option value="">Every product</option>
                {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {pct(r.rate, (v) => set("partnerRates", form.partnerRates.map((x, j) => (j === i ? { ...x, rate: v === "" ? "" : Number(v) } : x))))}
              <Button variant="ghost" size="icon" aria-label={`Remove ${partnerName(r.partnerId)?.name || "rate"}`} onClick={() => set("partnerRates", form.partnerRates.filter((_, j) => j !== i))}><Trash2 className="text-red-500" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" disabled={!data.partners.length} onClick={() => set("partnerRates", [...form.partnerRates, { partnerId: "", productId: null, rate: "" }])}><Plus /> Add a partner rate</Button>
        </CardContent>
      </Card>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
          <span>Missing earnings from earlier payments?</span>
          <label className="flex items-center gap-1 text-xs">Since <input type="date" className={selectCls} value={since} onChange={(e) => setSince(e.target.value)} /></label>
          <Button variant="outline" size="sm" disabled={rechecking || !form.enabled} onClick={recheck}>{rechecking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check past payments</Button>
        </div>
        <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save rates</Button>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────
export default function CommissionsPage() {
  const { user } = useAuth();
  const isAdmin = effectiveRole(user) === "admin";
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "overview";
  const [tenantId, setTenantId] = useState(params.get("org") || "");
  const [orgs, setOrgs] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(null);
  const [entries, setEntries] = useState(null);
  const [entryFilter, setEntryFilter] = useState({ partnerId: params.get("partner") || "", stage: "", kind: "", from: "", to: "", page: 1 });
  const [payouts, setPayouts] = useState(null);
  const [payoutPage, setPayoutPage] = useState(1);
  const [tick, setTick] = useState(0);

  const setTab = (key, extra = {}) => {
    const next = new URLSearchParams(params);
    next.set("tab", key);
    for (const [k, v] of Object.entries(extra)) (v ? next.set(k, v) : next.delete(k));
    setParams(next, { replace: true });
  };
  const orgQuery = isAdmin && tenantId ? `tenantId=${tenantId}` : "";

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    API.get("/api/organizations").then(({ data: d }) => !cancelled && setOrgs(d.organizations || [])).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get(`/api/commissions/overview?${orgQuery}`);
      setOverview(data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load commissions");
    } finally {
      setLoading(false);
    }
  }, [orgQuery]);
  useEffect(() => {
    loadOverview();
  }, [loadOverview, tick]);

  const entryQuery = useMemo(() => {
    const p = new URLSearchParams({ page: String(entryFilter.page), limit: "25" });
    for (const k of ["partnerId", "stage", "kind", "from", "to"]) if (entryFilter[k]) p.set(k, entryFilter[k]);
    if (orgQuery) p.set("tenantId", tenantId);
    return p;
  }, [entryFilter, orgQuery, tenantId]);

  useEffect(() => {
    if (tab !== "earnings") return;
    let cancelled = false;
    API.get(`/api/commissions/entries?${entryQuery}`)
      .then(({ data }) => !cancelled && setEntries(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load earnings"));
    return () => {
      cancelled = true;
    };
  }, [tab, entryQuery, tick]);

  useEffect(() => {
    if (tab !== "payouts") return;
    let cancelled = false;
    API.get(`/api/commissions/payouts?page=${payoutPage}&limit=25${orgQuery ? `&${orgQuery}` : ""}`)
      .then(({ data }) => !cancelled && setPayouts(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load payouts"));
    return () => {
      cancelled = true;
    };
  }, [tab, payoutPage, orgQuery, tick]);

  const refresh = () => setTick((t) => t + 1);
  const t = overview?.totals;
  const partners = overview?.partners || [];
  const settings = overview?.settings;
  const tabs = TABS.filter((x) => !x.org || !isAdmin || tenantId);
  const setEntry = (k, v) => setEntryFilter((f) => ({ ...f, [k]: v, page: k === "page" ? v : 1 }));

  const exportCsv = () => {
    const p = new URLSearchParams(entryQuery);
    p.delete("page");
    p.delete("limit");
    p.set("format", "csv");
    downloadFile(`/api/commissions/entries?${p}`, `commissions-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Could not download the CSV"));
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><IndianRupee className="h-6 w-6 text-emerald-600" /> Partner commissions</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            {isAdmin && !tenantId ? "What partners earn in every organization." : "What each distributor and channel partner earned on their customers' payments, what's ready to pay, and what you've paid."}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          {isAdmin && (
            <select className={selectCls} value={tenantId} onChange={(e) => { setTenantId(e.target.value); setTab(tab === "rates" && !e.target.value ? "overview" : tab, { org: e.target.value }); }} aria-label="Organization">
              <option value="">All organizations</option>
              {orgs.map((o) => <option key={o._id || o.id} value={o._id || o.id}>{o.name}</option>)}
            </select>
          )}
          {loading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
        </div>
      </div>

      {settings && !settings.enabled && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Commissions are off, so partners aren't earning on new payments. <button className="underline font-medium" onClick={() => setTab("rates")}>Set rates and turn them on</button>.</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b" role="tablist">
        {tabs.map((x) => (
          <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)} className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === x.key ? "border-sky-600 text-sky-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
            {x.label}
          </button>
        ))}
      </div>

      {tab === "overview" && t && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Tile icon={IndianRupee} label="Earned (after refunds)" value={money(t.net)} hint={`on ${money(t.salesValue)} of sales`} onClick={() => setTab("earnings")} />
            <Tile icon={Hourglass} label="Waiting (hold period)" value={money(t.waiting)} hint={settings ? `${settings.holdDays}-day hold` : null} tone="text-amber-700" onClick={() => { setEntry("stage", "waiting"); setTab("earnings"); }} />
            <Tile icon={Wallet} label="Ready to pay" value={money(t.payable)} tone="text-sky-700" onClick={() => setTab("partners")} />
            <Tile icon={CheckCircle2} label="Paid" value={money(t.paid)} tone="text-emerald-700" onClick={() => setTab("payouts")} />
            <Tile icon={Users} label="Partners earning" value={`${t.earningPartners} / ${t.partners}`} onClick={() => setTab("partners")} />
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base">Commission by month</CardTitle></CardHeader>
              <CardContent className="h-64">
                {overview.monthly.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center pt-20">No commission earned yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.monthly}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} width={60} tickFormatter={(v) => money(v, true)} />
                      <Tooltip formatter={(v, name) => [money(v), name === "earned" ? "Earned" : "Refunded"]} />
                      <Bar dataKey="earned" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="refunds" fill="#f87171" radius={[0, 0, 4, 4]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Top partners</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {partners.filter((r) => r.net !== 0).slice(0, 6).map((r) => (
                  <button key={r.partner.id} className="w-full flex items-center justify-between text-sm hover:bg-gray-50 rounded px-2 py-1" onClick={() => { setEntry("partnerId", r.partner.id); setTab("earnings"); }}>
                    <span className="truncate text-left"><span className="font-medium text-gray-800">{r.partner.name}</span><span className="block text-xs text-gray-500">{ROLE_TEXT[r.partner.role]}{r.organization ? ` · ${r.organization.name}` : ""}</span></span>
                    <span className="font-semibold">{money(r.net)}</span>
                  </button>
                ))}
                {!partners.some((r) => r.net !== 0) && <p className="text-sm text-gray-500">No earnings yet.</p>}
                {overview.byProduct.length > 0 && (
                  <div className="pt-3 border-t">
                    <div className="text-xs font-semibold text-gray-500 mb-1">By product</div>
                    {overview.byProduct.map((p) => (
                      <div key={String(p.productId)} className="flex justify-between text-sm px-2"><span className="text-gray-700">{p.name}</span><span>{money(p.earned)}</span></div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          {isAdmin && !tenantId && overview.organizations?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">By organization</CardTitle></CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Organization</TableHead><TableHead className="text-right">Partners</TableHead><TableHead className="text-right">Earned</TableHead><TableHead className="text-right">Ready to pay</TableHead><TableHead className="text-right">Paid</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {overview.organizations.map((o) => (
                      <TableRow key={o.id} className="cursor-pointer hover:bg-gray-50" onClick={() => { setTenantId(String(o.id)); setTab("partners", { org: String(o.id) }); }}>
                        <TableCell className="font-medium">{o.name}</TableCell>
                        <TableCell className="text-right">{o.partners}</TableCell>
                        <TableCell className="text-right">{money(o.net)}</TableCell>
                        <TableCell className="text-right">{money(o.payable)}</TableCell>
                        <TableCell className="text-right">{money(o.paid)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {tab === "partners" && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  {!tenantId && isAdmin && <TableHead>Organization</TableHead>}
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Earned</TableHead>
                  <TableHead className="text-right">Refunds</TableHead>
                  <TableHead className="text-right">Waiting</TableHead>
                  <TableHead className="text-right">Ready to pay</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {partners.length === 0 && (
                  <TableRow><TableCell colSpan={10} className="text-center text-gray-500 py-10">No distributors or channel partners yet.</TableCell></TableRow>
                )}
                {partners.map((r) => (
                  <TableRow key={r.partner.id}>
                    <TableCell>
                      <button className="text-left" onClick={() => { setEntry("partnerId", r.partner.id); setTab("earnings"); }}>
                        <span className="font-medium text-gray-900 hover:underline">{r.partner.name}</span>
                        <span className="block text-xs text-gray-500">{ROLE_TEXT[r.partner.role]} · {r.partner.email}{r.partner.active ? "" : " · deactivated"}</span>
                      </button>
                    </TableCell>
                    {!tenantId && isAdmin && <TableCell className="text-sm">{r.organization?.name}</TableCell>}
                    <TableCell className="text-right text-sm">{r.rate ? `${r.rate.value}%` : "—"}{r.rate?.source === "partner" && <Badge className="ml-1 bg-violet-100 text-violet-700">own</Badge>}</TableCell>
                    <TableCell className="text-right text-sm">{r.sales}<span className="block text-xs text-gray-500">{money(r.salesValue)}</span></TableCell>
                    <TableCell className="text-right">{money(r.earned)}</TableCell>
                    <TableCell className="text-right text-red-600">{r.refunds ? money(r.refunds) : "—"}</TableCell>
                    <TableCell className="text-right text-amber-700">{money(r.waiting)}</TableCell>
                    <TableCell className={`text-right font-semibold ${r.payable < 0 ? "text-red-600" : "text-sky-700"}`}>{money(r.payable)}</TableCell>
                    <TableCell className="text-right text-emerald-700">{money(r.paid)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" disabled={!(r.payable > 0)} onClick={() => setPaying(r)} title={r.payable < 0 ? "This partner owes back refunded commission; it comes off their next payout" : undefined}><Banknote /> Pay</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "earnings" && (
        <Card>
          <CardContent className="p-0">
            <div className="flex flex-wrap gap-2 items-center px-4 py-3 border-b">
              <select className={selectCls} value={entryFilter.partnerId} onChange={(e) => setEntry("partnerId", e.target.value)} aria-label="Partner">
                <option value="">All partners</option>
                {partners.map((r) => <option key={r.partner.id} value={r.partner.id}>{r.partner.name}</option>)}
              </select>
              <select className={selectCls} value={entryFilter.stage} onChange={(e) => setEntry("stage", e.target.value)} aria-label="Status">
                <option value="">Any status</option>
                {Object.entries(STAGE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select className={selectCls} value={entryFilter.kind} onChange={(e) => setEntry("kind", e.target.value)} aria-label="Type">
                <option value="">Any type</option>
                {Object.entries(KIND_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <label className="text-xs text-gray-500 flex items-center gap-1">From <input type="date" className={selectCls} value={entryFilter.from} onChange={(e) => setEntry("from", e.target.value)} /></label>
              <label className="text-xs text-gray-500 flex items-center gap-1">To <input type="date" className={selectCls} value={entryFilter.to} onChange={(e) => setEntry("to", e.target.value)} /></label>
              <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv}><Download /> CSV</Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Partner</TableHead>
                    <TableHead>Customer · plan</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Sale (ex GST)</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead className="text-right">Commission</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!entries && <TableRow><TableCell colSpan={8} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline text-gray-400" /></TableCell></TableRow>}
                  {entries?.entries.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-gray-500 py-10">No earnings match these filters.</TableCell></TableRow>}
                  {entries?.entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-sm whitespace-nowrap">{fmtDate(e.at)}</TableCell>
                      <TableCell className="text-sm">{e.partner?.name}<span className="block text-xs text-gray-500">{ROLE_TEXT[e.partner?.role]}</span></TableCell>
                      <TableCell className="text-sm">{e.customer?.name || "—"}<span className="block text-xs text-gray-500">{[e.product?.name, e.planName].filter(Boolean).join(" · ")}{e.invoiceNumber ? ` · ${e.invoiceNumber}` : ""}</span></TableCell>
                      <TableCell className="text-sm">{KIND_TEXT[e.kind]}{e.note && <span className="block text-xs text-gray-500">{e.note}</span>}</TableCell>
                      <TableCell className="text-right text-sm">{money(e.baseAmount)}</TableCell>
                      <TableCell className="text-right text-sm">{e.rate}%</TableCell>
                      <TableCell className={`text-right font-medium ${e.amount < 0 ? "text-red-600" : ""}`}>{money(e.amount)}</TableCell>
                      <TableCell><Badge className={STAGE_STYLE[e.stage]}>{STAGE_TEXT[e.stage]}</Badge>{e.stage === "waiting" && <span className="block text-xs text-gray-500 mt-0.5">from {fmtDate(e.availableAt)}</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pager pg={entries?.pagination} onPage={(p) => setEntry("page", p)} />
          </CardContent>
        </Card>
      )}

      {tab === "payouts" && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paid on</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                  <TableHead className="text-right">TDS</TableHead>
                  <TableHead className="text-right">Sent</TableHead>
                  <TableHead>Method · reference</TableHead>
                  <TableHead>Recorded by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!payouts && <TableRow><TableCell colSpan={7} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline text-gray-400" /></TableCell></TableRow>}
                {payouts?.payouts.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-gray-500 py-10">No payouts recorded yet. Pay a partner from the Partners tab.</TableCell></TableRow>}
                {payouts?.payouts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-sm whitespace-nowrap">{fmtDate(p.paidAt)}</TableCell>
                    <TableCell className="text-sm">
                      <button className="text-left hover:underline" onClick={() => { setEntryFilter((f) => ({ ...f, partnerId: p.partner?.id || "", stage: "paid", page: 1 })); setTab("earnings"); }}>{p.partner?.name}</button>
                      <span className="block text-xs text-gray-500">{p.lines} line{p.lines === 1 ? "" : "s"}{p.note ? ` · ${p.note}` : ""}</span>
                    </TableCell>
                    <TableCell className="text-right">{money(p.gross)}</TableCell>
                    <TableCell className="text-right text-sm">{p.tds ? `${money(p.tds)} (${p.tdsRate}%)` : "—"}</TableCell>
                    <TableCell className="text-right font-semibold text-emerald-700">{money(p.net)}</TableCell>
                    <TableCell className="text-sm">{METHODS[p.method]}<span className="block text-xs font-mono text-gray-500">{p.reference}</span></TableCell>
                    <TableCell className="text-sm">{p.recordedBy?.name || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager pg={payouts?.pagination} onPage={setPayoutPage} />
          </CardContent>
        </Card>
      )}

      {tab === "rates" && <RatesTab tenantId={isAdmin ? tenantId : ""} onSaved={refresh} />}

      <PayDialog
        key={paying?.partner.id || "none"}
        row={paying}
        tdsRate={settings?.tdsRate || 0}
        tenantId={isAdmin ? tenantId : ""}
        onClose={() => setPaying(null)}
        onPaid={() => { setPaying(null); refresh(); }}
      />
      {tab === "partners" && isAdmin && !tenantId && partners.some((r) => r.payable > 0) && (
        <p className="text-xs text-gray-500 flex items-center gap-1"><Percent className="h-3 w-3" /> Choose an organization above to see its rates.</p>
      )}
    </div>
  );
}
