import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, RefreshCw, Globe, Copy, Loader2, Lock, Info, CheckCircle2, Mail, AlertTriangle, Send } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "react-toastify";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "./kit";

// The exact text a browser sends as its Origin (mirrors the API's normalizeOrigin)
const toOrigin = (value) => {
  let text = String(value || "").trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
};

const SOURCE = {
  manual: ["Added here", "bg-sky-50 text-sky-700 border-sky-200"],
  default: ["Built in", "bg-gray-50 text-gray-600 border-gray-200"],
  env: ["Server setting", "bg-amber-50 text-amber-700 border-amber-200"],
};


const EMAIL_STATE = {
  ok: ["Working", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  problems: ["Problems", "bg-red-50 text-red-700 border-red-200"],
  not_configured: ["Not set up", "bg-amber-50 text-amber-800 border-amber-200"],
};

/**
 * Email delivery: invitations, license keys, invoices and reminders all go out through Microsoft
 * 365 as one sender. Shows whether it works, what failed and why, and sends a test on demand.
 */
function EmailHealth() {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [hidden, setHidden] = useState(false);
  const [to, setTo] = useState(user?.email || "");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = async () => {
    try {
      const { data } = await API.get("/api/system/email");
      setStatus(data);
    } catch (err) {
      if (err.response?.status === 403) setHidden(true);
      else toast.error(err.response?.data?.message || "Could not load email status");
    }
  };
  useEffect(() => {
    load();
  }, []);

  const test = async (e) => {
    e.preventDefault();
    setTesting(true);
    setResult(null);
    try {
      const { data } = await API.post("/api/system/email/test", { to });
      setResult(data);
      load();
    } catch (err) {
      setResult({ sent: false, error: err.response?.data?.message || "Could not run the test" });
    } finally {
      setTesting(false);
    }
  };

  const retry = async () => {
    setRetrying(true);
    try {
      const { data } = await API.post("/api/system/email/retry");
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not retry");
    } finally {
      setRetrying(false);
    }
  };

  if (hidden) return null;
  if (!status) {
    return <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-8"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;
  }
  const [stateLabel, stateTone] = EMAIL_STATE[status.state] || EMAIL_STATE.ok;
  const problems = showAll ? status.problems : status.problems.slice(0, 3);

  return (
    <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Mail className="mt-0.5 h-5 w-5 text-sky-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
              Email delivery <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${stateTone}`}>{stateLabel}</span>
            </h2>
            <p className="text-sm text-gray-500">
              Invitations, license keys, invoices and reminders are sent through Microsoft 365
              {status.sender ? <> as <b className="font-medium text-gray-700">{status.senderName ? `${status.senderName} <${status.sender}>` : status.sender}</b></> : null}.
              A failed email is retried for about 8 hours.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw /> Refresh</Button>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-gray-50 p-3"><div className="text-xl font-bold text-gray-900">{status.outbox.waiting}</div><div className="text-xs text-gray-500">Waiting to retry</div></div>
        <div className="rounded-lg bg-gray-50 p-3"><div className={`text-xl font-bold ${status.outbox.failed ? "text-red-600" : "text-gray-900"}`}>{status.outbox.failed}</div><div className="text-xs text-gray-500">Gave up</div></div>
        <div className="rounded-lg bg-gray-50 p-3"><div className="text-xl font-bold text-gray-900">{status.outbox.deliveredAfterRetry24h}</div><div className="text-xs text-gray-500">Sent on a retry (24 h)</div></div>
      </div>

      {(status.latestError || status.missing.length > 0) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 space-y-1">
          <p className="flex items-start gap-2 font-medium"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {status.missing.length ? `Not set on the server: ${status.missing.join(", ")}` : "Latest error from Microsoft"}</p>
          {status.latestError && <p className="break-words font-mono text-xs">{status.latestError}</p>}
          {status.latestHint && <p><b>What to do:</b> {status.latestHint}</p>}
        </div>
      )}

      <form onSubmit={test} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="block flex-1 space-y-1 text-sm text-gray-700">
          <span className="font-medium">Send a test email to</span>
          <Input type="email" required value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@example.com" />
        </label>
        <Button type="submit" disabled={testing}>{testing ? <Loader2 className="animate-spin" /> : <Send />} Send test email</Button>
        {status.outbox.waiting > 0 && <Button type="button" variant="outline" disabled={retrying} onClick={retry}>{retrying ? <Loader2 className="animate-spin" /> : <RefreshCw />} Retry waiting emails now</Button>}
      </form>
      {result && (
        result.sent ? (
          <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Microsoft accepted it: sent to {result.to}. If it doesn&apos;t arrive within a few minutes, check the spam folder.</p>
        ) : (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 space-y-1">
            <p className="font-medium">The test email was not sent.</p>
            <p className="break-words font-mono text-xs">{result.error}</p>
            {result.hint && <p><b>What to do:</b> {result.hint}</p>}
          </div>
        )
      )}

      {status.problems.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Emails that didn&apos;t go out</h3>
          <ul className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-100">
            {problems.map((p) => (
              <li key={p._id} className="px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${p.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{p.status === "failed" ? "Gave up" : "Will retry"}</span>
                  <span className="font-medium text-gray-900">{p.subject}</span>
                  <span className="text-gray-500">to {p.to} · {p.attempts} attempt{p.attempts === 1 ? "" : "s"} · {new Date(p.createdAt).toLocaleString("en-IN")}</span>
                </div>
                {p.lastError && <p className="mt-1 break-words font-mono text-gray-600">{p.lastError}</p>}
                {p.hint && <p className="mt-0.5 text-gray-700">{p.hint}</p>}
              </li>
            ))}
          </ul>
          {status.problems.length > 3 && (
            <button type="button" className="mt-2 text-xs font-medium text-sky-700 hover:underline" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show all ${status.problems.length}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * System settings → Allowed websites. A website on this list may call the Licentic API from a
 * visitor's browser (a product site showing a customer's license details, a pricing page…).
 * Changes apply at once: no code change, no restart.
 */
export default function SettingsPage() {
  const [data, setData] = useState({ origins: [], allowed: [], canManage: false });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ origin: "", label: "" });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data: d } = await API.get("/api/cors-config");
      setData({ origins: d.origins || [], allowed: d.allowed || [], canManage: !!d.canManage });
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load the allowed websites");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const preview = toOrigin(form.origin);
  const already = preview && data.origins.some((o) => (o.effectiveOrigin || o.origin) === preview && o.enabled);
  // Allowed by the server's own settings (the dashboard's address…), not listed below
  const fromServer = useMemo(() => {
    const listed = new Set(data.origins.map((o) => o.effectiveOrigin || o.origin));
    return data.allowed.filter((o) => !listed.has(o));
  }, [data]);

  const add = async (e) => {
    e.preventDefault();
    if (!preview) return toast.error("Enter a website address such as https://example.com");
    setSaving(true);
    try {
      const { data: d } = await API.post("/api/cors-config", { origin: preview, label: form.label.trim() || null });
      toast.success(d.message || `${preview} can now use the API`);
      setForm({ origin: "", label: "" });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add the website");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (o) => {
    setBusyId(o._id);
    try {
      await API.patch(`/api/cors-config/${o._id}`, { enabled: !o.enabled });
      toast.success(o.enabled ? `${o.origin} switched off` : `${o.origin} switched on`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the website");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusyId(toDelete._id);
    try {
      await API.delete(`/api/cors-config/${toDelete._id}`);
      toast.success(`${toDelete.origin} removed`);
      setToDelete(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not remove the website");
    } finally {
      setBusyId(null);
    }
  };

  const copyAllowed = async () => {
    try {
      await navigator.clipboard.writeText(data.allowed.join("\n"));
      toast.success("Allowed websites copied");
    } catch {
      toast.error("Clipboard not available");
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader
        icon={Globe}
        title="System settings"
        description="Email delivery, and the websites that may call the Licentic API from a visitor's browser (for example a product's website showing a customer's license details). Changes apply immediately: no code change or restart."
        actions={
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        }
      />

      <EmailHealth />

      {!loading && !data.canManage && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Lock className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Only the platform&apos;s administrators can change this list, because a website on it can use the API for every organization. Ask them to add your website.</span>
        </div>
      )}

      {data.canManage && (
        <form data-surface onSubmit={add} className="rounded-xl border border-gray-200 bg-white p-5 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Allow a website</h2>
            <p className="text-sm text-gray-500">Paste the site&apos;s address; only the part a browser checks is kept.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-[2fr_1.4fr_auto] md:items-end">
            <label className="block text-sm text-gray-700 space-y-1">
              <span className="font-medium">Website address</span>
              <Input placeholder="https://www.example.com" value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} autoComplete="off" />
            </label>
            <label className="block text-sm text-gray-700 space-y-1">
              <span className="font-medium">Name (optional)</span>
              <Input placeholder="e.g. GeoTrack website" maxLength={100} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            </label>
            <Button type="submit" disabled={saving || !preview || already}>
              {saving ? <Loader2 className="animate-spin" /> : <Plus />} Allow
            </Button>
          </div>
          {form.origin.trim() && (
            <p className={`text-xs ${preview ? (already ? "text-emerald-700" : "text-gray-600") : "text-red-600"}`}>
              {!preview
                ? "That isn't a website address."
                : already
                  ? <><CheckCircle2 className="inline h-3.5 w-3.5 -mt-0.5" /> {preview} is already allowed.</>
                  : <>Will allow <b className="font-mono">{preview}</b>.</>}
            </p>
          )}
          <p className="flex items-start gap-1.5 text-xs text-gray-500">
            <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            https:// and http://, and the address with and without www, are different websites to a browser. Add each one the site is opened with.
          </p>
        </form>
      )}

      <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Allowed websites ({data.origins.filter((o) => o.enabled).length} on)</h2>
            <p className="text-sm text-gray-500">Switched-off websites are kept here and can be switched back on.</p>
          </div>
          <Button variant="outline" size="sm" onClick={copyAllowed} disabled={!data.allowed.length}>
            <Copy /> Copy the live list
          </Button>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : data.origins.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No websites added yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {data.origins.map((o) => {
              const [label, tone] = SOURCE[o.source] || SOURCE.manual;
              const shown = o.effectiveOrigin || o.origin;
              return (
                <li key={o._id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Globe className={`h-4 w-4 shrink-0 ${o.enabled ? "text-sky-600" : "text-gray-300"}`} />
                    <div className="min-w-0">
                      <p className={`truncate font-mono text-sm ${o.enabled ? "text-gray-900" : "text-gray-400 line-through"}`}>{shown}</p>
                      <p className="truncate text-xs text-gray-500">
                        {o.label || "No name"}
                        {shown !== o.origin && <> · saved as “{o.origin}”, checked as {shown}</>}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${o.enabled ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>{o.enabled ? "On" : "Off"}</span>
                    {data.canManage && (
                      <>
                        <Button variant="outline" size="sm" disabled={busyId === o._id} onClick={() => toggle(o)}>
                          {o.enabled ? "Switch off" : "Switch on"}
                        </Button>
                        {o.source !== "default" && (
                          <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${shown}`} onClick={() => setToDelete(o)}>
                            <Trash2 />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {fromServer.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
            Always allowed by the server&apos;s own settings: <span className="font-mono">{fromServer.join(", ")}</span>
          </div>
        )}
      </div>

      <Dialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {toDelete?.effectiveOrigin || toDelete?.origin}?</DialogTitle>
            <DialogDescription>Its pages will no longer be able to call the API from a browser. To pause it instead, switch it off.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="destructive" disabled={busyId === toDelete?._id} onClick={remove}>
              <Trash2 /> Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
