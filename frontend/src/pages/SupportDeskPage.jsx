// The organization's help desk: every ticket, its conversation, stage, priority and owner
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Headphones, Search, Loader2, Plus, RefreshCw, Inbox, Copy, Code2, Globe, Mail, Phone, Building2, Package, KeyRound } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/dashboard/kit";
import { StageBar, StatusBadge, Stars, Conversation, Composer, ImagePicker } from "@/components/support/SupportKit";
import { CATEGORY, CHANNEL, PRIORITY, STATUS, when } from "@/lib/support";

const selectCls = "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";
const errorOf = (err, fallback) => err.response?.data?.message || fallback;
const loadImage = async (id) => {
  const res = await API.get(`/api/support/attachments/${id}`, { responseType: "blob" });
  return URL.createObjectURL(res.data);
};
const announce = () => window.dispatchEvent(new Event("licentic:support-changed"));

const FILTERS = [
  ["open", "Open"],
  ["OPEN", "New / reopened"],
  ["IN_PROGRESS", "In progress"],
  ["WAITING_ON_CUSTOMER", "Waiting on customer"],
  ["RESOLVED", "Resolved"],
  ["CLOSED", "Closed"],
  ["", "All"],
];

function TicketView({ id, agents, onChanged }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await API.get(`/api/support/tickets/${id}`);
      setData(data);
    } catch (err) {
      toast.error(errorOf(err, "Could not open the ticket"));
    }
  }, [id]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const patch = async (body) => {
    setBusy(true);
    try {
      const { data: d } = await API.patch(`/api/support/tickets/${id}`, body);
      setData((cur) => ({ ...cur, ...d }));
      onChanged();
      announce();
    } catch (err) {
      toast.error(errorOf(err, "Could not update"));
    } finally {
      setBusy(false);
    }
  };
  const send = async (payload) => {
    const { data: d } = await API.post(`/api/support/tickets/${id}/messages`, payload);
    setData((cur) => ({ ...cur, ...d }));
    toast.success(payload.internal ? "Note added" : "Reply sent: the customer is emailed");
    onChanged();
    announce();
  };

  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;
  const t = data.ticket;
  return (
    <div className="space-y-4">
      <div data-surface className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-gray-500">{t.reference} · {CATEGORY[t.category] || t.category}</div>
            <h2 className="break-words text-lg font-semibold text-gray-900">{t.subject}</h2>
          </div>
          <StatusBadge status={t.status} />
        </div>
        <StageBar status={t.status} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-medium text-gray-600">
            Stage
            <select className={`${selectCls} w-full`} value={t.status} disabled={busy} onChange={(e) => patch({ status: e.target.value })}>
              {Object.entries(STATUS).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-gray-600">
            Priority
            <select className={`${selectCls} w-full`} value={t.priority} disabled={busy} onChange={(e) => patch({ priority: e.target.value })}>
              {Object.entries(PRIORITY).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-gray-600">
            Handled by
            <select className={`${selectCls} w-full`} value={t.assignedTo?.id || ""} disabled={busy} onChange={(e) => patch({ assignedTo: e.target.value || null })}>
              <option value="">Nobody yet</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-x-6 gap-y-1 text-sm text-gray-700 sm:grid-cols-2">
          <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-gray-400" /><span className="font-medium">{t.customer.name}</span> <a className="truncate text-sky-700 hover:underline" href={`mailto:${t.customer.email}`}>{t.customer.email}</a></div>
          {t.customer.phone && <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-gray-400" />{t.customer.phone}</div>}
          {t.customer.company && <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-gray-400" />{t.customer.company}</div>}
          <div className="flex items-center gap-2"><Package className="h-4 w-4 text-gray-400" />{t.product?.name || "No product"} · {CHANNEL[t.channel] || t.channel}</div>
          <div className="text-xs text-gray-500">Raised {when(t.createdAt)}{t.firstResponseAt ? ` · first reply ${when(t.firstResponseAt)}` : " · not answered yet"}</div>
          {data.otherTickets > 0 && <div className="text-xs text-gray-500">{data.otherTickets} other request{data.otherTickets === 1 ? "" : "s"} from this email</div>}
        </div>
        {t.rating && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm">
            <span className="font-medium text-amber-900">Customer&apos;s rating</span><Stars value={t.rating.score} size="h-4 w-4" />
            {t.rating.comment && <span className="text-amber-900/80">“{t.rating.comment}”</span>}
          </div>
        )}
        {data.customerLicenses?.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-xs font-medium text-gray-600">Their licenses ({data.customerLicenses.length})</summary>
            <ul className="mt-2 space-y-1 text-xs text-gray-600">
              {data.customerLicenses.map((l) => (
                <li key={l.id}>{l.product} · {l.plan} · <span className="font-medium">{l.status}</span> · ends {new Date(l.endDate).toLocaleDateString("en-IN")} · <span className="font-mono">{l.licenseKey}</span></li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div data-surface className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 shadow-xs">
        <Conversation messages={data.messages} load={loadImage} />
      </div>
      <Composer agent onSend={send} placeholder="Reply to the customer (they're emailed, with a link to answer)…" />
    </div>
  );
}

function NewTicketDialog({ open, onClose, products, onCreated }) {
  const empty = { email: "", name: "", phone: "", company: "", productId: "", category: "TECHNICAL_SUPPORT", priority: "normal", subject: "", message: "" };
  const [form, setForm] = useState(empty);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/support/tickets", { ...form, productId: form.productId || undefined, images: files });
      toast.success(`${data.ticket.reference} created; the customer is emailed a link`);
      setForm(empty);
      setFiles([]);
      onCreated(data.ticket.id);
    } catch (err) {
      toast.error(errorOf(err, "Could not create the ticket"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New support ticket</DialogTitle>
          <DialogDescription>For a request that came by phone or email. The customer gets an email with a link to follow it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Customer email<Input type="email" required value={form.email} onChange={set("email")} /></label>
            <label className="space-y-1 text-sm">Name<Input required minLength={2} value={form.name} onChange={set("name")} /></label>
            <label className="space-y-1 text-sm">Phone (optional)<Input value={form.phone} onChange={set("phone")} /></label>
            <label className="space-y-1 text-sm">Company (optional)<Input value={form.company} onChange={set("company")} /></label>
            <label className="space-y-1 text-sm">Product
              <select className={`${selectCls} w-full`} value={form.productId} onChange={set("productId")}>
                <option value="">Not about a product</option>
                {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Type
              <select className={`${selectCls} w-full`} value={form.category} onChange={set("category")}>
                {Object.entries(CATEGORY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Priority
              <select className={`${selectCls} w-full`} value={form.priority} onChange={set("priority")}>
                {Object.entries(PRIORITY).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-sm">Subject<Input required minLength={3} maxLength={200} value={form.subject} onChange={set("subject")} /></label>
          <label className="block space-y-1 text-sm">Details<textarea required rows={4} maxLength={10000} value={form.message} onChange={set("message")} className="w-full rounded-lg border border-gray-200 p-2 text-sm" /></label>
          <ImagePicker files={files} setFiles={setFiles} onError={(m) => toast.error(m)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Create ticket</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- set-up: website and API

const apiOrigin = () => {
  try {
    return new URL(API.defaults.baseURL, window.location.origin).origin;
  } catch {
    return window.location.origin;
  }
};

function CodeBlock({ code }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Copied");
    } catch {
      toast.error("Clipboard not available");
    }
  };
  return (
    <div className="relative">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-gray-900 p-4 pr-24 text-xs text-gray-100">{code}</pre>
      <Button size="sm" variant="secondary" className="absolute right-2 top-2" onClick={copy}><Copy /> Copy</Button>
    </div>
  );
}

function SetupTab({ products }) {
  const origin = apiOrigin();
  const withCode = products.filter((p) => p.productId);
  const [pid, setPid] = useState("");
  const [mode, setMode] = useState("button");
  const code = (withCode.find((p) => p._id === pid) || withCode[0])?.productId || "PRODUCT_CODE";
  const src = `${origin}/api/public/support-widget.js`;
  const snippet = mode === "button" ? `<script src="${src}" data-product="${code}" async></script>` : `<div data-licentic-support="${code}"></div>\n<script src="${src}" async></script>`;
  const api = `# Raise a ticket from inside your product (server side, with your organization's API key)
curl -X POST ${origin}/api/v1/support/tickets \\
  -H "x-api-key: <your API key>" -H "Content-Type: application/json" \\
  -d '{"email":"customer@example.com","name":"Rajesh Kumar","subject":"Sync stops at 80%",
       "message":"Since yesterday...","category":"BUG_REPORT","priority":"high",
       "productCode":"${code}","externalId":"<your ticket id>",
       "images":[{"name":"error.png","data":"data:image/png;base64,iVBOR..."}]}'

# -> 201 { "ticket": { "number": 1042, "status": "OPEN", ... }, "url": "<the customer's page>" }

# The customer's requests, one request with its conversation, a reply, a rating
curl "${origin}/api/v1/support/tickets?email=customer@example.com" -H "x-api-key: <key>"
curl ${origin}/api/v1/support/tickets/1042 -H "x-api-key: <key>"
curl -X POST ${origin}/api/v1/support/tickets/1042/messages -H "x-api-key: <key>" -H "Content-Type: application/json" -d '{"message":"Still failing","images":[...]}'
curl -X POST ${origin}/api/v1/support/tickets/1042/feedback -H "x-api-key: <key>" -H "Content-Type: application/json" -d '{"rating":5,"comment":"Thanks!"}'`;

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div data-surface className="min-w-0 space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-2"><Globe className="mt-0.5 h-5 w-5 text-sky-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">On a product&apos;s website</h2>
            <p className="text-sm text-gray-500">Visitors raise a request (with screenshots) without an account. They get a ticket number and an email link to follow it, reply, and rate the help.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Product
            <select className={`${selectCls} w-full`} value={pid || withCode[0]?._id || ""} onChange={(e) => setPid(e.target.value)}>
              {withCode.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Style
            <select className={`${selectCls} w-full`} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="button">Floating “Help” button on every page</option>
              <option value="inline">Form inside a page (e.g. Support or Contact)</option>
            </select>
          </label>
        </div>
        <CodeBlock code={snippet} />
        <p className="text-xs text-gray-500">Options: <code>data-accent</code>, <code>data-title</code>, <code>data-button-text</code>, <code>data-position</code>, and <code>data-user-name</code> / <code>data-user-email</code> for someone signed in on your site. 10 requests an hour per visitor; bots are dropped.</p>
      </div>
      <div data-surface className="min-w-0 space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-2"><Code2 className="mt-0.5 h-5 w-5 text-sky-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">From inside a product (API)</h2>
            <p className="text-sm text-gray-500">
              Your product&apos;s backend raises and follows tickets with your organization&apos;s API key: <Link to="/api-keys" className="inline-flex items-center gap-1 text-sky-700 hover:underline"><KeyRound className="h-3.5 w-3.5" /> API keys</Link>. Keep the key on your server, never in an app or web page.
            </p>
          </div>
        </div>
        <CodeBlock code={api} />
        <p className="text-xs text-gray-500">Up to 5 images per message (PNG, JPEG, GIF, WebP; 3 MB each). Sending the same <code>externalId</code> again returns the same ticket, so retries are safe.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

export default function SupportDeskPage() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("ticket");
  const [tab, setTab] = useState("tickets");
  const [filter, setFilter] = useState("open");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("");
  const [productId, setProductId] = useState("");
  const [assigned, setAssigned] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [summary, setSummary] = useState(null);
  const [agents, setAgents] = useState([]);
  const [products, setProducts] = useState([]);
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    API.get("/api/support/agents").then(({ data }) => setAgents(data.agents || [])).catch(() => {});
    API.get("/api/product").then(({ data }) => setProducts(data.products || [])).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const qs = useMemo(() => {
    const p = new URLSearchParams({ page: String(page) });
    if (filter) p.set("status", filter);
    if (query) p.set("q", query);
    if (priority) p.set("priority", priority);
    if (productId) p.set("productId", productId);
    if (assigned) p.set("assigned", assigned);
    return p.toString();
  }, [filter, query, priority, productId, assigned, page]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([API.get(`/api/support/tickets?${qs}`), API.get("/api/support/summary")])
      .then(([l, s]) => {
        if (cancelled) return;
        setList(l.data);
        setSummary(s.data);
      })
      .catch((err) => !cancelled && toast.error(errorOf(err, "Could not load tickets")));
    return () => {
      cancelled = true;
    };
  }, [qs, reloadKey]);

  const choose = (id) => setParams(id ? { ticket: id } : {}, { replace: true });
  const refresh = () => setReloadKey((k) => k + 1);
  const resetPage = (fn) => (v) => {
    fn(v);
    setPage(1);
  };
  const countFor = (f) => (!summary ? null : f === "open" ? summary.open : f === "" ? summary.total : summary.counts?.[f]);

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <PageHeader
        icon={Headphones}
        title="Support"
        description="Requests from your products' websites, apps and customers. Reply, set the stage, and see how customers rate the help."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={refresh}><RefreshCw /> Refresh</Button>
            <Button onClick={() => setCreating(true)}><Plus /> New ticket</Button>
          </div>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["Open", summary.open, "new, in progress or waiting"],
            ["Not assigned", summary.unassigned, "open and nobody handling it"],
            ["Resolved / closed", (summary.counts?.RESOLVED || 0) + (summary.counts?.CLOSED || 0), `${summary.total} in all`],
            ["Customer rating", summary.rating ? `${summary.rating.average} ★` : "–", summary.rating ? `from ${summary.rating.count} rating${summary.rating.count === 1 ? "" : "s"}` : "no ratings yet"],
          ].map(([l, v, hint]) => (
            <div key={l} data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-gray-500">{l}</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">{v}</div>
              <div className="text-xs text-gray-500">{hint}</div>
            </div>
          ))}
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="tickets">Tickets</TabsTrigger>
          <TabsTrigger value="setup">Website & API</TabsTrigger>
        </TabsList>

        <TabsContent value="tickets" className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Stage">
            {FILTERS.map(([v, l]) => (
              <button
                key={v || "all"}
                type="button"
                onClick={() => resetPage(setFilter)(v)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${filter === v ? "border-sky-600 bg-sky-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
                aria-pressed={filter === v}
              >
                {l}{countFor(v) != null ? ` · ${countFor(v)}` : ""}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[14rem] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input className="h-9 pl-9" placeholder="Search #number, subject, name, email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search tickets" />
            </div>
            <select className={selectCls} value={priority} onChange={(e) => resetPage(setPriority)(e.target.value)} aria-label="Priority">
              <option value="">Any priority</option>
              {Object.entries(PRIORITY).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className={selectCls} value={productId} onChange={(e) => resetPage(setProductId)(e.target.value)} aria-label="Product">
              <option value="">All products</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
            <select className={selectCls} value={assigned} onChange={(e) => resetPage(setAssigned)(e.target.value)} aria-label="Handled by">
              <option value="">Anyone</option>
              <option value="me">Mine</option>
              <option value="none">Not assigned</option>
            </select>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            <div data-surface className="min-w-0 rounded-xl border border-gray-200 bg-white shadow-xs">
              {!list ? (
                <div className="flex justify-center py-14"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
              ) : !list.tickets.length ? (
                <div className="space-y-2 px-6 py-14 text-center text-sm text-gray-500">
                  <Inbox className="mx-auto h-8 w-8 text-gray-300" />
                  <p>{summary?.total ? "Nothing matches these filters." : "No tickets yet. Add the support form to a product's website (Website & API tab)."}</p>
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {list.tickets.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => choose(t.id)} className={`block w-full px-4 py-3 text-left hover:bg-gray-50 ${selected === t.id ? "bg-sky-50" : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-500">{t.reference}</span>
                          <StatusBadge status={t.status} />
                        </div>
                        <div className="mt-0.5 truncate text-sm font-medium text-gray-900">{t.subject}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                          <span className="truncate">{t.customer.name}</span>
                          {t.product?.name && <span>· {t.product.name}</span>}
                          <span className={PRIORITY[t.priority]?.[1]}>· {PRIORITY[t.priority]?.[0]}</span>
                          {t.assignedTo && <span>· {t.assignedTo.name}</span>}
                          {t.rating && <span>· {t.rating.score}★</span>}
                        </div>
                        <div className="mt-0.5 text-[11px] text-gray-400">{when(t.lastMessageAt)}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {list?.pages > 1 && (
                <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-xs text-gray-600">
                  <span>Page {list.page} of {list.pages}</span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={page >= list.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </div>
            <div className="min-w-0">
              {selected ? (
                <TicketView key={selected} id={selected} agents={agents} onChanged={refresh} />
              ) : (
                <div className="flex h-full min-h-[16rem] items-center justify-center rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">Choose a ticket to read and answer it</div>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="setup" className="mt-4">
          <SetupTab products={products} />
        </TabsContent>
      </Tabs>

      <NewTicketDialog open={creating} onClose={() => setCreating(false)} products={products} onCreated={(id) => { setCreating(false); refresh(); choose(id); }} />
    </div>
  );
}
