import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Wallet, Plus, UserCheck, Loader2, Download, Undo2, Info, FileText, Users, ArrowDownLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile, openCheckout } from "@/lib/payments";
import { money, fmtDate } from "@/lib/commission";
import { ENTRY_TEXT, CYCLES, entryTone, wholeMoney } from "@/lib/wallet";
import ActivateDialog from "@/components/wallet/ActivateDialog";
import WalletDashboard from "@/components/wallet/WalletDashboard";
import RenewalsPanel from "@/components/wallet/RenewalsPanel";
import ChannelPartnersPanel from "@/components/wallet/ChannelPartnersPanel";
import SalesTeamPanel from "@/components/wallet/SalesPeople";


// Buy credit: shows what it costs (discount, then GST) before paying
function TopUpDialog({ wallet, onClose, onDone }) {
  const [credit, setCredit] = useState(wallet.minTopUp);
  const [busy, setBusy] = useState(false);
  const value = Number(credit) || 0;
  const subtotal = Math.round(value * (1 - wallet.discount / 100) * 100) / 100;
  const gst = Math.round(subtotal * wallet.gstRate) / 100;
  const total = Math.round((subtotal + gst) * 100) / 100;

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data: order } = await API.post("/api/wallet/top-up", { credit: value });
      const paid = await openCheckout({ order, description: `Wallet credit of ${wholeMoney(value)}` });
      await API.post("/api/payment/verify-payment", paid).catch(() => {}); // the webhook confirms it either way
      toast.success("Payment received. Your credit will appear in a moment.");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Could not start the payment");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={pay} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Top up your wallet</DialogTitle>
            <DialogDescription>Credit is sold in multiples of {wholeMoney(wallet.topUpMultiple)}, from {wholeMoney(wallet.minTopUp)}.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">Credit to buy
            <Input required type="number" min={wallet.minTopUp} step={wallet.topUpMultiple} value={credit} onChange={(e) => setCredit(e.target.value)} />
          </label>
          <div className="rounded-lg bg-gray-50 border p-3 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-gray-600">Credit</span><span>{money(value)}</span></div>
            {wallet.discount > 0 && <div className="flex justify-between"><span className="text-gray-600">Your price ({wallet.discount}% off)</span><span>{money(subtotal)}</span></div>}
            <div className="flex justify-between"><span className="text-gray-600">GST {wallet.gstRate}%</span><span>{money(gst)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>You pay</span><span>{money(total)}</span></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || value <= 0}>{busy ? <Loader2 className="animate-spin" /> : <Wallet />} Pay {money(total)}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// More users on a customer's license, priced for the rest of its term (same as buying them online)
