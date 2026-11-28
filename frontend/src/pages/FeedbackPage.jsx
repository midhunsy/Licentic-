import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  MessageSquareText, Star, Download, RefreshCw, Loader2, Copy, Globe, Smartphone, StickyNote, ExternalLink, Inbox, Search, Code2, CheckCheck,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchSelect from "@/components/ui/search-select";
import { PageHeader } from "@/components/dashboard/kit";
import { useProductFilter } from "@/context/ProductFilterContext";
import FeedbackImages from "@/components/feedback/FeedbackImages";
import ImageStorageSettings from "@/components/feedback/ImageStorageSettings";

const TYPES = { idea: "Idea", problem: "Problem", praise: "Praise", question: "Question", other: "Other" };
const TYPE_TONE = {
  idea: "bg-violet-50 text-violet-700",
  problem: "bg-red-50 text-red-700",
  praise: "bg-emerald-50 text-emerald-700",
  question: "bg-sky-50 text-sky-700",
  other: "bg-gray-100 text-gray-600",
};
const STATUSES = [["new", "New"], ["reviewed", "Reviewed"], ["planned", "Planned"], ["done", "Done"], ["archived", "Archived"]];
const selectCls = "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";
// Tells the sidebar badge to refresh after feedback is read, re-filed or archived
const FEEDBACK_CHANGED = "licentic:feedback-changed";
const announceChange = () => window.dispatchEvent(new Event(FEEDBACK_CHANGED));
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// The API's own address: the widget script is served from there
const apiOrigin = () => {
  try {
    return new URL(API.defaults.baseURL, window.location.origin).origin;
  } catch {
    return window.location.origin;
  }
};

