import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import {
  Share2, Plus, Copy, Download, Loader2, MousePointerClick, UserPlus, ShoppingCart, IndianRupee, Link2, Search, Pause, Play, Undo2, ExternalLink, Gift, Settings2,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { effectiveRole } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SearchSelect from "@/components/ui/search-select";
import ProgramDialog from "@/components/referrals/ProgramDialog";
import RewardsPanel from "@/components/referrals/RewardsPanel";
import { PageHeader } from "@/components/dashboard/kit";

// Minus first (−₹477.6), never "₹-477.6"
const inr = (n) => {
  const v = Number(n || 0);
  return `${v < 0 ? "−" : ""}₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "–");
const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["365", "12 months"]];
const ROLE = { distributor: "Distributor", channel_partner: "Channel partner" };
const STATUS = {
  active: ["Active customer", "bg-emerald-50 text-emerald-700"],
  lapsed: ["Licence ended", "bg-amber-50 text-amber-800"],
  refunded: ["Refunded", "bg-red-50 text-red-700"],
  signed_up: ["Signed up, not bought", "bg-gray-100 text-gray-600"],
};
const selectCls = "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";

const copy = async (text, what = "Copied") => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(what);
  } catch {
    toast.error("Clipboard not available");
  }
};

function Tile({ icon: Icon, label, value, hint }) {
  return (
    <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
      <div className="flex items-center gap-2 text-xs font-medium text-gray-500"><Icon className="h-4 w-4 text-sky-600" /> {label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

function NewLinkDialog({ open, onClose, onCreated, isOrg, partners }) {
  const [opts, setOpts] = useState(null);
  const [form, setForm] = useState({ productId: "", type: "checkout", licenseId: "", site: "", path: "", label: "", partnerId: "" });
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCreated(null);
    API.get("/api/referrals/options")
      .then(({ data }) => {
        setOpts(data);
        const first = data.products.find((p) => p.plans.length) || data.products[0];
        setForm((f) => ({ ...f, productId: f.productId || first?.id || "", licenseId: "", site: data.websites[0] || "" }));
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load products"));
  }, [open]);

  const product = opts?.products.find((p) => String(p.id) === String(form.productId));
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const landing = form.type === "checkout" ? { type: "checkout", licenseId: form.licenseId || product?.plans[0]?.licenseId } : { type: "website", url: `${form.site}${form.path.startsWith("/") || !form.path ? form.path : `/${form.path}`}` };
      const { data } = await API.post("/api/referrals/links", {
        productId: form.productId,
        label: form.label.trim() || null,
        landing,
        ...(isOrg ? { partnerId: form.partnerId } : {}),
      });
      setCreated(data.link);
      onCreated();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create the link");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {created ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Your referral link is ready</DialogTitle>
              <DialogDescription>Share it anywhere: WhatsApp, email, your website. Every click, sign-up and purchase through it is tracked here.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3">
              <code className="flex-1 break-all text-sm text-gray-900">{created.shareUrl}</code>
              <Button size="sm" onClick={() => copy(created.shareUrl, "Link copied")}><Copy /> Copy</Button>
            </div>
            <p className="text-xs text-gray-500">Code <b className="font-mono">{created.code}</b> · {created.product?.name} · opens {created.landing.type === "checkout" ? "Licentic checkout" : created.landing.url}</p>
            <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>New referral link</DialogTitle>
              <DialogDescription>One link per product (and per campaign, if you like). People who buy through it are credited to you.</DialogDescription>
            </DialogHeader>
            {!opts ? (
              <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
            ) : (
              <>
                {isOrg && (
                  <label className="block space-y-1 text-sm text-gray-700">
                    <span className="font-medium">For partner</span>
                    <SearchSelect value={form.partnerId} onChange={set("partnerId")} options={partners.map((p) => ({ value: p._id, label: p.name, description: p.email, badge: ROLE[p.role] }))} placeholder="Pick a partner" searchPlaceholder="Search partners…" aria-label="Partner" />
                  </label>
                )}
                <label className="block space-y-1 text-sm text-gray-700">
                  <span className="font-medium">Product</span>
                  <SearchSelect value={form.productId} onChange={(v) => setForm((f) => ({ ...f, productId: v, licenseId: "" }))} options={opts.products.map((p) => ({ value: p.id, label: p.name, badge: p.plans.length ? `${p.plans.length} plan${p.plans.length === 1 ? "" : "s"}` : "no plans on sale" }))} searchPlaceholder="Search products…" aria-label="Product" />
                </label>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-gray-700">The link opens</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[["checkout", "Licentic checkout", "Buy a plan straight away"], ["website", "The product's website", "Pages on your allowed websites"]].map(([v, l, d]) => (
                      <button key={v} type="button" onClick={() => setForm((f) => ({ ...f, type: v }))} aria-pressed={form.type === v} className={`rounded-lg border p-3 text-left text-sm ${form.type === v ? "border-sky-500 bg-sky-50" : "border-gray-200 hover:bg-gray-50"}`}>
                        <span className="block font-medium text-gray-900">{l}</span>
                        <span className="text-xs text-gray-500">{d}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                {form.type === "checkout" ? (
                  product?.plans.length ? (
                    <label className="block space-y-1 text-sm text-gray-700">
                      <span className="font-medium">Plan</span>
                      <select className={`${selectCls} w-full`} value={form.licenseId || product.plans[0].licenseId} onChange={set("licenseId")}>
                        {product.plans.map((p) => <option key={p.licenseId} value={p.licenseId}>{p.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">This product has no plan on sale right now. Link to its website instead.</p>
                  )
                ) : opts.websites.length ? (
                  <div className="grid grid-cols-[1fr_1fr] gap-2">
                    <label className="block space-y-1 text-sm text-gray-700">
                      <span className="font-medium">Website</span>
                      <select className={`${selectCls} w-full`} value={form.site} onChange={set("site")}>
                        {opts.websites.map((w) => <option key={w} value={w}>{w}</option>)}
                      </select>
                    </label>
                    <label className="block space-y-1 text-sm text-gray-700">
                      <span className="font-medium">Page (optional)</span>
                      <Input value={form.path} onChange={set("path")} placeholder="/pricing" maxLength={200} />
                    </label>
                  </div>
                ) : (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">No websites are allowed yet. Your organization adds them in System Settings.</p>
                )}
                <label className="block space-y-1 text-sm text-gray-700">
                  <span className="font-medium">Name (optional)</span>
                  <Input value={form.label} onChange={set("label")} placeholder="e.g. WhatsApp group, Expo 2026" maxLength={80} />
                </label>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                  <Button type="submit" disabled={saving || !form.productId || (isOrg && !form.partnerId)}>{saving ? <Loader2 className="animate-spin" /> : <Link2 />} Create link</Button>
                </DialogFooter>
              </>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

const EVENT = {
  click: [MousePointerClick, "Opened the referral link", "text-sky-600"],
  signup: [UserPlus, "Created an account", "text-violet-600"],
  purchase: [ShoppingCart, "Paid", "text-emerald-600"],
  refund: [Undo2, "Refunded", "text-red-600"],
};

function ClientDialog({ clientId, onClose }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!clientId) return;
    API.get(`/api/referrals/clients/${clientId}`)
      .then(({ data: d }) => setData(d))
      .catch((err) => {
        toast.error(err.response?.data?.message || "Could not load the client");
        onClose();
      });
  }, [clientId, onClose]);

  return (
    <Dialog open={!!clientId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{data?.client.name || "Referred client"}</DialogTitle>
          <DialogDescription>{data ? <>{data.client.email} · referred by {data.partner?.name || "a partner"}{data.link ? <> with <span className="font-mono">{data.link.code}</span>{data.link.label ? ` (${data.link.label})` : ""}</> : null}</> : "Loading…"}</DialogDescription>
        </DialogHeader>
        {!data ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : (
          <div className="space-y-4">
            <ol className="relative space-y-3 border-l border-gray-200 pl-5">
              {data.timeline.map((e, i) => {
                const [Icon, label, tone] = EVENT[e.type] || EVENT.click;
                return (
                  <li key={i} className="relative">
                    <span className="absolute -left-[29px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-gray-200 bg-white"><Icon className={`h-3 w-3 ${tone}`} /></span>
                    <div className="text-sm text-gray-900">
                      {label}
                      {e.type === "purchase" && <> {inr(e.amount)}{e.product ? ` for ${e.product}` : ""}{e.firstPurchase && <span className="ml-1.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-700">first purchase</span>}</>}
                      {e.type === "refund" && <> {inr(Math.abs(e.amount))}</>}
                    </div>
                    <div className="text-xs text-gray-500">{new Date(e.at).toLocaleString("en-IN")}{e.detail ? ` · ${e.detail}` : ""}</div>
                  </li>
                );
              })}
            </ol>
            {data.licenses.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Licences</h3>
                <ul className="mt-1 divide-y divide-gray-100 text-sm">
                  {data.licenses.map((l, i) => (
                    <li key={i} className="flex justify-between py-1.5"><span>{l.product} · {l.plan}</span><span className="text-gray-500">{l.status} · until {day(l.endDate)}</span></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function ReferralsPage() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const isOrg = role === "company";
  const [range, setRange] = useState("30");
  const [partnerId, setPartnerId] = useState("");
  const [productId, setProductId] = useState("");
  const [summary, setSummary] = useState(null);
  const [links, setLinks] = useState(null);
  const [clients, setClients] = useState(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [openClient, setOpenClient] = useState(null);
  const [partners, setPartners] = useState([]);
  const [products, setProducts] = useState([]);
  const [program, setProgram] = useState(null); // organization: settings; partner: their reward and the terms
  const [programOpen, setProgramOpen] = useState(false);
  const [programKey, setProgramKey] = useState(0);
  const [showTerms, setShowTerms] = useState(false);
  const closeClient = useCallback(() => setOpenClient(null), []);

  useEffect(() => {
    if (role === "channel_partner") return;
    API.get("/api/user/role-users")
      .then(({ data }) => setPartners((data.users || []).filter((u) => ["distributor", "channel_partner"].includes(u.role))))
      .catch(() => {});
  }, [role]);
  useEffect(() => {
    API.get("/api/referrals/options").then(({ data }) => setProducts(data.products || [])).catch(() => {});
  }, []);
  useEffect(() => {
    API.get("/api/referrals/program").then(({ data }) => setProgram(data.settings || data.program)).catch(() => {});
  }, [programKey]);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);
  const pickPartner = (v) => {
    setPartnerId(v);
    setPage(1);
  };
  const pickProduct = (v) => {
    setProductId(v);
    setPage(1);
  };

  const filter = useMemo(() => {
    const p = new URLSearchParams();
    if (partnerId) p.set("partnerId", partnerId);
    if (productId) p.set("productId", productId);
    return p;
  }, [partnerId, productId]);

  // Reloads after a change (new link, paused link) without changing the filters
  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);
  useEffect(() => {
    let cancelled = false;
    const from = new Date(Date.now() - Number(range) * 86_400_000).toISOString();
    const sp = new URLSearchParams(filter);
    sp.set("from", from);
    const cp = new URLSearchParams(filter);
    cp.set("page", page);
    if (query) cp.set("q", query);
    Promise.all([API.get(`/api/referrals/summary?${sp}`), API.get(`/api/referrals/links?${filter}`), API.get(`/api/referrals/clients?${cp}`)])
      .then(([s, l, c]) => {
        if (cancelled) return; // a newer request is on its way
        setSummary(s.data);
        setLinks(l.data.links);
        setClients(c.data);
      })
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load referrals"));
    return () => {
      cancelled = true;
    };
  }, [range, filter, page, query, reloadKey]);

  const toggle = async (link) => {
    try {
      const { data } = await API.patch(`/api/referrals/links/${link.id}`, { active: !link.active });
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the link");
    }
  };

  const exportCsv = async () => {
    try {
      const res = await API.get(`/api/referrals/clients/export?${filter}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `referred-clients-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Could not export");
    }
  };

  const canEdit = (link) => isOrg || String(link.partner?.id) === String(user?._id);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader
        icon={Share2}
        title="Referrals"
        description={isOrg ? "Partners share referral links for your products. See every click, sign-up and purchase they bring, and each referred client's history." : "Share a link for a product. Every click, sign-up and purchase through it is credited to you and tracked here."}
        actions={
          <>
            {isOrg && <Button variant="outline" onClick={() => setProgramOpen(true)}><Settings2 /> Program &amp; rewards</Button>}
            <Button variant="outline" onClick={exportCsv}><Download /> Clients CSV</Button>
            {(role !== "company" || partners.length > 0) && <Button onClick={() => setCreating(true)}><Plus /> New referral link</Button>}
          </>
        }
      />

      {program && (
        <div data-surface className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center ${program.enabled ? "border-emerald-200 bg-emerald-50/60" : "border-gray-200 bg-white"}`}>
          <Gift className={`h-5 w-5 shrink-0 ${program.enabled ? "text-emerald-600" : "text-gray-400"}`} />
          <div className="min-w-0 flex-1 text-sm">
            {isOrg ? (
              program.enabled ? (
                <><b className="text-gray-900">Rewards are on:</b> {program.reward?.type === "fixed" ? `₹${program.reward.value} per payment` : `${program.reward?.value}% of each payment (before GST)`}, {program.appliesTo === "first" ? "on the client's first purchase" : program.recurringMonths > 0 ? `on every payment for ${program.recurringMonths} months` : "on every payment"}, {program.holdDays > 0 ? `payable after ${program.holdDays} day${program.holdDays === 1 ? "" : "s"}` : "payable straight away"}{program.tdsRate ? `, ${program.tdsRate}% TDS` : ""}{(program.partnerRules?.length || program.productRules?.length) ? " (with some partner or product rates)" : ""}.</>
              ) : (
                <><b className="text-gray-900">Rewards are off.</b> Referrals are tracked; turn rewards on to pay partners for the clients they bring.</>
              )
            ) : (
              <>
                <b className="text-gray-900">{program.enabled ? "You earn:" : "Rewards are not on yet."}</b> {program.enabled ? program.summary : "Your referrals are tracked, and rewards can be turned on by your organization."}
                {program.enabled && program.productRules && <span className="text-gray-600"> Some products have their own rate.</span>}
                {program.terms && (
                  <button type="button" className="ml-2 text-xs font-medium text-sky-700 hover:underline" onClick={() => setShowTerms((v) => !v)}>{showTerms ? "Hide terms" : "Terms"}</button>
                )}
                {showTerms && <p className="mt-2 whitespace-pre-wrap text-xs text-gray-600">{program.terms}</p>}
              </>
            )}
          </div>
          {isOrg && <Button size="sm" variant="outline" onClick={() => setProgramOpen(true)}>{program.enabled ? "Change" : "Set up rewards"}</Button>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {role !== "channel_partner" && (
          <SearchSelect className="w-60" value={partnerId} onChange={pickPartner} options={partners.map((p) => ({ value: p._id, label: p.name, badge: ROLE[p.role] }))} placeholder="All partners" searchPlaceholder="Search partners…" clearable aria-label="Partner" />
        )}
        <SearchSelect className="w-56" value={productId} onChange={pickProduct} options={products.map((p) => ({ value: p.id, label: p.name }))} placeholder="All products" searchPlaceholder="Search products…" clearable aria-label="Product" />
        <div className="ml-auto inline-flex rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Period">
          {RANGES.map(([v, l]) => (
            <button key={v} type="button" onClick={() => setRange(v)} aria-pressed={range === v} className={`rounded-md px-3 py-1.5 text-xs font-medium ${range === v ? "bg-sky-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile icon={MousePointerClick} label="Clicks" value={summary?.clicks ?? "–"} hint={summary ? `${summary.visitors} visitor${summary.visitors === 1 ? "" : "s"}` : null} />
        <Tile icon={UserPlus} label="Sign-ups" value={summary?.signups ?? "–"} />
        <Tile icon={ShoppingCart} label="Bought (first time)" value={summary?.conversions ?? "–"} hint={summary ? `${summary.conversionRate}% of visitors` : null} />
        <Tile icon={IndianRupee} label="Revenue from referrals" value={summary ? inr(summary.revenue) : "–"} hint={summary ? `${summary.purchases} payment${summary.purchases === 1 ? "" : "s"}, incl. renewals` : null} />
        <Tile icon={Link2} label="Links" value={summary ? `${summary.activeLinks} on` : "–"} hint={summary ? `${summary.links} in total` : null} />
      </div>

      {summary?.daily?.length > 0 && (
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-gray-900">Clicks and first purchases by day</h2>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.daily}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="day" tick={{ fontSize: "0.7rem" }} tickFormatter={(d) => d.slice(5)} />
                <YAxis allowDecimals={false} tick={{ fontSize: "0.7rem" }} width={32} />
                <Tooltip />
                <Legend />
                <Bar dataKey="clicks" name="Clicks" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="signups" name="Sign-ups" fill="var(--chart-3)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="conversions" name="First purchases" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <Tabs defaultValue="clients">
        <TabsList>
          <TabsTrigger value="clients">Referred clients</TabsTrigger>
          <TabsTrigger value="rewards">Rewards</TabsTrigger>
          <TabsTrigger value="links">Links</TabsTrigger>
          {role !== "channel_partner" && <TabsTrigger value="partners">Partners</TabsTrigger>}
          <TabsTrigger value="products">Products</TabsTrigger>
        </TabsList>

        <TabsContent value="clients" className="mt-4">
          <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
            <div className="border-b border-gray-100 p-3">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input className="h-10 pl-9" placeholder="Search clients by name or email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search clients" />
              </div>
            </div>
            {!clients ? (
              <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
            ) : clients.clients.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-gray-500">{query ? "No referred client matches." : "No referred clients yet. When someone signs up or buys through a referral link, they appear here."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-gray-500">
                    <tr className="border-b border-gray-100">
                      <th className="px-4 py-2 font-medium">Client</th>
                      {role !== "channel_partner" && <th className="px-4 py-2 font-medium">Partner</th>}
                      <th className="px-4 py-2 font-medium">Product · link</th>
                      <th className="px-4 py-2 font-medium">Referred</th>
                      <th className="px-4 py-2 text-right font-medium">Purchases</th>
                      <th className="px-4 py-2 text-right font-medium">Revenue</th>
                      <th className="px-4 py-2 text-right font-medium">Reward</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {clients.clients.map((c) => {
                      const [label, tone] = STATUS[c.status] || STATUS.signed_up;
                      return (
                        <tr key={c.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpenClient(c.id)}>
                          <td className="px-4 py-2.5"><div className="font-medium text-gray-900">{c.name}</div><div className="text-xs text-gray-500">{c.email}</div></td>
                          {role !== "channel_partner" && <td className="px-4 py-2.5"><div>{c.partner?.name || "–"}</div><div className="text-xs text-gray-500">{ROLE[c.partner?.role] || ""}</div></td>}
                          <td className="px-4 py-2.5"><div>{c.product || "–"}</div><div className="text-xs text-gray-500"><span className="font-mono">{c.link?.code}</span>{c.link?.label ? ` · ${c.link.label}` : ""}</div></td>
                          <td className="px-4 py-2.5 whitespace-nowrap">{day(c.referredAt)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{c.purchases}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{inr(c.revenue)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{c.reward ? inr(c.reward) : "–"}</td>
                          <td className="px-4 py-2.5"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {clients?.pages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
                <span>Page {clients.page} of {clients.pages} · {clients.total} clients</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= clients.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="links" className="mt-4">
          <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs overflow-x-auto">
            {!links ? (
              <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
            ) : links.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-gray-500">No referral links yet. Create one with <b>New referral link</b>.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-gray-500">
                  <tr className="border-b border-gray-100">
                    <th className="px-4 py-2 font-medium">Link</th>
                    {role !== "channel_partner" && <th className="px-4 py-2 font-medium">Partner</th>}
                    <th className="px-4 py-2 font-medium">Opens</th>
                    <th className="px-4 py-2 text-right font-medium">Clicks</th>
                    <th className="px-4 py-2 text-right font-medium">Sign-ups</th>
                    <th className="px-4 py-2 text-right font-medium">Bought</th>
                    <th className="px-4 py-2 text-right font-medium">Revenue</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {links.map((l) => (
                    <tr key={l.id} className={l.active ? "" : "opacity-60"}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-gray-900">{l.product?.name}{l.label ? ` · ${l.label}` : ""}</div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <span className="font-mono">{l.code}</span>
                          {!l.active && <span className="rounded-full bg-gray-100 px-1.5">paused</span>}
                        </div>
                      </td>
                      {role !== "channel_partner" && <td className="px-4 py-2.5">{l.partner?.name}</td>}
                      <td className="px-4 py-2.5 text-xs text-gray-600">
                        {l.landing.type === "checkout" ? "Licentic checkout" : <a className="inline-flex items-center gap-1 hover:text-sky-700" href={l.landing.url} target="_blank" rel="noopener noreferrer">{l.landing.url.replace(/^https?:\/\//, "").slice(0, 40)} <ExternalLink className="h-3 w-3" /></a>}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.clicks}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.signups}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.conversions}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{inr(l.revenue)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => copy(l.shareUrl, "Link copied")}><Copy /> Copy link</Button>
                          {canEdit(l) && (
                            <Button size="sm" variant="ghost" onClick={() => toggle(l)} aria-label={l.active ? "Pause link" : "Turn link back on"}>{l.active ? <Pause /> : <Play />}</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </TabsContent>

        {role !== "channel_partner" && (
          <TabsContent value="partners" className="mt-4">
            <BreakdownTable rows={summary?.partners} first="Partner" sub={(r) => ROLE[r.role]} onPick={(r) => pickPartner(String(r.id))} empty="No partner activity in this period." />
          </TabsContent>
        )}
        <TabsContent value="rewards" className="mt-4">
          <RewardsPanel isOrg={isOrg} partnerId={partnerId} reloadKey={programKey} onChanged={load} />
        </TabsContent>
        <TabsContent value="products" className="mt-4">
          <BreakdownTable rows={summary?.products} first="Product" onPick={(r) => pickProduct(String(r.id))} empty="No product activity in this period." />
        </TabsContent>
      </Tabs>

      {isOrg && <ProgramDialog open={programOpen} onClose={() => setProgramOpen(false)} onSaved={() => setProgramKey((k) => k + 1)} partners={partners} products={products} />}
      <NewLinkDialog open={creating} onClose={() => setCreating(false)} onCreated={load} isOrg={isOrg} partners={partners} />
      <ClientDialog key={openClient || "none"} clientId={openClient} onClose={closeClient} />
    </div>
  );
}

function BreakdownTable({ rows, first, sub, onPick, empty }) {
  if (!rows) return <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;
  if (!rows.length) return <p data-surface className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-500">{empty}</p>;
  return (
    <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-gray-500">
          <tr className="border-b border-gray-100">
            <th className="px-4 py-2 font-medium">{first}</th>
            <th className="px-4 py-2 text-right font-medium">Clicks</th>
            <th className="px-4 py-2 text-right font-medium">Sign-ups</th>
            <th className="px-4 py-2 text-right font-medium">Bought</th>
            <th className="px-4 py-2 text-right font-medium">Revenue</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2.5">
                <button type="button" className="font-medium text-gray-900 hover:text-sky-700" onClick={() => onPick(r)}>{r.name}</button>
                {sub && <div className="text-xs text-gray-500">{sub(r)}</div>}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{r.clicks}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{r.signups}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{r.conversions}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{inr(r.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
