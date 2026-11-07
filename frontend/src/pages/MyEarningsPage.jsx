import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { IndianRupee, Hourglass, Wallet, CheckCircle2, Download, Loader2, Info, Percent } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import { downloadFile } from "@/lib/payments";
import { money, STAGE_STYLE, STAGE_TEXT, KIND_TEXT, fmtDate } from "@/lib/commission";

const METHODS = { bank_transfer: "Bank transfer", upi: "UPI", cheque: "Cheque", cash: "Cash", other: "Other" };
const selectCls = "border rounded-md h-9 px-2 text-sm text-gray-900 bg-white";

function Tile({ icon: Icon, label, value, hint, tone = "text-gray-900", onClick, active }) {
  return (
    <button onClick={onClick} className="text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500" aria-pressed={active}>
      <Card className={`h-full transition hover:shadow-md ${active ? "border-sky-400 ring-1 ring-sky-300" : "hover:border-sky-200"}`}>
        <CardContent className="pt-5">
          <div className="flex items-center gap-2 text-xs text-gray-500"><Icon className="h-4 w-4" />{label}</div>
          <div className={`text-2xl font-semibold mt-1 ${tone}`}>{value}</div>
          {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
        </CardContent>
      </Card>
    </button>
  );
}

// A distributor's or channel partner's own commission: earned, waiting, ready, paid
export default function MyEarningsPage() {
  const [summary, setSummary] = useState(null);
  const [filter, setFilter] = useState({ stage: "", kind: "", page: 1 });
  const [lines, setLines] = useState(null);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/commissions/me")
      .then(({ data }) => !cancelled && setSummary(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load your earnings"));
    return () => {
      cancelled = true;
    };
  }, []);

  const query = useMemo(() => {
    const p = new URLSearchParams({ view: "entries", page: String(filter.page), limit: "20" });
    if (filter.stage) p.set("stage", filter.stage);
    if (filter.kind) p.set("kind", filter.kind);
    return p;
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/commissions/me?${query}`)
      .then(({ data }) => !cancelled && setLines(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [query]);

  const set = (k, v) => setFilter((f) => ({ ...f, [k]: v, page: k === "page" ? v : 1 }));
  const exportCsv = () => {
    const p = new URLSearchParams(query);
    p.delete("page");
    p.delete("limit");
    p.set("format", "csv");
    downloadFile(`/api/commissions/me?${p}`, `my-commission-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Could not download the CSV"));
  };

  if (!summary) return <div className="p-10 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
  const t = summary.totals;
  const pg = lines?.pagination;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><IndianRupee className="h-6 w-6 text-emerald-600" /> My earnings</h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          The commission you earn when your customers pay. Earnings wait {summary.holdDays} day{summary.holdDays === 1 ? "" : "s"} in case of a refund, then they're ready to be paid to you.
        </p>
      </div>

      {!summary.enabled && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Your organization hasn't turned on partner commissions yet, so new payments don't earn commission.{t.net ? " Earlier earnings are shown below." : ""}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile icon={IndianRupee} label="Earned (after refunds)" value={money(t.net)} hint={`${t.sales} payment${t.sales === 1 ? "" : "s"} · ${money(t.salesValue)} of sales`} onClick={() => set("stage", "")} active={!filter.stage} />
        <Tile icon={Hourglass} label="Waiting" value={money(t.waiting)} hint="In the refund window" tone="text-amber-700" onClick={() => set("stage", "waiting")} active={filter.stage === "waiting"} />
        <Tile icon={Wallet} label="Ready to be paid" value={money(t.payable)} hint={t.payable < 0 ? "Refunded commission comes off your next payout" : summary.tdsRate ? `TDS ${summary.tdsRate}% is deducted at payout` : null} tone={t.payable < 0 ? "text-red-600" : "text-sky-700"} onClick={() => set("stage", "payable")} active={filter.stage === "payable"} />
        <Tile icon={CheckCircle2} label="Paid to you" value={money(t.paid)} hint={t.tdsDeducted ? `${money(t.received)} received after ${money(t.tdsDeducted)} TDS` : null} tone="text-emerald-700" onClick={() => set("stage", "paid")} active={filter.stage === "paid"} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardContent className="p-0">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b">
              <span className="font-semibold text-gray-900 mr-auto">Earnings</span>
              <select className={selectCls} value={filter.kind} onChange={(e) => set("kind", e.target.value)} aria-label="Type">
                <option value="">Any type</option>
                {Object.entries(KIND_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <Button variant="outline" size="sm" onClick={exportCsv}><Download /> CSV</Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Customer · product</TableHead>
                    <TableHead className="text-right">Sale (ex GST)</TableHead>
                    <TableHead className="text-right">Commission</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!lines && <TableRow><TableCell colSpan={5} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline text-gray-400" /></TableCell></TableRow>}
                  {lines?.entries.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-gray-500 py-10">Nothing here yet. When your customers pay, your commission shows up here.</TableCell></TableRow>}
                  {lines?.entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-sm whitespace-nowrap">{fmtDate(e.at)}<span className="block text-xs text-gray-500">{KIND_TEXT[e.kind]}</span></TableCell>
                      <TableCell className="text-sm">{e.customer?.name || "—"}<span className="block text-xs text-gray-500">{[e.product?.name, e.planName].filter(Boolean).join(" · ")}{e.note ? ` · ${e.note}` : ""}</span></TableCell>
                      <TableCell className="text-right text-sm">{money(e.baseAmount)}<span className="block text-xs text-gray-500">at {e.rate}%</span></TableCell>
                      <TableCell className={`text-right font-medium ${e.amount < 0 ? "text-red-600" : ""}`}>{money(e.amount)}</TableCell>
                      <TableCell><Badge className={STAGE_STYLE[e.stage]}>{STAGE_TEXT[e.stage]}</Badge>{e.stage === "waiting" && <span className="block text-xs text-gray-500 mt-0.5">from {fmtDate(e.availableAt)}</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {pg?.totalPages > 1 && (
              <div className="flex items-center justify-end gap-2 px-4 py-3 border-t text-sm">
                <span className="text-gray-500">Page {pg.page} of {pg.totalPages}</span>
                <Button size="sm" variant="outline" disabled={pg.page <= 1} onClick={() => set("page", pg.page - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={pg.page >= pg.totalPages} onClick={() => set("page", pg.page + 1)}>Next</Button>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Percent className="h-4 w-4" /> Your rates</CardTitle></CardHeader>
            <CardContent className="space-y-1">
              {summary.rates.length === 0 && <p className="text-sm text-gray-500">No rates set.</p>}
              {summary.rates.map((r) => (
                <div key={r.productId} className="flex justify-between text-sm"><span className="text-gray-700">{r.name}</span><span className="font-semibold">{r.rate}%</span></div>
              ))}
              {summary.enabled && (
                <p className="text-xs text-gray-500 pt-2">
                  On the price before GST. Earned on new sales{[summary.earnOn?.renewal && "renewals", summary.earnOn?.upgrade && "upgrades", summary.earnOn?.seats && "extra users"].filter(Boolean).map((x) => `, ${x}`).join("")}.
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Payments to you</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {summary.payouts.length === 0 && <p className="text-sm text-gray-500">No payments yet.</p>}
              {summary.payouts.map((p) => (
                <div key={p.id} className="text-sm border-b last:border-b-0 pb-2">
                  <div className="flex justify-between"><span className="font-medium">{fmtDate(p.paidAt)}</span><span className="font-semibold text-emerald-700">{money(p.net)}</span></div>
                  <div className="text-xs text-gray-500">{METHODS[p.method]} · <span className="font-mono">{p.reference}</span>{p.tds ? ` · TDS ${money(p.tds)}` : ""}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