function ExtraUsersDialog({ wallet, onClose, onDone }) {
  const [licenses, setLicenses] = useState(null);
  const [licenseId, setLicenseId] = useState("");
  const [count, setCount] = useState(1);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/reports/licenses?ownerRole=customer&status=active&limit=100&sort=endDate&order=desc")
      .then(({ data }) => !cancelled && setLicenses(data.rows || []))
      .catch(() => !cancelled && setLicenses([]));
    return () => {
      cancelled = true;
    };
  }, []);

  // Price it as they choose (debounced)
  useEffect(() => {
    if (!licenseId || !(Number(count) >= 1)) return;
    let cancelled = false;
    const t = setTimeout(() => {
      API.get(`/api/wallet/extra-users/quote?licenseId=${licenseId}&additionalUsers=${Number(count)}`)
        .then(({ data }) => {
          if (cancelled) return;
          setQuote(data.quote);
          setQuoteError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(err.response?.data?.message || "Can't price this");
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [licenseId, count]);

  const short = quote && quote.subtotal > wallet.balance + (wallet.creditLimit || 0);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/wallet/extra-users", { licenseId, additionalUsers: Number(count) });
      toast.success(data.message);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add users");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add users to a customer</DialogTitle>
            <DialogDescription>Priced for the days left on their license, the same as buying them online.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">Customer license
            <select required className="w-full border rounded-md h-9 px-2 text-sm text-gray-900 bg-white" value={licenseId} onChange={(e) => { setLicenseId(e.target.value); setQuote(null); }}>
              <option value="">{licenses ? (licenses.length ? "Choose a license…" : "No active customer licenses") : "Loading…"}</option>
              {(licenses || []).map((l) => (
                <option key={l.id} value={l.id}>{l.owner?.name} · {l.product?.name} {l.plan?.name}{l.users?.limit ? ` · ${l.users.limit} users` : ""}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700 space-y-1">Users to add
            <Input type="number" min="1" max="100" required value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          {quoteError && licenseId && <p className="text-xs text-red-700">{quoteError}</p>}
          {quote && (
            <div className={`rounded-lg border p-3 text-sm space-y-1 ${short ? "border-red-200 bg-red-50" : "bg-gray-50"}`}>
              <div className="flex justify-between"><span className="text-gray-600">Users</span><span>{quote.currentLimit} → {quote.newLimit}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">For the {quote.remainingDays} days left</span><span className="font-semibold">{money(quote.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Left after this</span><span>{money(wallet.balance - quote.subtotal)}</span></div>
              {short && <p className="text-xs text-red-700">Not enough credit. Top up first.</p>}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || !quote || short}>{busy ? <Loader2 className="animate-spin" /> : <Users />} Add users</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const TABS = [["overview", "Overview"], ["statement", "Statement"], ["renewals", "Renewals"], ["network", "Channel partners"], ["team", "Sales team"]];

export default function WalletPage() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [lines, setLines] = useState(null);
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [dialog, setDialog] = useState(null); // "topup" | "activate" | "users"
  const [tab, setTab] = useState("overview");
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/wallet/me")
      .then(({ data }) => !cancelled && setWallet(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load your wallet"));
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), limit: "20" });
    if (type) p.set("type", type);
    return p;
  }, [page, type]);

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/wallet/me/entries?${query}`)
      .then(({ data }) => !cancelled && setLines(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [query, tick]);

  const undo = async (e) => {
    if (!window.confirm(`Undo this for ${e.customer?.name || "the customer"}? Their license stops working and ${money(-e.amount)} returns to your wallet.`)) return;
    try {
      const { data } = await API.post(`/api/wallet/entries/${e.id}/reverse`);
      toast.success(data.message);
      refresh();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not undo");
    }
  };

  const exportCsv = () => {
    const p = new URLSearchParams(query);
    p.delete("page");
    p.delete("limit");
    p.set("format", "csv");
    downloadFile(`/api/wallet/me/entries?${p}`, `wallet-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Could not download the CSV"));
  };

  if (!wallet) return <div className="p-10 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
  const low = wallet.enabled && wallet.balance < wallet.lowBalance;
  const pg = lines?.pagination;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Wallet className="h-6 w-6 text-emerald-600" /> Wallet</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">Prepaid credit for activating and renewing your customers, for any product or plan.</p>
        </div>
        {wallet.enabled && (
          <div className="flex flex-wrap gap-2">
            {wallet.canTopUp !== false && <Button variant="outline" onClick={() => setDialog("topup")}><Plus /> Top up</Button>}
            <Button variant="outline" onClick={() => setDialog("users")}><Users /> Add users</Button>
            <Button onClick={() => setDialog("activate")}><UserCheck /> Activate a customer</Button>
          </div>
        )}
      </div>

      {!wallet.enabled && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Wallets aren't turned on for your account yet. Please ask your organization.{wallet.balance ? " Your balance is kept." : ""}</span>
        </div>
      )}

      {wallet.fundedBy && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <ArrowDownLeft className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Your credit comes from your distributor, <b>{wallet.fundedBy.name}</b>{wallet.fundedBy.email ? ` (${wallet.fundedBy.email})` : ""}. Ask them for more; you pay them at your discount of {wallet.discount}%.</span>
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-3">
        <Card><CardContent className="pt-5">
          <div className="text-xs text-gray-500">Balance</div>
          <div className={`text-3xl font-semibold mt-1 ${wallet.balance < 0 ? "text-red-600" : "text-gray-900"}`}>{money(wallet.balance)}</div>
          {low && <div className="text-xs text-amber-700 mt-1">Running low. Top up to keep activating customers.</div>}
        </CardContent></Card>
        {wallet.enabled && (
          <>
            <Card><CardContent className="pt-5">
              <div className="text-xs text-gray-500">Your discount on credit{wallet.fundedBy ? ` from ${wallet.fundedBy.name}` : ""}</div>
              <div className="text-3xl font-semibold mt-1 text-emerald-700">{wallet.discount}%</div>
              <div className="text-xs text-gray-500 mt-1">{wholeMoney(10000)} of credit costs {wholeMoney(10000 * (1 - wallet.discount / 100))} + GST</div>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <div className="text-xs text-gray-500">Undo a wrong activation</div>
              <div className="text-3xl font-semibold mt-1 text-gray-900">{wallet.reversalDays} day{wallet.reversalDays === 1 ? "" : "s"}</div>
              {wallet.creditLimit > 0 && <div className="text-xs text-gray-500 mt-1">Credit limit {money(wallet.creditLimit)}</div>}
            </CardContent></Card>
          </>
        )}
      </div>

      {wallet.enabled && (
        <div className="flex flex-wrap gap-1 border-b" role="tablist">
          {TABS.filter(([k]) => k !== "network" || wallet.role === "distributor").map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-sky-600 text-sky-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{l}</button>
          ))}
        </div>
      )}

      {wallet.enabled && tab === "overview" && <WalletDashboard key={tick} />}
      {wallet.enabled && tab === "renewals" && <RenewalsPanel wallet={wallet} role={user?.role} onChanged={refresh} />}
      {wallet.enabled && tab === "network" && wallet.role === "distributor" && <ChannelPartnersPanel wallet={wallet} onChanged={refresh} />}
      {wallet.enabled && tab === "team" && <SalesTeamPanel />}

      {(!wallet.enabled || tab === "statement") && (
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b">
            <span className="font-semibold text-gray-900 mr-auto">Statement</span>
            <select className="border rounded-md h-9 px-2 text-sm bg-white" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Type">
              <option value="">Everything</option>
              {Object.entries(ENTRY_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <Button variant="outline" size="sm" onClick={exportCsv}><Download /> CSV</Button>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {!lines && <TableRow><TableCell colSpan={5} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline text-gray-400" /></TableCell></TableRow>}
                {lines?.entries.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-gray-500 py-10">Nothing yet. Top up to get started.</TableCell></TableRow>}
                {lines?.entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-sm whitespace-nowrap">{fmtDate(e.at)}</TableCell>
                    <TableCell className="text-sm">
                      <span className="font-medium text-gray-900">{ENTRY_TEXT[e.type]}</span>
                      {e.reversedAt && <Badge className="ml-2 bg-gray-100 text-gray-600">Undone</Badge>}
                      <span className="block text-xs text-gray-500">
                        {[e.customer?.name || e.counterparty?.name, e.product?.name, e.planName, e.billingCycle, e.users ? `${e.users} users` : null, e.salesPerson?.name].filter(Boolean).join(" · ")}
                        {e.note ? ` · ${e.note}` : ""}
                        {e.transfer && e.type !== "transfer_back" && (
                          <span className={`ml-1 ${e.transfer.takenBackAt ? "text-gray-400" : e.transfer.paidAt ? "text-emerald-700" : "text-amber-700"}`}>
                            · {e.type === "transfer_in" ? "you pay" : "they pay"} {money((e.transfer.price || 0) + (e.transfer.gst || 0))} incl. GST, {e.transfer.takenBackAt ? "taken back" : e.transfer.paidAt ? "paid" : "not paid yet"}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className={`text-right font-medium ${entryTone(e.amount)}`}>{e.amount > 0 ? "+" : ""}{money(e.amount)}</TableCell>
                    <TableCell className="text-right text-sm">{money(e.balanceAfter)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {e.type === "topup" && e.transactionId && (
                        <Button variant="ghost" size="sm" onClick={() => downloadFile(`/api/payment/invoice/${e.transactionId}`, `invoice-${e.id}.pdf`).catch(() => toast.error("Could not download the invoice"))}><FileText /> Invoice</Button>
                      )}
                      {e.canUndo && <Button variant="ghost" size="sm" onClick={() => undo(e)}><Undo2 /> Undo</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {pg?.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t text-sm">
              <span className="text-gray-500">Page {pg.page} of {pg.totalPages}</span>
              <Button size="sm" variant="outline" disabled={pg.page <= 1} onClick={() => setPage(pg.page - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={pg.page >= pg.totalPages} onClick={() => setPage(pg.page + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {dialog === "topup" && <TopUpDialog wallet={wallet} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setTimeout(refresh, 1500); }} />}
      {dialog === "users" && <ExtraUsersDialog wallet={wallet} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />}
      {dialog === "activate" && <ActivateDialog wallet={wallet} role={user?.role} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />}
    </div>
  );
}
