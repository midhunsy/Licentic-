import { createElement, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useSearchParams } from "react-router-dom";
import { Loader2, Search, Download, ChevronDown, ChevronRight, ShieldCheck, AlertTriangle, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";
import { effectiveRole } from "@/lib/access";
import { CATEGORIES, describeAction, iconFor, actorName, timeAgo } from "@/lib/activity";

const SCOPE_TEXT = {
  platform: "Everything that happens on the platform, in every organization.",
  organization: "Everything that happens in your organization: every sign-in, change, payment and export.",
  network: "What you, your channel partners and your customers did, and what was done to their accounts and licenses.",
  account: "Everything that happened on your account: sign-ins, licenses, payments and renewals.",
};

const Detail = ({ label, value }) =>
  value === undefined || value === null || value === "" ? null : (
    <div className="text-xs">
      <span className="text-gray-500">{label}: </span>
      <span className="text-gray-800 break-all">{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>
    </div>
  );

function EntryRow({ e, viewerId, open, onToggle }) {
  const who = actorName(e, viewerId);
  const failed = e.outcome === "failed";
  return (
    <li className={`border-b last:border-b-0 ${failed ? "bg-red-50/40" : ""}`}>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-gray-50" aria-expanded={open}>
        <div className={`mt-0.5 h-8 w-8 shrink-0 rounded-full flex items-center justify-center ${failed ? "bg-red-100 text-red-600" : "bg-sky-50 text-sky-700"}`}>
          {failed ? <AlertTriangle className="h-4 w-4" /> : createElement(iconFor(e.action), { className: "h-4 w-4" })}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm text-gray-900">
            <span className="font-semibold">{who}</span>{" "}
            {describeAction(e.action)}
            {e.entityLabel && (
              <>
                {" · "}
                <span className="font-mono text-xs bg-gray-100 rounded px-1 py-0.5">{e.entityLabel}</span>
              </>
            )}
            {failed && <Badge className="ml-2 bg-red-100 text-red-700">Failed</Badge>}
          </div>
          <div className="text-xs text-gray-500 mt-0.5">
            {timeAgo(e.at)} · {new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
            {e.actor?.role ? ` · ${e.actor.role.replace("_", " ")}` : e.actorRole && e.actorRole !== "system" ? ` · ${e.actorRole}` : ""}
          </div>
        </div>
        {open ? <ChevronDown className="h-4 w-4 text-gray-400 mt-1" /> : <ChevronRight className="h-4 w-4 text-gray-400 mt-1" />}
      </button>
      {open && (
        <div className="px-4 pb-3 pl-15 ml-11 space-y-1">
          <Detail label="Action" value={e.action} />
          {e.actor?.email && <Detail label="By" value={`${e.actor.name} <${e.actor.email}>`} />}
          <Detail label="About" value={e.entityLabel ? `${e.entityType}: ${e.entityLabel}` : e.entityType} />
          {failed && <Detail label="Why it failed" value={e.meta?.error || e.meta?.reason} />}
          <Detail label="IP address" value={e.ip} />
          <Detail label="Device" value={e.userAgent} />
          <Detail label="Request" value={e.route ? `${e.route}${e.statusCode ? ` → ${e.statusCode}` : ""}` : undefined} />
          <Detail label="Before" value={e.before} />
          <Detail label="After" value={e.after} />
          {!failed && <Detail label="Details" value={e.meta} />}
          <Detail label="Recorded" value={e.source === "request" ? "automatically" : undefined} />
          <Detail label="Request ID" value={e.requestId} />
        </div>
      )}
    </li>
  );
}

// Every layer's activity log: the server decides what each role may read
export default function ActivityLogPage() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const orgView = ["admin", "company"].includes(role);
  const categories = CATEGORIES.filter((c) => (orgView || !c.org) && (!c.partners || role !== "customer"));

  // ?user=<id> (from a user's details) shows what that person did or what was done to them
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({ q: "", category: "", outcome: "", from: "", to: "", userId: params.get("user") || "" }));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState(null);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() })), 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setPage(1), [filters]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), limit: "30" });
    const cat = CATEGORIES.find((c) => c.key === filters.category);
    if (cat?.prefixes) p.set("category", cat.prefixes);
    for (const k of ["q", "outcome", "from", "to", "userId"]) if (filters[k]) p.set(k, filters[k]);
    return p;
  }, [filters, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: d } = await API.get(`/api/activity?${query}`);
      setData(d);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load the activity log");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    const p = new URLSearchParams(query);
    p.delete("page");
    p.delete("limit");
    p.set("format", "csv");
    downloadFile(`/api/activity?${p}`, `activity-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Could not download the CSV"));
  };

  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const entries = data?.entries || [];
  const pg = data?.pagination || {};

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><ShieldCheck className="h-6 w-6 text-sky-600" /> Activity log</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">{SCOPE_TEXT[data?.scope] || "Loading…"} Entries can't be edited or deleted.</p>
        </div>
        <Button variant="outline" onClick={exportCsv}><Download /> Download CSV</Button>
      </div>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a license key, person, product or action" aria-label="Search activity" />
            </div>
            <div className="flex gap-2 flex-wrap">
              <label className="text-xs text-gray-500 flex items-center gap-1">From <input type="date" className="border rounded-md h-9 px-2 text-sm text-gray-900" value={filters.from} onChange={(e) => set("from", e.target.value)} /></label>
              <label className="text-xs text-gray-500 flex items-center gap-1">To <input type="date" className="border rounded-md h-9 px-2 text-sm text-gray-900" value={filters.to} onChange={(e) => set("to", e.target.value)} /></label>
              <Button variant={filters.outcome === "failed" ? "default" : "outline"} size="sm" className="h-9" onClick={() => set("outcome", filters.outcome === "failed" ? "" : "failed")}>
                <AlertTriangle /> Failed only
              </Button>
            </div>
          </div>
          {filters.userId && (
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-sky-800">Showing one person&apos;s activity</span>
              <button
                className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800"
                onClick={() => {
                  set("userId", "");
                  params.delete("user");
                  setParams(params, { replace: true });
                }}
              >
                <X className="h-3 w-3" /> Show everyone
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Areas">
            {categories.map((c) => (
              <button
                key={c.key}
                role="tab"
                aria-selected={filters.category === c.key}
                onClick={() => set("category", c.key)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filters.category === c.key ? "bg-sky-600 border-sky-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <span className="text-sm text-gray-600">{pg.total !== undefined ? `${pg.total.toLocaleString("en-IN")} entries` : ""}</span>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          </div>
          {!loading && entries.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-12">No activity matches these filters.</p>
          ) : (
            <ul>
              {entries.map((e) => (
                <EntryRow key={e.id} e={e} viewerId={user?._id} open={openId === e.id} onToggle={() => setOpenId(openId === e.id ? null : e.id)} />
              ))}
            </ul>
          )}
          {pg.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
              <span className="text-gray-500">Page {pg.page} of {pg.totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= pg.totalPages} onClick={() => setPage((p) => p + 1)}>Older</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
