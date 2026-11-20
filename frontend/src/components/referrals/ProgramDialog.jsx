import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, Plus, Trash2 } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const selectCls = "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";

function RuleInput({ rule, onChange, label }) {
  return (
    <div className="flex items-center gap-2">
      <select className={selectCls} value={rule.type} onChange={(e) => onChange({ ...rule, type: e.target.value })} aria-label={`${label}: kind`}>
        <option value="percent">% of payment</option>
        <option value="fixed">₹ per payment</option>
      </select>
      <Input type="number" min="0" step="0.01" className="w-28" value={rule.value} onChange={(e) => onChange({ ...rule, value: e.target.value })} aria-label={`${label}: amount`} />
    </div>
  );
}

/** The organization's referral program: rewards on/off, the rule and its overrides, hold, TDS, terms. */
export default function ProgramDialog({ open, onClose, onSaved, partners, products }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    API.get("/api/referrals/program")
      .then(({ data }) => {
        const s = data.settings;
        setForm({
          enabled: !!s.enabled,
          reward: { type: s.reward?.type || "percent", value: s.reward?.value ?? 10 },
          appliesTo: s.appliesTo || "first",
          recurringMonths: s.recurringMonths ?? 12,
          holdDays: s.holdDays ?? 14,
          tdsRate: s.tdsRate ?? 0,
          terms: s.terms || "",
          productRules: (s.productRules || []).map((r) => ({ productId: String(r.productId), type: r.type, value: r.value })),
          partnerRules: (s.partnerRules || []).map((r) => ({ partnerId: String(r.partnerId), type: r.type, value: r.value })),
        });
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load the program"));
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRow = (list, i, row) => setForm((f) => ({ ...f, [list]: f[list].map((r, j) => (j === i ? row : r)) }));
  const removeRow = (list, i) => setForm((f) => ({ ...f, [list]: f[list].filter((_, j) => j !== i) }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.put("/api/referrals/program", {
        ...form,
        productRules: form.productRules.filter((r) => r.productId),
        partnerRules: form.partnerRules.filter((r) => r.partnerId),
      });
      toast.success(data.message);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the program");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Referral program</DialogTitle>
          <DialogDescription>What partners earn when a client they referred pays. Links and tracking work whether or not rewards are on.</DialogDescription>
        </DialogHeader>
        {!form ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : (
          <form onSubmit={save} className="space-y-5">
            <label className="flex items-center gap-3 rounded-lg border border-gray-200 p-3">
              <input type="checkbox" className="h-4 w-4 accent-[color:var(--brand)]" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
              <span>
                <span className="block text-sm font-medium text-gray-900">Pay rewards</span>
                <span className="text-xs text-gray-500">From the moment this is on, each qualifying referred payment earns its partner a reward.</span>
              </span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1 text-sm text-gray-700">
                <span className="font-medium">Reward</span>
                <RuleInput rule={form.reward} onChange={(r) => set("reward", r)} label="Reward" />
                <span className="block text-xs text-gray-500">A percentage is of the amount before GST. A fixed amount is per payment.</span>
              </div>
              <div className="space-y-1 text-sm text-gray-700">
                <span className="font-medium">Paid on</span>
                <select className={`${selectCls} w-full`} value={form.appliesTo} onChange={(e) => set("appliesTo", e.target.value)}>
                  <option value="first">The client&apos;s first purchase only</option>
                  <option value="recurring">Every payment (renewals too) for a while</option>
                </select>
                {form.appliesTo === "recurring" && (
                  <span className="flex items-center gap-2 text-xs text-gray-600">
                    for <Input type="number" min="0" max="120" className="h-8 w-20" value={form.recurringMonths} onChange={(e) => set("recurringMonths", e.target.value)} aria-label="Months" /> months after their first purchase (0 = always)
                  </span>
                )}
              </div>
              <label className="block space-y-1 text-sm text-gray-700">
                <span className="font-medium">Hold period (days)</span>
                <Input type="number" min="0" max="365" value={form.holdDays} onChange={(e) => set("holdDays", e.target.value)} />
                <span className="block text-xs text-gray-500">A reward can be paid after this, so a refund within it cancels the reward first.</span>
              </label>
              <label className="block space-y-1 text-sm text-gray-700">
                <span className="font-medium">TDS deducted at payout (%)</span>
                <Input type="number" min="0" max="30" step="0.1" value={form.tdsRate} onChange={(e) => set("tdsRate", e.target.value)} />
                <span className="block text-xs text-gray-500">Check the right rate with your CA.</span>
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900">Different reward for a product</span>
                <Button type="button" size="sm" variant="outline" onClick={() => set("productRules", [...form.productRules, { productId: "", type: "percent", value: 10 }])}><Plus /> Add</Button>
              </div>
              {form.productRules.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <select className={`${selectCls} min-w-[12rem] flex-1`} value={r.productId} onChange={(e) => setRow("productRules", i, { ...r, productId: e.target.value })} aria-label="Product">
                    <option value="">Choose a product…</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <RuleInput rule={r} onChange={(rule) => setRow("productRules", i, { ...r, ...rule })} label="Product reward" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => removeRow("productRules", i)} aria-label="Remove"><Trash2 /></Button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900">Different reward for a partner <span className="font-normal text-gray-500">(wins over product and default)</span></span>
                <Button type="button" size="sm" variant="outline" onClick={() => set("partnerRules", [...form.partnerRules, { partnerId: "", type: "percent", value: 15 }])}><Plus /> Add</Button>
              </div>
              {form.partnerRules.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <select className={`${selectCls} min-w-[12rem] flex-1`} value={r.partnerId} onChange={(e) => setRow("partnerRules", i, { ...r, partnerId: e.target.value })} aria-label="Partner">
                    <option value="">Choose a partner…</option>
                    {partners.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </select>
                  <RuleInput rule={r} onChange={(rule) => setRow("partnerRules", i, { ...r, ...rule })} label="Partner reward" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => removeRow("partnerRules", i)} aria-label="Remove"><Trash2 /></Button>
                </div>
              ))}
            </div>

            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Terms partners see</span>
              <Textarea rows={3} maxLength={3000} value={form.terms} onChange={(e) => set("terms", e.target.value)} placeholder="e.g. Rewards are paid on the 5th of each month to your registered bank account." />
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="animate-spin" />} Save program</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
