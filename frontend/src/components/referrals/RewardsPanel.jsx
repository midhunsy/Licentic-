import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, Wallet, Banknote } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Minus first (−₹477.6), never "₹-477.6"
const inr = (n) => {
  const v = Number(n || 0);
  return `${v < 0 ? "−" : ""}₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "–");
const ROLE = { distributor: "Distributor", channel_partner: "Channel partner" };
const STAGE = {
  waiting: ["In hold period", "bg-amber-50 text-amber-800"],
  payable: ["Ready to pay", "bg-sky-50 text-sky-700"],
  paid: ["Paid", "bg-emerald-50 text-emerald-700"],
  reversed: ["Cancelled (refund)", "bg-gray-100 text-gray-500 line-through"],
  // A refund after the reward was paid: the partner owes it back, so it comes off their next payout
  deduct: ["Comes off the next payout", "bg-amber-50 text-amber-800"],
};
const METHODS = [["bank_transfer", "Bank transfer"], ["upi", "UPI"], ["cheque", "Cheque"], ["cash", "Cash"], ["other", "Other"], ["wallet", "Credit to their Licentic wallet"]];
const selectCls = "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";

function PayDialog({ partner, onClose, onPaid }) {
  const [form, setForm] = useState({ method: "bank_transfer", reference: "", note: "" });
  const [saving, setSaving] = useState(false);
  const toWallet = form.method === "wallet";
  const pay = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.post("/api/referrals/payouts", { partnerId: partner.partnerId, method: form.method, reference: toWallet ? undefined : form.reference.trim(), note: form.note.trim() || undefined });
      toast.success(data.message);
      onPaid();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not record the payout");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!partner} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={pay} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Pay {partner?.name}</DialogTitle>
            <DialogDescription>{inr(partner?.payable)} of referral rewards is ready (TDS, if set, is deducted from it). Record the payment you made, or credit their wallet.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm text-gray-700">
            <span className="font-medium">How</span>
            <select className={`${selectCls} w-full`} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {!toWallet && (
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Reference (UTR / cheque no.)</span>
              <Input required minLength={3} maxLength={100} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </label>
          )}
          <label className="block space-y-1 text-sm text-gray-700">
            <span className="font-medium">Note (optional)</span>
            <Input maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. November rewards" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : toWallet ? <Wallet /> : <Banknote />} {toWallet ? "Credit wallet" : "Record payout"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Rewards tab: balances, (organization) pay a partner, reward lines and payouts. */
export default function RewardsPanel({ isOrg, partnerId, reloadKey, onChanged }) {
  const [totals, setTotals] = useState(null);
  const [rewards, setRewards] = useState(null);
  const [payouts, setPayouts] = useState(null);
  const [stage, setStage] = useState("");
  const [paying, setPaying] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams();
    if (partnerId) q.set("partnerId", partnerId);
    const rq = new URLSearchParams(q);
    if (stage) rq.set("status", stage);
    Promise.all([API.get(`/api/referrals/rewards/totals?${q}`), API.get(`/api/referrals/rewards?${rq}`), API.get(`/api/referrals/payouts?${q}`)])
      .then(([t, r, p]) => {
        if (cancelled) return;
        setTotals(t.data);
        setRewards(r.data);
        setPayouts(p.data.payouts);
      })
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load rewards"));
    return () => {
      cancelled = true;
    };
  }, [partnerId, stage, reloadKey, tick]);

  if (!totals) return <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;
  const t = totals.totals;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["In hold period", t.waiting],
          t.payable < 0 ? ["Owed back (comes off the next payout)", -t.payable] : ["Ready to pay", t.payable],
          ["Paid", t.paid],
          ["Taken back by refunds", t.refunds],
        ].map(([l, v]) => (
          <div key={l} data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{l}</div>
            <div className="mt-1 text-xl font-bold text-gray-900">{inr(v)}</div>
          </div>
        ))}
      </div>

      {isOrg && totals.partners.length > 0 && (
        <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr className="border-b border-gray-100">
                <th className="px-4 py-2 font-medium">Partner</th>
                <th className="px-4 py-2 text-right font-medium">Rewards</th>
                <th className="px-4 py-2 text-right font-medium">In hold</th>
                <th className="px-4 py-2 text-right font-medium">Ready</th>
                <th className="px-4 py-2 text-right font-medium">Paid</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {totals.partners.map((p) => (
                <tr key={p.partnerId}>
                  <td className="px-4 py-2.5"><div className="font-medium text-gray-900">{p.name}</div><div className="text-xs text-gray-500">{ROLE[p.role] || ""}</div></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{p.rewards}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.waiting)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                    {p.payable < 0 ? (
                      <span className="text-amber-700" title="A refund after this partner was paid: it comes off their next payout">owes {inr(-p.payable)}</span>
                    ) : (
                      inr(p.payable)
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.paid)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Button size="sm" disabled={!(p.payable > 0)} title={p.payable > 0 ? undefined : "Nothing is ready to pay"} onClick={() => setPaying(p)}><Banknote /> Pay</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-900">Rewards</h3>
          <select className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-xs" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Show">
            <option value="">All</option>
            <option value="waiting">In hold period</option>
            <option value="payable">Ready to pay</option>
            <option value="paid">Paid</option>
            <option value="reversed">Cancelled</option>
          </select>
        </div>
        {!rewards?.rewards.length ? (
          <p className="px-6 py-10 text-center text-sm text-gray-500">No rewards yet. When the program is on, each qualifying payment by a referred client appears here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-gray-500">
                <tr className="border-b border-gray-100">
                  <th className="px-4 py-2 font-medium">Date</th>
                  {isOrg && <th className="px-4 py-2 font-medium">Partner</th>}
                  <th className="px-4 py-2 font-medium">Client · product</th>
                  <th className="px-4 py-2 text-right font-medium">On (pre-GST)</th>
                  <th className="px-4 py-2 text-right font-medium">Reward</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rewards.rewards.map((r) => {
                  const [label, tone] = (r.amount < 0 && r.stage === "payable" ? STAGE.deduct : STAGE[r.stage]) || STAGE.waiting;
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap">{day(r.earnedAt)}</td>
                      {isOrg && <td className="px-4 py-2.5">{r.partner?.name}</td>}
                      <td className="px-4 py-2.5">
                        <div>{r.client?.name || "–"}{r.kind === "refund" ? " · refund" : r.firstPurchase ? " · first purchase" : ""}</div>
                        <div className="text-xs text-gray-500">{r.product || ""}{r.rule ? ` · ${r.rule.type === "fixed" ? inr(r.rule.value) : `${r.rule.value}%`}` : ""}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{inr(r.baseAmount)}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums font-medium ${r.amount < 0 ? "text-red-600" : "text-gray-900"}`}>{inr(r.amount)}</td>
                      <td className="px-4 py-2.5">
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>
                        {r.stage === "waiting" && <div className="mt-0.5 text-xs text-gray-500">from {day(r.availableAt)}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {payouts?.length > 0 && (
        <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs overflow-x-auto">
          <h3 className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">Payouts</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr className="border-b border-gray-100">
                <th className="px-4 py-2 font-medium">Paid on</th>
                {isOrg && <th className="px-4 py-2 font-medium">Partner</th>}
                <th className="px-4 py-2 font-medium">How · reference</th>
                <th className="px-4 py-2 text-right font-medium">Rewards</th>
                <th className="px-4 py-2 text-right font-medium">TDS</th>
                <th className="px-4 py-2 text-right font-medium">Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{day(p.paidAt)}</td>
                  {isOrg && <td className="px-4 py-2.5">{p.partner?.name}</td>}
                  <td className="px-4 py-2.5 text-xs text-gray-600">{METHODS.find(([v]) => v === p.method)?.[1] || p.method}{p.method !== "wallet" ? ` · ${p.reference}` : ""}{p.note ? ` · ${p.note}` : ""}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.gross)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.tds)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{inr(p.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PayDialog key={paying?.partnerId || "none"} partner={paying} onClose={() => setPaying(null)} onPaid={() => { setPaying(null); setTick((n) => n + 1); onChanged?.(); }} />
    </div>
  );
}
