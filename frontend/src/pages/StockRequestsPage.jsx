import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { PackagePlus, Loader2, Inbox, Send, X, Check, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { effectiveRole } from "@/lib/access";

const PERIODS = [["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half-yearly", "Half-yearly"], ["yearly", "Yearly"]];
const STATUS = {
  pending: ["Waiting", "bg-amber-100 text-amber-800"],
  fulfilled: ["Filled", "bg-emerald-100 text-emerald-800"],
  rejected: ["Declined", "bg-red-100 text-red-700"],
  cancelled: ["Cancelled", "bg-gray-100 text-gray-600"],
};
const ROLE = { distributor: "Distributor", channel_partner: "Channel partner" };
const selectCls = "w-full border rounded-md h-9 px-2 text-sm text-gray-900 bg-white";
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

// A partner asks their upline for more licenses
function AskDialog({ open, onClose, onSent, presetPlan }) {
  const [opts, setOpts] = useState(null);
  const [form, setForm] = useState({ licenseTypeId: presetPlan || "", units: 5, billingPeriod: "yearly", note: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    API.get("/api/stock-requests/options")
      .then(({ data }) => !cancelled && setOpts(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load plans"));
    return () => {
      cancelled = true;
    };
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.post("/api/stock-requests", { ...form, units: Number(form.units) });
      toast.success(data.message);
      onSent();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send the request");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Ask for more licenses</DialogTitle>
            <DialogDescription>{opts ? `Your request goes to ${opts.approver.name}. You'll see here when it's filled.` : "Loading…"}</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">Plan
            <select required className={selectCls} value={form.licenseTypeId} onChange={(e) => set("licenseTypeId", e.target.value)}>
              <option value="">Choose a plan…</option>
              {(opts?.plans || []).map((p) => <option key={p.id} value={p.id}>{p.product.name} · {p.name}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-gray-700 space-y-1">How many
              <Input required type="number" min="1" max="100000" value={form.units} onChange={(e) => set("units", e.target.value)} />
            </label>
            <label className="block text-sm text-gray-700 space-y-1">Billing
              <select className={selectCls} value={form.billingPeriod} onChange={(e) => set("billingPeriod", e.target.value)}>
                {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm text-gray-700 space-y-1">Note (optional)
            <Input maxLength={500} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. 3 new customers signing this week" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving || !opts}>{saving ? <Loader2 className="animate-spin" /> : <Send />} Send request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// The approver fills a request from one of their pools (a normal allocation that closes it)
function FillDialog({ request, onClose, onDone }) {
  const pools = request?.pools || [];
  const [poolId, setPoolId] = useState(pools[0]?.id || "");
  const pool = pools.find((p) => String(p.id) === String(poolId));
  const [units, setUnits] = useState(Math.min(request?.units || 1, pools[0]?.remainingUnits || 1));
  const [billingPeriod, setBillingPeriod] = useState(request?.billingPeriod || "yearly");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post("/api/license/allocate", { licenseId: poolId, newOwnerId: request.requester.id, units: Number(units), billingPeriod, stockRequestId: request.id });
      toast.success(`${units} license${Number(units) === 1 ? "" : "s"} allocated to ${request.requester.name}`);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not allocate");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Allocate to {request?.requester?.name}</DialogTitle>
            <DialogDescription>They asked for {request?.units} × {request?.product?.name} {request?.plan?.name}.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-gray-700 space-y-1">From your pool
            <select className={selectCls} value={poolId} onChange={(e) => setPoolId(e.target.value)}>
              {pools.map((p) => <option key={p.id} value={p.id}>{p.remainingUnits} left{p.licenseKey ? ` · ${p.licenseKey}` : ""}{p.endDate ? ` · until ${fmt(p.endDate)}` : ""}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-gray-700 space-y-1">Units
              <Input required type="number" min="1" max={pool?.remainingUnits || 1} value={units} onChange={(e) => setUnits(e.target.value)} />
            </label>
            <label className="block text-sm text-gray-700 space-y-1">Billing
              <select className={selectCls} value={billingPeriod} onChange={(e) => setBillingPeriod(e.target.value)}>
                {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          {Number(units) < request?.units && <p className="text-xs text-amber-700">That's fewer than they asked for; the request will be closed as filled.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving || !poolId}>{saving ? <Loader2 className="animate-spin" /> : <Check />} Allocate</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeclineDialog({ request, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post(`/api/stock-requests/${request.id}/reject`, { reason });
      toast.success("Request declined");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not decline");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Decline {request?.requester?.name}&apos;s request</DialogTitle>
            <DialogDescription>They'll see your reason.</DialogDescription>
          </DialogHeader>
          <Input required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Use your remaining 12 licenses first" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <X />} Decline</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RequestRow({ r, incoming, canCreatePool, onFill, onDecline, onCancel, onAskUpline }) {
  const [label, tone] = STATUS[r.status] || [r.status, ""];
  const noPool = incoming && r.status === "pending" && !(r.pools || []).length;
  return (
    <li className="border-b last:border-b-0 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-gray-900">
          <span className="font-semibold">{r.units} × {r.product?.name} {r.plan?.name}</span>
          <Badge className={`ml-2 ${tone}`}>{label}</Badge>
        </div>
        <div className="text-xs text-gray-500 mt-0.5">
          {incoming ? <>From <span className="text-gray-700">{r.requester?.name}</span> ({ROLE[r.requester?.role]}) · </> : <>To {r.approver?.name} · </>}
          {r.billingPeriod} · asked {fmt(r.createdAt)}
          {r.status === "fulfilled" && ` · ${r.unitsGiven} allocated ${fmt(r.decidedAt)}`}
        </div>
        {r.note && <div className="text-xs text-gray-600 mt-1">“{r.note}”</div>}
        {r.status === "rejected" && r.rejectionReason && <div className="text-xs text-red-700 mt-1">Reason: {r.rejectionReason}</div>}
        {noPool && (
          <div className="text-xs text-amber-700 mt-1">
            You have no {r.plan?.name} pool with licenses left.{" "}
            {canCreatePool ? <Link className="underline" to="/create-license">Create one</Link> : <button className="underline" onClick={() => onAskUpline(r.plan?.id)}>Ask for stock yourself</button>}
          </div>
        )}
      </div>
      {r.status === "pending" && (
        <div className="flex gap-2 shrink-0">
          {incoming ? (
            <>
              <Button size="sm" disabled={noPool} onClick={() => onFill(r)}><Check /> Allocate</Button>
              <Button size="sm" variant="outline" onClick={() => onDecline(r)}><X /> Decline</Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => onCancel(r)}>Cancel request</Button>
          )}
        </div>
      )}
    </li>
  );
}

export default function StockRequestsPage() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const boxes = role === "company" ? ["incoming"] : role === "distributor" ? ["incoming", "mine"] : ["mine"];
  const [box, setBox] = useState(boxes[0]);
  const [status, setStatus] = useState("pending");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [asking, setAsking] = useState(null); // null or { plan }
  const [filling, setFilling] = useState(null);
  const [declining, setDeclining] = useState(null);

  // Opening the page with nothing waiting shows the history instead of an empty box
  const autoAll = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: d } = await API.get(`/api/stock-requests?box=${box}${status ? `&status=${status}` : ""}`);
      if (status === "pending" && !d.requests?.length && !autoAll.current) {
        autoAll.current = true;
        setStatus("");
        return;
      }
      setData(d);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load stock requests");
    } finally {
      setLoading(false);
    }
  }, [box, status]);
  useEffect(() => {
    load();
  }, [load]);

  const cancel = async (r) => {
    try {
      await API.post(`/api/stock-requests/${r.id}/cancel`);
      toast.success("Request cancelled");
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not cancel");
    }
  };

  const requests = data?.box === box ? data.requests : [];
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><PackagePlus className="h-6 w-6 text-sky-600" /> Stock requests</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            {role === "company"
              ? "Distributors and channel partners asking you for more licenses. Allocate from your pool in one click, or decline with a reason."
              : role === "distributor"
                ? "Ask the organization for more licenses, and answer your channel partners' requests."
                : "Running low? Ask for more licenses and see when they arrive."}
          </p>
        </div>
        {role !== "company" && <Button onClick={() => setAsking({ plan: "" })}><PackagePlus /> Ask for more licenses</Button>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {boxes.length > 1 && boxes.map((b) => (
          <button key={b} onClick={() => setBox(b)} className={`rounded-full border px-3 py-1 text-xs font-semibold flex items-center gap-1 ${box === b ? "bg-sky-600 border-sky-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            {b === "incoming" ? <><Inbox className="h-3.5 w-3.5" /> From my channel partners</> : <><Send className="h-3.5 w-3.5" /> My requests</>}
          </button>
        ))}
        <select className="border rounded-md h-8 px-2 text-xs bg-white ml-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="pending">Waiting</option>
          <option value="">All</option>
          <option value="fulfilled">Filled</option>
          <option value="rejected">Declined</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading && !data ? (
            <div className="py-12 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12 px-6 text-sm text-gray-500 space-y-2">
              <Clock className="h-8 w-8 text-gray-300 mx-auto" />
              <p className="font-medium text-gray-700">{status === "pending" ? "Nothing waiting." : status ? "No requests with this status." : "No stock requests yet."}</p>
              <p className="max-w-md mx-auto">
                {box === "incoming"
                  ? role === "company"
                    ? "When a distributor or channel partner runs low on licenses, they ask from their own Stock requests page. Their request appears here, and you allocate from your pool in one click or decline it."
                    : "When one of your channel partners asks you for licenses, the request appears here."
                  : "Running low on licenses? Ask your upline for more; you'll see here when they're allocated."}
              </p>
              {box === "mine" && (
                <Button className="mt-2" onClick={() => setAsking({ plan: "" })}><PackagePlus /> Ask for more licenses</Button>
              )}
            </div>
          ) : (
            <ul>
              {requests.map((r) => (
                <RequestRow
                  key={r.id}
                  r={r}
                  incoming={box === "incoming"}
                  canCreatePool={role === "company"}
                  onFill={setFilling}
                  onDecline={setDeclining}
                  onCancel={cancel}
                  onAskUpline={(plan) => setAsking({ plan })}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {asking && <AskDialog open presetPlan={asking.plan} onClose={() => setAsking(null)} onSent={() => { setAsking(null); setBox("mine"); load(); }} />}
      <FillDialog key={filling?.id || "none"} request={filling} onClose={() => setFilling(null)} onDone={() => { setFilling(null); load(); }} />
      <DeclineDialog key={declining?.id || "no"} request={declining} onClose={() => setDeclining(null)} onDone={() => { setDeclining(null); load(); }} />
    </div>
  );
}
