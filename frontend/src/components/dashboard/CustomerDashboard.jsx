import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Download, Loader2, RefreshCw, KeyRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { openCheckout, downloadFile } from "@/lib/payments";
import { STATE_OPTIONS } from "@/lib/zones";

const CYCLES = [
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["half-yearly", "Half-yearly"],
  ["yearly", "Yearly"],
];

const STATUS_STYLE = {
  active: "bg-green-100 text-green-800",
  queued: "bg-blue-100 text-blue-800",
  suspended: "bg-amber-100 text-amber-800",
  expired: "bg-red-100 text-red-800",
};

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const daysLeft = (d) => Math.ceil((new Date(d) - new Date()) / 86_400_000);
const errorMessage = (err, fallback) => err.response?.data?.message || err.message || fallback;

// Live licenses first; finished ones (renewed, upgraded, revoked) are history
const LIVE = ["active", "queued", "suspended", "expired"];

function UsageBars({ license }) {
  const limits = Object.entries(license.maxLimits || {}).filter(([, max]) => max > 0);
  if (!limits.length) return null;
  return (
    <div className="space-y-2">
      {limits.map(([slug, max]) => {
        const used = license.usage?.[slug] || 0;
        const pct = Math.min(100, Math.round((used / max) * 100));
        return (
          <div key={slug}>
            <div className="flex justify-between text-xs text-gray-600">
              <span className="capitalize">{slug.replace(/-/g, " ")}</span>
              <span>{used} / {max}</span>
            </div>
            <div className="h-1.5 rounded bg-gray-100">
              <div className={`h-1.5 rounded ${pct >= 90 ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Buy more on an active license: more of the plan's own quantity, or a plan add-on (e.g. users),
// priced for the days left; the limit rises once the payment is confirmed
function AddMore({ license, onChanged, user }) {
  const [info, setInfo] = useState(null);
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState("");
  const wanted = new URLSearchParams(window.location.search).get("add"); // e.g. ?add=dashboard-users from the product's app

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/renewal/extras/${license._id}`)
      .then(({ data }) => !cancelled && setInfo(data))
      .catch(() => !cancelled && setInfo(null));
    return () => {
      cancelled = true;
    };
  }, [license._id]);

  const items = (info?.items || []).filter((i) => i.oneMore);
  if (!items.length) return null;

  const buy = async (item) => {
    const add = Math.max(1, Math.floor(Number(qty[item.slug]) || 1));
    setBusy(item.slug);
    try {
      const { data: order } = await API.post("/api/renewal/extras/order", { licenseId: license._id, slug: item.slug, add });
      const payment = await openCheckout({
        order,
        description: `${order.licenseDetails?.product || "License"}: ${add} more ${item.label.toLowerCase()}`,
        prefill: { name: user?.name, email: user?.email },
      });
      await API.post("/api/renewal/extras/verify-payment", payment);
      toast.success(`Payment received. ${item.label} go up to ${item.current + add} in a moment.`);
      setTimeout(onChanged, 3000);
    } catch (err) {
      if (err.message !== "Payment cancelled") toast.error(errorMessage(err, "Could not complete the purchase"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="border-t pt-4 space-y-3" id={`add-more-${license._id}`}>
      <div className="text-sm font-medium">Add more</div>
      {items.map((item) => {
        const n = Math.max(1, Math.floor(Number(qty[item.slug]) || 1));
        const total = item.oneMore.total * n;
        return (
          <div key={item.slug} className={`flex flex-wrap items-center gap-2 text-sm rounded-md ${wanted === item.slug ? "ring-2 ring-blue-400 p-2" : ""}`}>
            <span className="min-w-[9rem]">{item.label} <span className="text-gray-500">(now {item.current})</span></span>
            <input
              type="number" min="1" max="100" value={qty[item.slug] ?? 1}
              onChange={(e) => setQty({ ...qty, [item.slug]: e.target.value })}
              className="w-16 border rounded-md px-2 py-1" aria-label={`How many more ${item.label}`}
            />
            <span className="text-gray-600">{inr(total)} incl. GST · until {date(info.endDate)}</span>
            <Button size="sm" onClick={() => buy(item)} disabled={!!busy}>
              {busy === item.slug ? <Loader2 className="animate-spin" /> : null} Buy
            </Button>
          </div>
        );
      })}
      <p className="text-xs text-gray-500">Priced for the days left on this license; your renewal then includes them.</p>
    </div>
  );
}

function LicenseCard({ license, onChanged, user }) {
  const [renewal, setRenewal] = useState(null); // renewal status incl. pricing
  const [cycle, setCycle] = useState(license.billingPeriod || "monthly");
  const [busy, setBusy] = useState(false);
  const left = daysLeft(license.endDate);
  const canRenew = ["active", "expired"].includes(license.status);

  const loadRenewal = useCallback(async () => {
    try {
      const { data } = await API.get(`/api/renewal/status/${license._id}`);
      setRenewal(data);
    } catch {
      setRenewal(null);
    }
  }, [license._id]);

  useEffect(() => {
    if (canRenew) loadRenewal();
  }, [canRenew, loadRenewal]);

  const renew = async () => {
    setBusy(true);
    try {
      const { data: order } = await API.post("/api/renewal/renew-now", { licenseId: license._id, billingCycle: cycle });
      const payment = await openCheckout({
        order,
        description: `${order.licenseDetails?.product || "License"} renewal (${cycle})`,
        prefill: { name: user?.name, email: user?.email },
      });
      await API.post("/api/renewal/verify-payment", payment);
      toast.success("Payment received. Your renewal will appear in a moment.");
      setTimeout(onChanged, 3000);
    } catch (err) {
      if (err.message !== "Payment cancelled") toast.error(errorMessage(err, "Renewal failed"));
    } finally {
      setBusy(false);
    }
  };

  const toggleAutoRenew = async () => {
    const enabled = !renewal?.renewal?.autoRenewEnabled;
    try {
      await API.post("/api/renewal/auto-renew/toggle", { licenseId: license._id, enabled });
      toast.success(enabled ? "Auto-renew on: we'll prepare your renewal 3 days before expiry." : "Auto-renew off");
      loadRenewal();
    } catch (err) {
      toast.error(errorMessage(err, "Could not change auto-renew"));
    }
  };

  // AUTO_RENEW_MODE=charge: save a card once (INR 1 verification, refunded) for automatic charging
  const saveCard = async () => {
    setBusy(true);
    try {
      const { data: order } = await API.post("/api/renewal/auto-renew/saved-card", { licenseId: license._id });
      await openCheckout({
        order,
        description: "Card verification for auto-renew (INR 1, refunded)",
        prefill: { name: user?.name, email: user?.email },
      });
      toast.success("Card saved. Renewals will be charged automatically; the INR 1 check is refunded.");
      setTimeout(loadRenewal, 3000);
    } catch (err) {
      if (err.message !== "Payment cancelled") toast.error(errorMessage(err, "Could not save the card"));
    } finally {
      setBusy(false);
    }
  };

  const price = renewal?.pricing?.[cycle];
  const r = renewal?.renewal;
  const chargeMode = r?.autoRenewMode === "charge";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>{license.productId?.name || "Product"} · {license.licenseTypeId?.name || "Plan"}</CardTitle>
            <CardDescription className="mt-1 flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5" />
              <code className="text-xs">{license.licenseKey}</code>
            </CardDescription>
          </div>
          <Badge className={STATUS_STYLE[license.status] || "bg-gray-100 text-gray-700"}>{license.status}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><div className="text-gray-500">Valid until</div><div className="font-medium">{date(license.endDate)}</div></div>
          <div>
            <div className="text-gray-500">Days left</div>
            <div className={`font-medium ${left <= 7 ? "text-red-600" : ""}`}>{left > 0 ? left : "Expired"}</div>
          </div>
        </div>

        <UsageBars license={license} />

        {license.status === "active" && <AddMore license={license} onChanged={onChanged} user={user} />}

        {canRenew && (
          <div className="border-t pt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
                className="border rounded-md px-2 py-1.5 text-sm bg-white"
                aria-label="Renewal period"
              >
                {CYCLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <span className="text-sm text-gray-600">
                {price ? <>{inr(price.total)} incl. GST{price.discountPct ? ` · ${price.discountPct}% off` : ""}</> : "…"}
              </span>
              <Button size="sm" onClick={renew} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Renew
              </Button>
            </div>
            {license.status === "active" && renewal && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={!!r?.autoRenewEnabled} onChange={toggleAutoRenew} />
                {chargeMode
                  ? "Auto-renew (your saved card is charged 3 days before expiry)"
                  : "Auto-renew (we email you a ready-to-pay renewal 3 days before expiry)"}
              </label>
            )}
            {license.status === "active" && chargeMode && r?.autoRenewEnabled && (
              r.savedCard === "active" ? (
                <p className="text-xs text-green-700">Card saved for automatic renewal.</p>
              ) : (
                <div className="flex items-center gap-2 text-xs text-gray-600">
                  <span>{r.savedCard === "failed" ? "Saving the card didn't work." : "No card saved yet: we'll email a payment link instead."}</span>
                  <Button size="sm" variant="outline" onClick={saveCard} disabled={busy}>Save a card</Button>
                </div>
              )
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// GSTIN and address printed on future invoices; the GSTIN's state decides CGST+SGST vs IGST
function BillingDetails() {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/user/me")
      .then(({ data }) => {
        if (!cancelled) {
          const u = data.user || data.data?.user || {};
          setForm({ gstin: u.gstin || "", billingAddress: u.billingAddress || "", stateCode: u.stateCode || "" });
        }
      })
      .catch(() => !cancelled && setForm({ gstin: "", billingAddress: "", stateCode: "" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (form.gstin && !GSTIN_RE.test(form.gstin)) {
      toast.error("That GSTIN doesn't look right (15 characters, e.g. 29ABCDE1234F1Z5)");
      return;
    }
    setSaving(true);
    try {
      // With a GSTIN the state comes from its first two digits; otherwise from the picker
      await API.patch("/api/user/update/me", { gstin: form.gstin, billingAddress: form.billingAddress, ...(form.gstin ? {} : form.stateCode ? { stateCode: form.stateCode } : {}) });
      toast.success("Billing details saved. They'll appear on your next invoice.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save billing details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Billing details</CardTitle>
        <CardDescription>Add your GSTIN to claim input tax credit. Used on invoices issued from now on.</CardDescription>
      </CardHeader>
      <CardContent>
        {!form ? (
          <Loader2 className="animate-spin h-4 w-4 text-gray-400" />
        ) : (
          <form onSubmit={save} className="grid gap-3 md:grid-cols-[1fr_1fr_2fr_auto] md:items-end">
            <label className="text-sm">
              <span className="text-gray-600">GSTIN (optional)</span>
              <input
                className="mt-1 w-full border rounded-md px-2 py-1.5 font-mono uppercase"
                value={form.gstin}
                maxLength={15}
                placeholder="29ABCDE1234F1Z5"
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase().trim() })}
              />
            </label>
            <label className="text-sm">
              <span className="text-gray-600">State</span>
              <select
                className="mt-1 w-full border rounded-md px-2 py-1.5 bg-white disabled:bg-gray-50"
                value={form.gstin.length >= 2 ? form.gstin.slice(0, 2) : form.stateCode}
                disabled={form.gstin.length >= 2}
                title={form.gstin.length >= 2 ? "Taken from your GSTIN" : undefined}
                onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
              >
                <option value="">Select state</option>
                {STATE_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-gray-600">Billing address</span>
              <input
                className="mt-1 w-full border rounded-md px-2 py-1.5"
                value={form.billingAddress}
                maxLength={500}
                placeholder="Street, city, PIN"
                onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
              />
            </label>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="animate-spin" />} Save</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [licenses, setLicenses] = useState(null);
  const [transactions, setTransactions] = useState([]);

  const fetchPortal = useCallback(async () => {
    try {
      const [own, txns] = await Promise.all([
        API.get("/api/license/own-licenses"),
        API.get("/api/payment/my-transactions").catch(() => ({ data: { transactions: [] } })),
      ]);
      return {
        licenses: (own.data.licenses || []).filter((l) => LIVE.includes(l.status)),
        transactions: txns.data.transactions || [],
      };
    } catch (err) {
      toast.error(errorMessage(err, "Could not load your licenses"));
      return { licenses: [], transactions: [] };
    }
  }, []);

  const apply = (result) => {
    setLicenses(result.licenses);
    setTransactions(result.transactions);
  };

  const load = useCallback(() => fetchPortal().then(apply), [fetchPortal]);

  useEffect(() => {
    let cancelled = false;
    fetchPortal().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPortal]);

  const invoice = async (txn, creditNote = false) => {
    const number = (creditNote ? txn.creditNoteNumber : txn.invoiceNumber) || txn._id;
    const name = `${creditNote ? "credit-note" : "invoice"}-${String(number).replace(/[^\w-]+/g, "-")}.pdf`;
    try {
      await downloadFile(`/api/payment/invoice/${txn._id}${creditNote ? "?type=credit-note" : ""}`, name);
    } catch (err) {
      toast.error(errorMessage(err, "Could not download the document"));
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">My licenses</h1>
        <p className="text-sm text-gray-500">Your plans, usage, renewals and invoices.</p>
      </div>

      {licenses === null ? (
        <div className="flex items-center gap-2 text-gray-500"><Loader2 className="animate-spin h-4 w-4" /> Loading…</div>
      ) : licenses.length === 0 ? (
        <Card><CardContent className="py-6 text-gray-600">You don't have any licenses yet.</CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {licenses.map((l) => <LicenseCard key={l._id} license={l} onChanged={load} user={user} />)}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          <CardDescription>Paid purchases and renewals.</CardDescription>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-sm text-gray-500">No invoices yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Invoice no</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => (
                  <TableRow key={t._id}>
                    <TableCell>{date(t.createdAt)}</TableCell>
                    <TableCell className="font-mono text-xs">{t.invoiceNumber || "—"}</TableCell>
                    <TableCell>
                      {t.plan}
                      {t.status === "REFUNDED" && <Badge className="ml-2 bg-gray-100 text-gray-700">Refunded</Badge>}
                    </TableCell>
                    <TableCell className="capitalize">{t.billingCycle || "—"}</TableCell>
                    <TableCell className="text-right">{inr(t.amount)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => invoice(t)}><Download /> Invoice</Button>
                      {t.creditNoteNumber && (
                        <Button size="sm" variant="ghost" onClick={() => invoice(t, true)}><Download /> Credit note</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <BillingDetails />
    </div>
  );
}
