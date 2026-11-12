import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, RefreshCw, CalendarClock, AlertTriangle, Download, Check } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money, fmtDate } from "@/lib/commission";
import { toCsv, downloadText } from "@/lib/spreadsheet";
import { SalesPersonSelect } from "./SalesPeople";
import { useSalesPeople } from "./useSalesPeople";
import ActivateDialog from "./ActivateDialog";

const WINDOWS = [["due30", "Due in 30 days"], ["due60", "60 days"], ["due90", "90 days"], ["overdue", "Expired (last 90 days)"], ["all", "All"]];

function FollowUpDialog({ item, people, onClose, onDone }) {
  const [at, setAt] = useState(item.followUp?.at ? String(item.followUp.at).slice(0, 10) : "");
  const [note, setNote] = useState(item.followUp?.note || "");
  const [salesPersonId, setSalesPersonId] = useState(item.followUp?.salesPerson?.id || "");
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await API.put(`/api/wallet/renewals/${item.licenseId}/follow-up`, { followUpAt: at || null, note, salesPersonId: salesPersonId || undefined });
      toast.success("Follow-up saved");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Follow up with {item.customer.name}</DialogTitle>
            <DialogDescription>{item.product?.name} {item.plan?.name} ends {fmtDate(item.endDate)}.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm text-gray-700">Call on
            <Input type="date" value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
          <label className="block space-y-1 text-sm text-gray-700">Who
            <SalesPersonSelect value={salesPersonId} onChange={setSalesPersonId} people={people} />
          </label>
          <label className="block space-y-1 text-sm text-gray-700">Notes
            <Input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Wants a 3-year price" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Check />} Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Customers due for renewal: when they end, whether they use it, who follows up, renew in one click
export default function RenewalsPanel({ wallet, role, onChanged }) {
  const people = useSalesPeople();
  const [windowKey, setWindowKey] = useState("due30");
  const [salesPersonId, setSalesPersonId] = useState("");
  const [data, setData] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind, item }

  const [tick, setTick] = useState(0);
  const load = useCallback(() => setTick((t) => t + 1), []);
  const query = `window=${windowKey}${salesPersonId ? `&salesPersonId=${salesPersonId}` : ""}`;
  useEffect(() => {
    let cancelled = false;
    API.get(`/api/wallet/renewals?${query}`)
      .then(({ data: d }) => !cancelled && setData({ ...d, forQuery: query }))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load renewals"));
    return () => {
      cancelled = true;
    };
  }, [query, tick]);

  const exportCsv = () => {
    const rows = (data?.items || []).map((i) => ({
      customer: i.customer.name,
      email: i.customer.email,
      product: i.product?.name,
      plan: i.plan?.name,
      users: i.users,
      ends: String(i.endDate).slice(0, 10),
      days_left: i.daysLeft,
      last_used: i.lastSeenAt ? String(i.lastSeenAt).slice(0, 10) : "",
      renewal_cost: i.renewCost,
      follow_up: i.followUp?.at ? String(i.followUp.at).slice(0, 10) : "",
      sales_person: i.followUp?.salesPerson?.name || "",
      notes: i.followUp?.note || "",
      arranged: i.renewalArranged ? "yes" : "",
    }));
    downloadText(toCsv(Object.keys(rows[0] || { customer: "" }), rows), `renewals-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const s = data?.summary;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {WINDOWS.map(([v, l]) => (
          <button key={v} onClick={() => setWindowKey(v)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${windowKey === v ? "border-sky-600 bg-sky-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>{l}</button>
        ))}
        <SalesPersonSelect value={salesPersonId} onChange={setSalesPersonId} people={people} className="ml-auto h-8 w-48 text-xs" emptyLabel="All sales people" />
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data?.items?.length}><Download /> CSV</Button>
      </div>

      {s && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-sky-50 px-2.5 py-1 font-semibold text-sky-700">{s.due} due</span>
          <span className={`rounded-full px-2.5 py-1 font-semibold ${s.overdue ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-600"}`}>{s.overdue} expired</span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">{s.arranged} already renewed</span>
          <span className={`rounded-full px-2.5 py-1 font-semibold ${s.notUsed ? "bg-amber-50 text-amber-800" : "bg-gray-100 text-gray-600"}`}>{s.notUsed} not used in 30 days</span>
        </div>
      )}

      <div data-surface className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
        {!data || data.forQuery !== query ? (
          <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : data.items.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No customers in this window.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="px-4 py-2 font-medium">Ends</th>
                <th className="px-4 py-2 font-medium">Last used</th>
                <th className="px-4 py-2 font-medium">Follow-up</th>
                <th className="px-4 py-2 text-right font-medium">Renewal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.items.map((i) => {
                const idle = i.idle;
                return (
                  <tr key={i.licenseId}>
                    <td className="px-4 py-2">
                      <div className="font-medium text-gray-900">{i.customer.name}</div>
                      <div className="text-xs text-gray-500">{i.customer.email}</div>
                    </td>
                    <td className="px-4 py-2">
                      <div>{i.product?.name} {i.plan?.name}</div>
                      <div className="text-xs text-gray-500">{i.users} users · {i.billingCycle}</div>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div>{fmtDate(i.endDate)}</div>
                      <div className={`text-xs ${i.daysLeft < 0 ? "text-red-600" : i.daysLeft <= 7 ? "text-amber-700" : "text-gray-500"}`}>
                        {i.daysLeft < 0 ? `expired ${-i.daysLeft} day${i.daysLeft === -1 ? "" : "s"} ago` : i.daysLeft === 0 ? "today" : `in ${i.daysLeft} day${i.daysLeft === 1 ? "" : "s"}`}
                      </div>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs">
                      {idle ? <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="h-3.5 w-3.5" />{i.lastSeenAt ? fmtDate(i.lastSeenAt) : "Never"}</span> : fmtDate(i.lastSeenAt)}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <button className="text-left text-sky-700 hover:underline" onClick={() => setDialog({ kind: "follow", item: i })}>
                        {i.followUp?.at || i.followUp?.note ? (
                          <>
                            <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{i.followUp.at ? fmtDate(i.followUp.at) : "No date"}</span>
                            <span className="block text-gray-600">{[i.followUp.salesPerson?.name, i.followUp.note].filter(Boolean).join(" · ")}</span>
                          </>
                        ) : "Plan a follow-up"}
                      </button>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {i.renewalArranged ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Renewed</span>
                      ) : (
                        <Button size="sm" disabled={!wallet.enabled} onClick={() => setDialog({ kind: "renew", item: i })}>
                          <RefreshCw /> Renew{i.renewCost != null ? ` · ${money(i.renewCost)}` : ""}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {dialog?.kind === "follow" && <FollowUpDialog item={dialog.item} people={people} onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(); }} />}
      {dialog?.kind === "renew" && (
        <ActivateDialog
          wallet={wallet}
          role={role}
          preset={{
            customerId: dialog.item.customer.id,
            customerName: dialog.item.customer.name,
            customerEmail: dialog.item.customer.email,
            licenseTypeId: dialog.item.plan?.id,
            billingCycle: dialog.item.billingCycle,
            users: dialog.item.users,
            salesPersonId: dialog.item.followUp?.salesPerson?.id,
          }}
          onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); load(); onChanged?.(); }}
        />
      )}
    </div>
  );
}