function Stars({ value, size = "h-4 w-4" }) {
  if (!value) return <span className="text-xs text-gray-400">No rating</span>;
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= value ? "fill-amber-400 text-amber-400" : "text-gray-200"}`} />
      ))}
    </span>
  );
}

function Tile({ label, value, hint }) {
  return (
    <div data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

function FeedbackItem({ f, onChange }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(f.note || "");
  const [busy, setBusy] = useState(false);

  const save = async (patch) => {
    setBusy(true);
    try {
      const { data } = await API.patch(`/api/feedback/${f.id}`, patch);
      onChange(data.feedback);
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {f.status === "new" && <span className="h-2 w-2 rounded-full bg-sky-500" title="New" />}
            <Stars value={f.rating} />
            <span className={`rounded-full px-2 py-0.5 font-medium ${TYPE_TONE[f.category] || TYPE_TONE.other}`}>{TYPES[f.category] || "Other"}</span>
            <span className="font-semibold text-gray-700">{f.product?.name || "Removed product"}</span>
            <span className="inline-flex items-center gap-1 text-gray-500">
              {f.source === "app" ? <Smartphone className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
              {f.source === "app" ? "In the app" : "Website"}
            </span>
            <span className="text-gray-400">{when(f.createdAt)}</span>
          </div>
          {f.message ? <p className="whitespace-pre-wrap break-words text-sm text-gray-900">{f.message}</p> : !f.images?.length && <p className="text-sm italic text-gray-400">Rating only</p>}
          <FeedbackImages feedbackId={f.id} images={f.images} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
            <span>{f.name || "Anonymous"}{f.email && <> · <a className="text-sky-700 hover:underline" href={`mailto:${f.email}`}>{f.email}</a></>}</span>
            {f.customer && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">Customer: {f.customer.name}</span>}
            {f.pageUrl && (
              <a className="inline-flex max-w-[16rem] items-center gap-1 truncate text-gray-500 hover:text-sky-700" href={f.pageUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3 w-3 shrink-0" /> {f.pageUrl.replace(/^https?:\/\//, "")}
              </a>
            )}
          </div>
          {editing ? (
            <div className="space-y-2">
              <textarea
                className="w-full rounded-lg border border-gray-200 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Internal note (the sender never sees it)"
                aria-label="Internal note"
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={async () => (await save({ note })) && setEditing(false)}>Save note</Button>
                <Button size="sm" variant="outline" onClick={() => { setNote(f.note || ""); setEditing(false); }}>Cancel</Button>
              </div>
            </div>
          ) : f.note ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <StickyNote className="mr-1 inline h-3.5 w-3.5 -mt-0.5" />{f.note}
              {f.handledBy && <span className="text-amber-700"> · {f.handledBy.name}</span>}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <select className={selectCls} value={f.status} disabled={busy} onChange={(e) => save({ status: e.target.value })} aria-label="Status">
            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {!editing && <Button variant="outline" size="sm" onClick={() => setEditing(true)}><StickyNote /> {f.note ? "Edit note" : "Note"}</Button>}
        </div>
      </div>
    </li>
  );
}

function Responses({ products }) {
  const { selectedProduct } = useProductFilter();
  const [filters, setFiltersRaw] = useState({ productId: selectedProduct?._id || "", rating: "", category: "", status: "", q: "" });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  // A filter change goes back to the first page in the same render, so the list loads once
  // (an unchanged filter keeps the same object, so nothing reloads)
  const setFilters = useCallback((update) => {
    setFiltersRaw((f) => {
      const next = typeof update === "function" ? update(f) : update;
      return Object.keys(next).every((k) => next[k] === f[k]) ? f : next;
    });
    setPage(1);
  }, []);

  useEffect(() => setFilters((f) => ({ ...f, productId: selectedProduct?._id || "" })), [selectedProduct?._id, setFilters]);
  // Search after typing stops
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => ({ ...f, q: query })), 350);
    return () => clearTimeout(t);
  }, [query, setFilters]);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => v && p.set(k, v));
    return p;
  }, [filters]);

  const loadSummary = useCallback(async () => {
    const s = await API.get(`/api/feedback/summary${filters.productId ? `?productId=${filters.productId}` : ""}`);
    setSummary(s.data);
  }, [filters.productId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const pageParams = new URLSearchParams(params);
      pageParams.set("page", page);
      const [l] = await Promise.all([API.get(`/api/feedback?${pageParams}`), loadSummary()]);
      setList(l.data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load feedback");
    } finally {
      setLoading(false);
    }
  }, [params, page, loadSummary]);
  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = async () => {
    try {
      const res = await API.get(`/api/feedback/export?${params}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `feedback-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Could not export");
    }
  };

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const maxRating = Math.max(1, ...(summary?.ratings || []).map((r) => r.count));
  // After a change: the item leaves the list when it no longer matches the status filter, and
  // the totals and the sidebar badge follow
  const stillShown = (item) => (filters.status === "all" ? true : filters.status ? item.status === filters.status : item.status !== "archived");
  const replace = (item) => {
    const keep = stillShown(item);
    setList((l) => ({
      ...l,
      feedback: keep ? l.feedback.map((x) => (x.id === item.id ? item : x)) : l.feedback.filter((x) => x.id !== item.id),
      total: keep ? l.total : Math.max(0, l.total - 1),
    }));
    loadSummary().catch(() => {});
    announceChange();
  };

  const markAllReviewed = async () => {
    setMarking(true);
    try {
      const { data } = await API.post("/api/feedback/mark-reviewed", { productId: filters.productId || undefined });
      toast.success(data.updated ? `Marked ${data.updated} as reviewed` : "Nothing new to mark");
      announceChange();
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update");
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Responses" value={summary?.total ?? "–"} />
        <Tile
          label="Average rating"
          value={summary?.averageRating != null ? <span className="inline-flex items-center gap-1.5">{summary.averageRating}<Star className="h-5 w-5 fill-amber-400 text-amber-400" /></span> : "–"}
          hint={summary ? `from ${summary.rated} rating${summary.rated === 1 ? "" : "s"}` : null}
        />
        <Tile label="New, not yet read" value={summary?.new ?? "–"} />
        <Tile label="Last 30 days" value={summary?.last30Days ?? "–"} />
      </div>

      {summary?.total > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-gray-900">Ratings</h2>
            <ul className="mt-3 space-y-1.5">
              {summary.ratings.map((r) => (
                <li key={r.rating}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-md px-1 py-0.5 text-left text-xs hover:bg-gray-50"
                    onClick={() => setFilters((f) => ({ ...f, rating: f.rating === String(r.rating) ? "" : String(r.rating) }))}
                    aria-pressed={filters.rating === String(r.rating)}
                  >
                    <span className="w-10 shrink-0 font-medium text-gray-700">{r.rating} ★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(r.count / maxRating) * 100}%` }} />
                    </span>
                    <span className="w-8 shrink-0 text-right tabular-nums text-gray-500">{r.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-gray-900">By product</h2>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="py-1.5 font-medium">Product</th>
                  <th className="py-1.5 text-right font-medium">Responses</th>
                  <th className="py-1.5 text-right font-medium">Average</th>
                  <th className="py-1.5 text-right font-medium">New</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {summary.products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5">
                      <button type="button" className="font-medium text-gray-900 hover:text-sky-700" onClick={() => setFilters((f) => ({ ...f, productId: f.productId === p.id ? "" : p.id }))}>
                        {p.name}
                      </button>
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{p.count}</td>
                    <td className="py-1.5 text-right tabular-nums">{p.averageRating != null ? `${p.averageRating} ★` : "–"}</td>
                    <td className="py-1.5 text-right tabular-nums">{p.new}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3">
          <SearchSelect
            aria-label="Product"
            className="w-56"
            value={filters.productId}
            onChange={(v) => setFilters((f) => ({ ...f, productId: v }))}
            options={products.map((p) => ({ value: p._id, label: p.name }))}
            placeholder="All products"
            searchPlaceholder="Search products…"
            clearable
          />
          <select className={selectCls} value={filters.rating} onChange={set("rating")} aria-label="Rating">
            <option value="">Any rating</option>
            {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} star{r === 1 ? "" : "s"}</option>)}
            <option value="none">No rating</option>
          </select>
          <select className={selectCls} value={filters.category} onChange={set("category")} aria-label="Type">
            <option value="">Any type</option>
            {Object.entries(TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className={selectCls} value={filters.status} onChange={set("status")} aria-label="Status">
            <option value="">Open (not archived)</option>
            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            <option value="all">Everything</option>
          </select>
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input className="h-10 pl-9" placeholder="Search messages, names, emails…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search" />
          </div>
          {summary?.new > 0 && (
            <Button variant="outline" onClick={markAllReviewed} disabled={marking}>
              {marking ? <Loader2 className="animate-spin" /> : <CheckCheck />} Mark {summary.new} new as reviewed
            </Button>
          )}
          <Button variant="outline" onClick={exportCsv}><Download /> CSV</Button>
        </div>

        {!list && loading ? (
          <div className="flex justify-center py-14"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : !list?.feedback?.length ? (
          <div className="space-y-2 px-6 py-14 text-center text-sm text-gray-500">
            <Inbox className="mx-auto h-8 w-8 text-gray-300" />
            <p className="font-medium text-gray-700">{summary?.total ? "Nothing matches these filters." : "No feedback yet."}</p>
            {!summary?.total && <p>Add the feedback form to a product&apos;s website (see the &ldquo;Add to a website&rdquo; tab) and responses appear here.</p>}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {list.feedback.map((f) => <FeedbackItem key={f.id} f={f} onChange={replace} />)}
          </ul>
        )}

        {list?.pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm text-gray-600">
            <span>Page {list.page} of {list.pages} · {list.total} responses</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= list.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const escapeAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Loads the public widget into the dashboard once, for the preview
let widgetLoading = null;
const loadWidget = (origin) => {
  if (window.LicenticFeedback) return Promise.resolve(window.LicenticFeedback);
  widgetLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${origin}/api/public/feedback-widget.js`;
    s.async = true;
    s.onload = () => resolve(window.LicenticFeedback);
    s.onerror = () => {
      widgetLoading = null;
      reject(new Error("Could not load the feedback widget"));
    };
    document.body.appendChild(s);
  });
  return widgetLoading;
};

function Embed({ products }) {
  const origin = apiOrigin();
  const withCode = products.filter((p) => p.productId);
  const [productId, setProductId] = useState("");
  const [mode, setMode] = useState("button");
  const [accent, setAccent] = useState("#0EA5E9");
  const [email, setEmail] = useState("optional");
  const previewRef = useRef(null);
  const product = withCode.find((p) => p._id === productId) || withCode[0];
  const code = product?.productId || "";

  const attrs = [];
  if (accent.toLowerCase() !== "#0ea5e9") attrs.push(`data-accent="${escapeAttr(accent)}"`);
  if (email !== "optional") attrs.push(`data-email="${email}"`);
  const src = `${origin}/api/public/feedback-widget.js`;
  const snippet = !code
    ? ""
    : mode === "button"
      ? `<script src="${src}" data-product="${escapeAttr(code)}"${attrs.length ? " " + attrs.join(" ") : ""} async></script>`
      : `<div data-licentic-feedback="${escapeAttr(code)}"${attrs.length ? " " + attrs.join(" ") : ""}></div>\n<script src="${src}" async></script>`;
  const appExample = `curl -X POST ${origin}/api/v1/feedback \\
  -H "x-api-key: <your organization API key>" \\
  -H "Content-Type: application/json" \\
  -d '{"licenseKey":"<the customer's license key>","rating":5,"category":"idea","message":"…"}'`;

  // Preview: the inline form with the chosen options
  useEffect(() => {
    const el = previewRef.current;
    if (!el || !code) return;
    el.innerHTML = "";
    const box = document.createElement("div");
    box.setAttribute("data-licentic-feedback", code);
    box.setAttribute("data-accent", accent);
    box.setAttribute("data-email", email);
    el.appendChild(box);
    loadWidget(origin).then((w) => w?.mount(box)).catch(() => (el.textContent = "Preview unavailable"));
  }, [code, accent, email, origin]);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Clipboard not available");
    }
  };

  if (!withCode.length) {
    return <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Add a product first: each product gets a code on the Products page, and the form uses it.</p>;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="min-w-0 space-y-5">
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Add the form to a product&apos;s website</h2>
            <p className="text-sm text-gray-500">Paste this once into the website (before &lt;/body&gt;). Feedback sent with it appears under Responses, filed under the product. No API key is needed or exposed.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Product</span>
              <SearchSelect value={product?._id} onChange={setProductId} options={withCode.map((p) => ({ value: p._id, label: p.name, badge: p.productId }))} searchPlaceholder="Search products…" aria-label="Product" />
            </label>
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Style</span>
              <select className={`${selectCls} w-full`} value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="button">Floating “Feedback” button on every page</option>
                <option value="inline">Form inside a page (e.g. a Contact page)</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Email field</span>
              <select className={`${selectCls} w-full`} value={email} onChange={(e) => setEmail(e.target.value)}>
                <option value="optional">Optional</option>
                <option value="required">Required (so you can reply)</option>
                <option value="hidden">Don&apos;t ask</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Colour</span>
              <span className="flex items-center gap-2">
                <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-gray-200" aria-label="Colour" />
                <Input value={accent} onChange={(e) => setAccent(e.target.value)} className="h-10 font-mono" maxLength={7} />
              </span>
            </label>
          </div>
          <div className="relative">
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-gray-900 p-4 pr-24 text-xs text-gray-100">{snippet}</pre>
            <Button size="sm" variant="secondary" className="absolute right-2 top-2" onClick={() => copy(snippet)}><Copy /> Copy</Button>
          </div>
          <p className="text-xs text-gray-500">
            The website must be able to reach <span className="font-mono">{origin}</span>. Visitors can send 20 messages an hour each; obvious spam is dropped.
          </p>
        </div>

        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-start gap-2">
            <Code2 className="mt-0.5 h-5 w-5 text-sky-600" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">From inside the software</h2>
              <p className="text-sm text-gray-500">
                A product can send feedback from its own screens with the organization&apos;s API key (from the product&apos;s server, never from a web page). With the customer&apos;s license key it is filed under that customer.
              </p>
            </div>
          </div>
          <div className="relative">
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-gray-900 p-4 pr-24 text-xs text-gray-100">{appExample}</pre>
            <Button size="sm" variant="secondary" className="absolute right-2 top-2" onClick={() => copy(appExample)}><Copy /> Copy</Button>
          </div>
        </div>
      </div>

      <div className="min-w-0 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-5">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Preview</div>
        <div ref={previewRef} />
        <p className="mt-3 text-xs text-gray-500">Sending from the preview creates real feedback.</p>
      </div>
    </div>
  );
}

export default function FeedbackPage() {
  const [products, setProducts] = useState([]);
  const [tab, setTab] = useState("responses");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    API.get("/api/product")
      .then(({ data }) => setProducts(data.products || []))
      .catch(() => toast.error("Could not load products"));
  }, []);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader
        icon={MessageSquareText}
        title="Feedback"
        description="What people say about each product, from the products' websites and from inside the software."
        actions={tab === "responses" && <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}><RefreshCw /> Refresh</Button>}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="responses">Responses</TabsTrigger>
          <TabsTrigger value="embed">Add to a website</TabsTrigger>
          <TabsTrigger value="storage">Image storage</TabsTrigger>
        </TabsList>
        <TabsContent value="responses" className="mt-4">
          <Responses key={reloadKey} products={products} />
        </TabsContent>
        <TabsContent value="embed" className="mt-4">
          <Embed products={products} />
        </TabsContent>
        <TabsContent value="storage" className="mt-4">
          <ImageStorageSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
