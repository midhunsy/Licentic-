import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money } from "@/lib/commission";
import { CYCLES } from "@/lib/wallet";
import AddUserDialog from "@/components/dashboard/AddUserDialog";
import { SalesPersonSelect } from "./SalesPeople";
import { useSalesPeople } from "./useSalesPeople";

const selectCls = "w-full border rounded-md h-9 px-2 text-sm text-gray-900 bg-white";

/**
 * Issue (or renew, or upgrade) a customer's license from the wallet, for as many users as needed.
 * `preset` fills it in, e.g. from the renewals list.
 */
export default function ActivateDialog({ wallet, role, preset = null, onClose, onDone }) {
  const people = useSalesPeople();
  const [plans, setPlans] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({
    customerId: preset?.customerId || "",
    licenseTypeId: preset?.licenseTypeId || "",
    billingCycle: preset?.billingCycle || "yearly",
    users: preset?.users ? String(preset.users) : "",
    salesPersonId: preset?.salesPersonId || "",
    note: "",
  });
  const [quote, setQuote] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    let cancelled = false;
    Promise.all([API.get("/api/wallet/catalog"), API.get("/api/user/role-users")])
      .then(([cat, users]) => {
        if (cancelled) return;
        setPlans(cat.data.plans || []);
        const list = (users.data.data?.users || users.data.users || []).filter((u) => u.role === "customer");
        // A preset customer may not be in the list (e.g. added by someone else in the network)
        if (preset?.customerId && !list.some((u) => u._id === preset.customerId)) list.unshift({ _id: preset.customerId, name: preset.customerName || "Customer", email: preset.customerEmail || "" });
        setCustomers(list);
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load plans"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = (plans || []).find((p) => p.id === form.licenseTypeId);
  const users = Number(form.users) || plan?.users || 0;

  // The server's price: list for these users, volume discount, bonus months
  useEffect(() => {
    if (!plan || !form.billingCycle || users < plan.users) return undefined;
    let cancelled = false;
    const t = setTimeout(() => {
      API.get(`/api/wallet/quote?licenseTypeId=${plan.id}&billingCycle=${form.billingCycle}&users=${users}`)
        .then(({ data }) => !cancelled && setQuote(data))
        .catch(() => !cancelled && setQuote(null));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [plan, form.billingCycle, users]);

  const cost = quote && plan && quote.users === users ? quote.amount : null;
  const short = cost !== null && cost > wallet.balance + (wallet.creditLimit || 0);
  const tooFew = plan && users < plan.users;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/wallet/activate", {
        customerId: form.customerId,
        licenseTypeId: form.licenseTypeId,
        billingCycle: form.billingCycle,
        users,
        salesPersonId: form.salesPersonId || undefined,
        note: form.note || undefined,
      });
      const queued = data.status === "queued";
      toast.success(queued ? "Renewal added: it starts when the current term ends" : "License activated. The key is emailed to the customer.");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not activate");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={!adding} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{preset ? "Renew" : "Activate a customer"}</DialogTitle>
              <DialogDescription>Comes out of your wallet. The same plan again renews it (it starts when the current term ends); a higher plan upgrades it.</DialogDescription>
            </DialogHeader>
            <label className="block space-y-1 text-sm text-gray-700">Customer
              <div className="flex gap-2">
                <select required className={selectCls} value={form.customerId} onChange={(e) => set("customerId", e.target.value)}>
                  <option value="">Choose a customer…</option>
                  {customers.map((c) => <option key={c._id} value={c._id}>{c.name}{c.email ? ` · ${c.email}` : ""}</option>)}
                </select>
                <Button type="button" variant="outline" size="icon" aria-label="Add a customer" onClick={() => setAdding(true)}><UserPlus /></Button>
              </div>
            </label>
            <label className="block space-y-1 text-sm text-gray-700">Plan
              <select required className={selectCls} value={form.licenseTypeId} onChange={(e) => { set("licenseTypeId", e.target.value); set("users", ""); }}>
                <option value="">{plans ? "Choose a plan…" : "Loading…"}</option>
                {(plans || []).map((p) => <option key={p.id} value={p.id}>{p.product.name} · {p.name} ({p.users} users)</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm text-gray-700">Billing
                <select className={selectCls} value={form.billingCycle} onChange={(e) => set("billingCycle", e.target.value)}>
                  {CYCLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="block space-y-1 text-sm text-gray-700">Users / devices
                <Input type="number" min={plan?.users || 1} step="1" value={form.users || (plan ? plan.users : "")} onChange={(e) => set("users", e.target.value)} disabled={!plan} />
              </label>
            </div>
            {wallet.volumeTiers?.length > 0 && (
              <p className="text-xs text-gray-500">Volume price: {wallet.volumeTiers.map((t) => `${t.discount}% off from ${t.minUsers} users`).join(", ")}.</p>
            )}
            <label className="block space-y-1 text-sm text-gray-700">Sales person
              <SalesPersonSelect value={form.salesPersonId} onChange={(v) => set("salesPersonId", v)} people={people} />
            </label>
            <label className="block space-y-1 text-sm text-gray-700">Comment (optional)
              <Input maxLength={300} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. 2+1 year offer" />
            </label>
            {plan && (
              <div className={`space-y-1 rounded-lg border p-3 text-sm ${short ? "border-red-200 bg-red-50" : "bg-gray-50"}`}>
                {tooFew && <p className="text-xs text-red-700">This plan includes {plan.users} users; choose at least that.</p>}
                {quote && !tooFew && (
                  <>
                    <div className="flex justify-between"><span className="text-gray-600">List price, {users} users</span><span>{money(quote.list)}</span></div>
                    {quote.volumeDiscount > 0 && <div className="flex justify-between text-emerald-700"><span>Volume discount</span><span>−{quote.volumeDiscount}%</span></div>}
                    <div className="flex justify-between font-semibold"><span>Takes from your wallet</span><span>{money(quote.amount)}</span></div>
                    {quote.bonusMonths > 0 && <div className="flex justify-between text-emerald-700"><span>Bonus</span><span>+{quote.bonusMonths} month{quote.bonusMonths === 1 ? "" : "s"} free</span></div>}
                    <div className="flex justify-between text-gray-500"><span>Left after this</span><span>{money(wallet.balance - quote.amount)}</span></div>
                  </>
                )}
                {short && <p className="text-xs text-red-700">Not enough credit.{wallet.fundedBy ? ` Ask ${wallet.fundedBy.name} for more.` : " Top up first."}</p>}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy || !plan || cost === null || short || tooFew}>{busy ? <Loader2 className="animate-spin" /> : <UserCheck />} {preset ? "Renew" : "Activate"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AddUserDialog
        open={adding}
        callerRole={role}
        onClose={() => setAdding(false)}
        onCreated={(user) => {
          if (user?._id) {
            setCustomers((list) => [user, ...list]);
            set("customerId", user._id);
          }
        }}
      />
    </>
  );
}
