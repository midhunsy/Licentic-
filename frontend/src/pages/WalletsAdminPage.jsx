import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Wallet, Loader2, Download, Save, Info, Banknote, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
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
import { money, fmtDate, ROLE_TEXT } from "@/lib/commission";
import { ENTRY_TEXT, entryTone } from "@/lib/wallet";

const TABS = [["partners", "Partners"], ["statement", "Statement"], ["terms", "Terms"]];
const selectCls = "border rounded-md h-9 px-2 text-sm text-gray-900 bg-white";

function Tile({ label, value, hint }) {
  return (
    <Card><CardContent className="pt-5">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-2xl font-semibold text-gray-900 mt-1">{value}</div>
      {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
    </CardContent></Card>
  );
}

// A partner paid by bank: credit and a GST invoice follow
function BankDialog({ row, tenantId, onClose, onDone }) {
  const [form, setForm] = useState({ credit: 10000, reference: "", method: "bank_transfer", note: "" });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const credit = Number(form.credit) || 0;
  const subtotal = Math.round(credit * (1 - (row.discount || 0) / 100) * 100) / 100;
  const total = Math.round(subtotal * 118) / 100;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/wallet/record-payment", { ...form, credit, partnerId: row.partner.id, ...(tenantId ? { tenantId } : {}) });
      toast.success(data.message);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not record the payment");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record a bank payment from {row.partner.name}</DialogTitle>
            <DialogDescription>Their wallet is credited and a GST invoice is issued on what they paid.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">Credit to add
            <Input required type="number" min="1" value={form.credit} onChange={(e) => set("credit", e.target.value)} />
          </label>
          <div className="rounded-lg bg-gray-50 border p-3 text-sm flex justify-between">
            <span className="text-gray-600">They should have paid ({row.discount || 0}% off, with GST)</span>
            <span className="font-semibold">{money(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-gray-700 space-y-1">Method
              <select className={`${selectCls} w-full`} value={form.method} onChange={(e) => set("method", e.target.value)}>
                <option value="bank_transfer">Bank transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm text-gray-700 space-y-1">Reference (UTR)
              <Input required minLength={3} maxLength={100} value={form.reference} onChange={(e) => set("reference", e.target.value)} />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Banknote />} Add credit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// A correction, with a reason that stays on the statement
function AdjustDialog({ row, tenantId, onClose, onDone }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await API.post("/api/wallet/adjust", { partnerId: row.partner.id, amount: Number(amount), reason, ...(tenantId ? { tenantId } : {}) });
      toast.success("Wallet corrected");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not correct the wallet");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Correct {row.partner.name}&apos;s wallet</DialogTitle>
            <DialogDescription>Balance now: {money(row.balance)}. No invoice is issued. The partner sees the reason.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">Amount (use a minus to take off)
            <Input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 500 or -500" />
          </label>
          <label className="block text-sm text-gray-700 space-y-1">Reason
            <Input required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Duplicate bank entry" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Pencil />} Save correction</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TermsTab({ tenantId, onSaved }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const q = tenantId ? `?tenantId=${tenantId}` : "";

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/wallet/settings${q}`)
      .then(({ data: d }) => {
        if (cancelled) return;
        setData(d);
        setForm(d.settings);
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load wallet terms"));
    return () => {
      cancelled = true;
    };
  }, [q]);

  if (!form) return <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const num = (k) => (e) => set(k, e.target.value === "" ? 0 : Number(e.target.value));
  const setTerm = (i, patch) => set("partnerTerms", form.partnerTerms.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, partnerTerms: form.partnerTerms.filter((t) => t.partnerId), ...(tenantId ? { tenantId } : {}) };
      const { data: d } = await API.put(`/api/wallet/settings${q}`, body);
      setForm(d.settings);
      toast.success("Wallet terms saved");
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const example = 10000 * (1 - (form.defaultDiscount.channel_partner || 0) / 100);
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
            <span>
              <span className="font-semibold text-gray-900">Let partners use a prepaid wallet</span>
              <span className="block text-sm text-gray-500">Partners buy credit at a discount and spend it at list price to activate customers. Stock pools and Allocate License keep working as they do now.</span>
            </span>
          </label>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Check with your CA before turning this on: you invoice the partner for credit, and the partner invoices their customer. Licentic issues no customer invoice for wallet activations.
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Distributor discount on credit (%)
              <Input type="number" min="0" max="100" value={form.defaultDiscount.distributor} onChange={(e) => set("defaultDiscount", { ...form.defaultDiscount, distributor: Number(e.target.value) || 0 })} />
            </label>
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Channel partner discount on credit (%)
              <Input type="number" min="0" max="100" value={form.defaultDiscount.channel_partner} onChange={(e) => set("defaultDiscount", { ...form.defaultDiscount, channel_partner: Number(e.target.value) || 0 })} />
              <span className="block text-xs font-normal text-gray-500">₹10,000 of credit costs them ₹{example.toLocaleString("en-IN")} + GST.</span>
            </label>
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Minimum top-up (₹ of credit)
              <Input type="number" min="1" value={form.minTopUp} onChange={num("minTopUp")} />
            </label>
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Sold in multiples of (₹)
              <Input type="number" min="1" value={form.topUpMultiple} onChange={num("topUpMultiple")} />
            </label>
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Days a partner can undo an activation
              <Input type="number" min="0" max="90" value={form.reversalDays} onChange={num("reversalDays")} />
            </label>
            <label className="text-sm font-medium text-gray-700 space-y-1 block">Warn the partner below (₹)
              <Input type="number" min="0" value={form.lowBalance} onChange={num("lowBalance")} />
            </label>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-700">Who can use a wallet</div>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" checked={form.scope === "all"} onChange={() => set("scope", "all")} /> Every partner</label>
              <label className="flex items-center gap-2"><input type="radio" checked={form.scope === "selected"} onChange={() => set("scope", "selected")} /> Only the partners I choose</label>
            </div>
            {form.scope === "selected" && (
              <div className="grid sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto border rounded-md p-2">
                {data.partners.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.partnerIds.map(String).includes(String(p.id))}
                      onChange={(e) => set("partnerIds", e.target.checked ? [...form.partnerIds, p.id] : form.partnerIds.filter((id) => String(id) !== String(p.id)))}
                    />
                    {p.name} <span className="text-xs text-gray-500">{ROLE_TEXT[p.role]}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Down the partner chain</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="font-medium text-gray-700">Where does a channel partner under a distributor get credit?</div>
          <label className="flex items-start gap-2">
            <input type="radio" className="mt-1" checked={form.cpFunding !== "direct"} onChange={() => set("cpFunding", "distributor")} />
            <span><b>From their distributor.</b> <span className="text-gray-500">The distributor buys credit from you and passes it on at the discount they choose for each channel partner (never more than their own); the difference is the distributor&apos;s margin. Channel partners without a distributor buy from you.</span></span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" className="mt-1" checked={form.cpFunding === "direct"} onChange={() => set("cpFunding", "direct")} />
            <span><b>From you, directly.</b> <span className="text-gray-500">Every partner tops up from you. Distributors can still pass credit on.</span></span>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Volume price and bonus months</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="space-y-2">
            <p className="text-gray-500">Activating many users or devices at once costs less. The best tier reached applies to the whole activation.</p>
            {(form.volumeTiers || []).map((t, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="text-gray-600">From</span>
                <Input className="w-24" type="number" min="2" value={t.minUsers} onChange={(e) => set("volumeTiers", form.volumeTiers.map((x, j) => (j === i ? { ...x, minUsers: Number(e.target.value) || 2 } : x)))} aria-label="From users" />
                <span className="text-gray-600">users,</span>
                <Input className="w-20" type="number" min="0" max="90" value={t.discount} onChange={(e) => set("volumeTiers", form.volumeTiers.map((x, j) => (j === i ? { ...x, discount: Number(e.target.value) || 0 } : x)))} aria-label="Discount %" />
                <span className="text-gray-600">% off</span>
                <Button variant="ghost" size="icon" aria-label="Remove tier" onClick={() => set("volumeTiers", form.volumeTiers.filter((_, j) => j !== i))}><Trash2 className="text-red-500" /></Button>
              </div>
            ))}
            <Button variant="outline" size="sm" disabled={(form.volumeTiers || []).length >= 10} onClick={() => set("volumeTiers", [...(form.volumeTiers || []), { minUsers: ((form.volumeTiers || []).at(-1)?.minUsers || 0) + 5 || 5, discount: 5 }])}><Plus /> Add a tier</Button>
          </div>
          <div className="space-y-2">
            <p className="text-gray-500">Free months added to a license activated from a wallet (a promotion, e.g. a yearly plan with 1 bonus month).</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half-yearly", "Half-yearly"], ["yearly", "Yearly"]].map(([k, l]) => (
                <label key={k} className="block space-y-1 font-medium text-gray-700">{l}
                  <Input type="number" min="0" max="12" value={form.bonusMonths?.[k] ?? 0} onChange={(e) => set("bonusMonths", { ...form.bonusMonths, [k]: Number(e.target.value) || 0 })} />
                </label>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Special terms for individual partners</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-gray-500">Their own discount, and credit they may go below zero by. Leave the discount blank to use the rate for their role.</p>
          {form.partnerTerms.map((t, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-b last:border-b-0 py-2">
              <select className={`${selectCls} flex-1 min-w-48`} value={t.partnerId || ""} onChange={(e) => setTerm(i, { partnerId: e.target.value })} aria-label="Partner">
                <option value="">Choose a partner…</option>
                {data.partners.map((p) => <option key={p.id} value={p.id}>{p.name} · {ROLE_TEXT[p.role]}</option>)}
              </select>
              <Input className="w-28" type="number" min="0" max="100" placeholder="Discount %" value={t.discount ?? ""} onChange={(e) => setTerm(i, { discount: e.target.value === "" ? null : Number(e.target.value) })} aria-label="Discount" />
              <Input className="w-36" type="number" min="0" placeholder="Credit limit ₹" value={t.creditLimit || ""} onChange={(e) => setTerm(i, { creditLimit: Number(e.target.value) || 0 })} aria-label="Credit limit" />
              <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => set("partnerTerms", form.partnerTerms.filter((_, j) => j !== i))}><Trash2 className="text-red-500" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" disabled={!data.partners.length} onClick={() => set("partnerTerms", [...form.partnerTerms, { partnerId: "", discount: null, creditLimit: 0 }])}><Plus /> Add special terms</Button>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save terms</Button>
      </div>
    </div>
  );
}

export default function WalletsAdminPage() {
  const { user } = useAuth();
  const isAdmin = effectiveRole(user) === "admin";
  const [tab, setTab] = useState("partners");
  const [tenantId, setTenantId] = useState("");
  const [orgs, setOrgs] = useState([]);
  const [overview, setOverview] = useState(null);
  const [statement, setStatement] = useState(null);
  const [filter, setFilter] = useState({ partnerId: "", type: "", page: 1 });
  const [bank, setBank] = useState(null);
  const [adjust, setAdjust] = useState(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const orgQuery = isAdmin && tenantId ? `tenantId=${tenantId}` : "";

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    API.get("/api/organizations").then(({ data: d }) => !cancelled && setOrgs(d.organizations || [])).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/wallet/overview?${orgQuery}`)
      .then(({ data }) => !cancelled && setOverview(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load wallets"));
    return () => {
      cancelled = true;
    };
  }, [orgQuery, tick]);

  useEffect(() => {
    if (tab !== "statement") return;
    let cancelled = false;
    const p = new URLSearchParams({ page: String(filter.page), limit: "25" });
    if (filter.partnerId) p.set("partnerId", filter.partnerId);
    if (filter.type) p.set("type", filter.type);
    if (orgQuery) p.set("tenantId", tenantId);
    API.get(`/api/wallet/entries?${p}`)
      .then(({ data }) => !cancelled && setStatement(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load the statement"));
    return () => {
      cancelled = true;
    };
  }, [tab, filter, orgQuery, tenantId, tick]);

  const undo = async (e) => {
    if (!window.confirm(`Undo this for ${e.customer?.name || "the customer"}? Their license stops working and the credit returns to ${e.partner?.name}.`)) return;
    try {
      const { data } = await API.post(`/api/wallet/entries/${e.id}/reverse`);
      toast.success(data.message);
      refresh();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not undo");
    }
  };

  const exportCsv = () => {
    const p = new URLSearchParams({ format: "csv" });
    if (filter.partnerId) p.set("partnerId", filter.partnerId);
    if (filter.type) p.set("type", filter.type);
    if (orgQuery) p.set("tenantId", tenantId);
    downloadFile(`/api/wallet/entries?${p}`, `wallets-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Could not download the CSV"));
  };

  const t = overview?.totals;
  const settings = overview?.settings;
  const rows = overview?.partners || [];
  const tabs = TABS.filter(([k]) => k !== "terms" || !isAdmin || tenantId);
  const pg = statement?.pagination;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Wallet className="h-6 w-6 text-emerald-600" /> Partner wallets</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">Prepaid credit: what partners have bought, spent and still hold.</p>
        </div>
        {isAdmin && (
          <select className={selectCls} value={tenantId} onChange={(e) => { setTenantId(e.target.value); if (!e.target.value && tab === "terms") setTab("partners"); }} aria-label="Organization">
            <option value="">All organizations</option>
            {orgs.map((o) => <option key={o._id || o.id} value={o._id || o.id}>{o.name}</option>)}
          </select>
        )}
      </div>

      {settings && !settings.enabled && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Wallets are off, so partners can't buy or spend credit. <button className="underline font-medium" onClick={() => setTab("terms")}>Set the terms and turn them on</button>.</span>
        </div>
      )}

      {t && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Tile label="Credit partners hold" value={money(t.balance)} hint="Unused prepaid credit" />
          <Tile label="Credit bought" value={money(t.bought)} />
          <Tile label="Credit spent" value={money(t.spent)} hint={`${t.activations} activation${t.activations === 1 ? "" : "s"}`} />
          <Tile label="Partners" value={t.partners} />
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === k ? "border-sky-600 text-sky-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{label}</button>
        ))}
      </div>

      {tab === "partners" && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Discount</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Bought</TableHead>
                  <TableHead className="text-right">Through the chain</TableHead>
                  <TableHead className="text-right">Spent</TableHead>
                  <TableHead className="text-right">Activations</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-gray-500 py-10">No partners yet.</TableCell></TableRow>}
                {rows.map((r) => (
                  <TableRow key={r.partner.id}>
                    <TableCell>
                      <button className="text-left" onClick={() => { setFilter({ partnerId: r.partner.id, type: "", page: 1 }); setTab("statement"); }}>
                        <span className="font-medium text-gray-900 hover:underline">{r.partner.name}</span>
                        <span className="block text-xs text-gray-500">{ROLE_TEXT[r.partner.role]} · {r.partner.email}</span>
                      </button>
                    </TableCell>
                    <TableCell className="text-right text-sm">{r.discount !== undefined ? `${r.discount}%` : "—"}{r.allowed === false && <Badge className="ml-1 bg-gray-100 text-gray-600">no wallet</Badge>}</TableCell>
                    <TableCell className={`text-right font-semibold ${r.balance < 0 ? "text-red-600" : "text-gray-900"}`}>{money(r.balance)}</TableCell>
                    <TableCell className="text-right">{money(r.bought)}</TableCell>
                    <TableCell className="text-right text-xs text-gray-600">
                      {r.received ? <span title="Credit received from their distributor">+{money(r.received)} in</span> : null}
                      {r.transferred ? <span title="Credit passed on to their channel partners">{r.received ? " · " : ""}{money(r.transferred)} out</span> : null}
                      {!r.received && !r.transferred ? "—" : null}
                    </TableCell>
                    <TableCell className="text-right">{money(r.spent)}</TableCell>
                    <TableCell className="text-right text-sm">{r.activations}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {(!isAdmin || tenantId) && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setBank(r)}><Banknote /> Bank payment</Button>{" "}
                          <Button size="sm" variant="ghost" onClick={() => setAdjust(r)}><Pencil /> Correct</Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "statement" && (
        <Card>
          <CardContent className="p-0">
            <div className="flex flex-wrap gap-2 items-center px-4 py-3 border-b">
              <select className={selectCls} value={filter.partnerId} onChange={(e) => setFilter({ ...filter, partnerId: e.target.value, page: 1 })} aria-label="Partner">
                <option value="">All partners</option>
                {rows.map((r) => <option key={r.partner.id} value={r.partner.id}>{r.partner.name}</option>)}
              </select>
              <select className={selectCls} value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value, page: 1 })} aria-label="Type">
                <option value="">Everything</option>
                {Object.entries(ENTRY_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv}><Download /> CSV</Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Partner</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!statement && <TableRow><TableCell colSpan={6} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline text-gray-400" /></TableCell></TableRow>}
                  {statement?.entries.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-gray-500 py-10">Nothing here yet.</TableCell></TableRow>}
                  {statement?.entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-sm whitespace-nowrap">{fmtDate(e.at)}</TableCell>
                      <TableCell className="text-sm">{e.partner?.name}</TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium text-gray-900">{ENTRY_TEXT[e.type]}</span>
                        {e.reversedAt && <Badge className="ml-2 bg-gray-100 text-gray-600">Undone</Badge>}
                        <span className="block text-xs text-gray-500">{[e.customer?.name || e.counterparty?.name, e.product?.name, e.planName, e.users ? `${e.users} users` : null, e.salesPerson?.name, e.reference, e.note].filter(Boolean).join(" · ")}</span>
                      </TableCell>
                      <TableCell className={`text-right font-medium ${entryTone(e.amount)}`}>{e.amount > 0 ? "+" : ""}{money(e.amount)}</TableCell>
                      <TableCell className="text-right text-sm">{money(e.balanceAfter)}</TableCell>
                      <TableCell className="text-right">
                        {["activation", "renewal"].includes(e.type) && !e.reversedAt && <Button variant="ghost" size="sm" onClick={() => undo(e)}><Undo2 /> Undo</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {pg?.totalPages > 1 && (
              <div className="flex items-center justify-end gap-2 px-4 py-3 border-t text-sm">
                <span className="text-gray-500">Page {pg.page} of {pg.totalPages}</span>
                <Button size="sm" variant="outline" disabled={pg.page <= 1} onClick={() => setFilter({ ...filter, page: pg.page - 1 })}>Previous</Button>
                <Button size="sm" variant="outline" disabled={pg.page >= pg.totalPages} onClick={() => setFilter({ ...filter, page: pg.page + 1 })}>Next</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "terms" && <TermsTab tenantId={isAdmin ? tenantId : ""} onSaved={refresh} />}

      {bank && <BankDialog row={bank} tenantId={isAdmin ? tenantId : ""} onClose={() => setBank(null)} onDone={() => { setBank(null); refresh(); }} />}
      {adjust && <AdjustDialog row={adjust} tenantId={isAdmin ? tenantId : ""} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); refresh(); }} />}
    </div>
  );
}
