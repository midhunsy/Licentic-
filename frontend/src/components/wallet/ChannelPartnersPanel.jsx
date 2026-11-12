import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, Send, Percent, CheckCircle2, Undo2, CircleDollarSign } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money, fmtDate } from "@/lib/commission";
import { SalesPersonSelect } from "./SalesPeople";
import { useSalesPeople } from "./useSalesPeople";

const r2 = (n) => Math.round(n * 100) / 100;

// Pass credit to a channel partner: what they pay you, and your margin, before you send it
function TransferDialog({ cp, myDiscount, gstRate, balance, onClose, onDone }) {
  const people = useSalesPeople();
  const [credit, setCredit] = useState(10000);
  const [note, setNote] = useState("");
  const [salesPersonId, setSalesPersonId] = useState("");
  const [paid, setPaid] = useState(false);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const value = Number(credit) || 0;
  const price = r2(value * (1 - cp.discount / 100));
  const gst = r2((price * gstRate) / 100);
  const margin = r2((value * (myDiscount - cp.discount)) / 100);
  const short = value > balance;

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/wallet/transfers", { channelPartnerId: cp.id, credit: value, note, salesPersonId: salesPersonId || undefined, paid, reference: paid ? reference : undefined });
      toast.success(data.message);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not pass the credit");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={send} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Pass credit to {cp.name}</DialogTitle>
            <DialogDescription>It comes out of your wallet and goes into theirs at once. They pay you for it at their discount ({cp.discount}%).</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm text-gray-700">Credit
            <Input required type="number" min="1" step="1" value={credit} onChange={(e) => setCredit(e.target.value)} />
          </label>
          <div className={`space-y-1 rounded-lg border p-3 text-sm ${short ? "border-red-200 bg-red-50" : "bg-gray-50"}`}>
            <div className="flex justify-between"><span className="text-gray-600">They pay you ({cp.discount}% off)</span><span>{money(price)}</span></div>
            <div className="flex justify-between"><span className="text-gray-600">GST {gstRate}% (your invoice)</span><span>{money(gst)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>Total from them</span><span>{money(price + gst)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Your margin ({myDiscount}% − {cp.discount}%)</span><span>{money(margin)}</span></div>
            <div className="flex justify-between text-gray-500"><span>Your balance after</span><span>{money(balance - value)}</span></div>
            {short && <p className="text-xs text-red-700">More than your balance. Top up first.</p>}
          </div>
          <label className="block space-y-1 text-sm text-gray-700">Sales person
            <SalesPersonSelect value={salesPersonId} onChange={setSalesPersonId} people={people} />
          </label>
          <label className="block space-y-1 text-sm text-gray-700">Comment (optional)
            <Input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. November stock" />
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" className="h-4 w-4 accent-sky-600" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> They have already paid me
          </label>
          {paid && <Input maxLength={100} placeholder="Payment reference (UTR, cheque no.)" value={reference} onChange={(e) => setReference(e.target.value)} aria-label="Payment reference" />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || value <= 0 || short}>{busy ? <Loader2 className="animate-spin" /> : <Send />} Pass {money(value)}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DiscountDialog({ cp, myDiscount, onClose, onDone }) {
  const [discount, setDiscount] = useState(cp.discount);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.put(`/api/wallet/channel-partners/${cp.id}/terms`, { discount: discount === "" ? null : Number(discount) });
      toast.success(data.message);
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
            <DialogTitle>{cp.name}&apos;s discount</DialogTitle>
            <DialogDescription>What they get off credit from you. Up to your own discount, {myDiscount}%; the difference is your margin.</DialogDescription>
          </DialogHeader>
          <Input type="number" min="0" max={myDiscount} step="0.5" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-label="Discount %" />
          <p className="text-xs text-gray-500">₹10,000 of credit will cost them {money(10000 * (1 - (Number(discount) || 0) / 100))} + GST; your margin {money(100 * (myDiscount - (Number(discount) || 0)))}.</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Percent />} Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Distributor: channel partners' wallets, passing credit down, and what they owe
export default function ChannelPartnersPanel({ wallet, onChanged }) {
  const [data, setData] = useState(null);
  const [transfers, setTransfers] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind, cp }

  const [tick, setTick] = useState(0);
  const load = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let cancelled = false;
    Promise.all([API.get("/api/wallet/channel-partners"), API.get("/api/wallet/me/entries?type=transfer_out&limit=50")])
      .then(([cps, tr]) => {
        if (cancelled) return;
        setData(cps.data);
        setTransfers(tr.data.entries || []);
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load your channel partners"));
    return () => {
      cancelled = true;
    };
  }, [tick]);
  const done = () => {
    setDialog(null);
    load();
    onChanged?.();
  };

  const setPaid = async (t, paid) => {
    const reference = paid ? window.prompt("Payment reference (optional): UTR, cheque number…", "") : null;
    if (paid && reference === null) return;
    try {
      const { data: d } = await API.post(`/api/wallet/transfers/${t.transferId}/paid`, { paid, reference: reference || undefined });
      toast.success(d.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update");
    }
  };
  const takeBack = async (t) => {
    if (!window.confirm(`Take back ${money(-t.amount)} from ${t.counterparty?.name}? Only credit they haven't spent can come back.`)) return;
    try {
      const { data: d } = await API.post(`/api/wallet/transfers/${t.transferId}/take-back`);
      toast.success(d.message);
      done();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not take it back");
    }
  };

  if (!data) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
  const totals = data.channelPartners.reduce((s, c) => ({ owed: s.owed + c.owed, margin: s.margin + c.margin, transferred: s.transferred + c.transferred }), { owed: 0, margin: 0, transferred: 0 });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs"><div className="text-xs text-gray-500">Your discount from the organization</div><div className="mt-1 text-2xl font-bold text-emerald-700">{data.myDiscount}%</div></div>
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs"><div className="text-xs text-gray-500">Credit passed on</div><div className="mt-1 text-2xl font-bold">{money(totals.transferred)}</div></div>
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs"><div className="text-xs text-gray-500">Your margin</div><div className="mt-1 text-2xl font-bold text-emerald-700">{money(totals.margin)}</div></div>
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs"><div className="text-xs text-gray-500">Still to be paid to you</div><div className={`mt-1 text-2xl font-bold ${totals.owed ? "text-amber-700" : ""}`}>{money(totals.owed)}</div></div>
      </div>

      {data.funding === "direct" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Your organization lets channel partners buy credit from it directly. You can still pass credit to them yourself.</p>
      )}

      <div data-surface className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-4 py-2 font-medium">Channel partner</th>
              <th className="px-4 py-2 text-right font-medium">Balance</th>
              <th className="px-4 py-2 text-right font-medium">Their discount</th>
              <th className="px-4 py-2 text-right font-medium">Passed on</th>
              <th className="px-4 py-2 text-right font-medium">Owed to you</th>
              <th className="px-4 py-2 text-right font-medium">They sold</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.channelPartners.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-gray-500">No channel partners under you yet.</td></tr>}
            {data.channelPartners.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2">
                  <div className="font-medium text-gray-900">{c.name}</div>
                  <div className="text-xs text-gray-500">{c.email}{!c.walletOn && <span className="ml-1 text-amber-700">· wallet off</span>}</div>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{money(c.balance)}</td>
                <td className="px-4 py-2 text-right">
                  <button className="tabular-nums text-sky-700 underline-offset-2 hover:underline" onClick={() => setDialog({ kind: "discount", cp: c })}>{c.discount}%{!c.discountSet && <span className="text-xs text-gray-400"> (standard)</span>}</button>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{money(c.transferred)}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${c.owed ? "text-amber-700" : "text-gray-500"}`}>{money(c.owed)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{money(c.spent)} <span className="text-xs text-gray-400">({c.activations})</span></td>
                <td className="px-4 py-2 text-right">
                  <Button size="sm" disabled={!c.walletOn} onClick={() => setDialog({ kind: "transfer", cp: c })}><Send /> Pass credit</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
        <div className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">Credit passed on</div>
        {!transfers?.length ? (
          <p className="py-8 text-center text-sm text-gray-500">Nothing passed on yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {transfers.map((t) => {
              const tr = t.transfer || {};
              const back = !!tr.takenBackAt;
              return (
                <li key={t.id} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-gray-900">{money(-t.amount)} to {t.counterparty?.name}{back && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Taken back</span>}</div>
                    <div className="text-xs text-gray-500">
                      {fmtDate(t.at)} · they pay {money((tr.price || 0) + (tr.gst || 0))} incl. GST · your margin {money(tr.margin || 0)}
                      {t.salesPerson && ` · ${t.salesPerson.name}`}{t.note && ` · ${t.note}`}
                    </div>
                  </div>
                  {!back && (
                    <div className="flex shrink-0 items-center gap-2">
                      {tr.paidAt ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Paid{tr.paidReference ? ` · ${tr.paidReference}` : ""}</span>
                          <Button size="sm" variant="ghost" onClick={() => setPaid(t, false)}>Mark unpaid</Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setPaid(t, true)}><CircleDollarSign /> Mark paid</Button>
                          <Button size="sm" variant="ghost" onClick={() => takeBack(t)}><Undo2 /> Take back</Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {dialog?.kind === "transfer" && <TransferDialog cp={dialog.cp} myDiscount={data.myDiscount} gstRate={wallet.gstRate} balance={wallet.balance} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "discount" && <DiscountDialog cp={dialog.cp} myDiscount={data.myDiscount} onClose={() => setDialog(null)} onDone={done} />}
    </div>
  );
}
