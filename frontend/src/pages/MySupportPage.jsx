// /support for customers: their requests, each one's conversation, and raising a new one
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Headphones, Plus, Loader2, Inbox, ArrowLeft } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/dashboard/kit";
import CustomerTicket from "@/components/support/CustomerTicket";
import { StatusBadge, ImagePicker } from "@/components/support/SupportKit";
import { CATEGORY, when } from "@/lib/support";

const selectCls = "h-10 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900";
const loadImage = async (id) => {
  const res = await API.get(`/api/support/attachments/${id}`, { responseType: "blob" });
  return URL.createObjectURL(res.data);
};

function NewRequest({ onCreated, onCancel }) {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ productId: "", category: "TECHNICAL_SUPPORT", subject: "", message: "" });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The products they hold a license for
    API.get("/api/license/own-licenses")
      .then(({ data }) => {
        const seen = new Map();
        for (const l of data.licenses || []) if (l.productId?._id) seen.set(l.productId._id, l.productId.name);
        setProducts([...seen].map(([id, name]) => ({ id, name })));
      })
      .catch(() => {});
  }, []);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/support/tickets", { ...form, productId: form.productId || undefined, images: files });
      toast.success(`Request ${data.ticket.reference} sent. We'll reply here and by email.`);
      onCreated(data.ticket.id);
    } catch (err) {
      toast.error(err.response?.status === 413 ? "The screenshots are too large to send: try fewer at a time" : err.response?.data?.message || "Could not send your request");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} data-surface className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
      <h2 className="text-base font-semibold text-gray-900">New request</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Product
          <select className={selectCls} value={form.productId} onChange={set("productId")}>
            <option value="">{products.length ? "Choose…" : "General question"}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">What is it about?
          <select className={selectCls} value={form.category} onChange={set("category")}>
            {["TECHNICAL_SUPPORT", "BUG_REPORT", "BILLING_QUESTION", "FEATURE_REQUEST", "OTHER"].map((v) => <option key={v} value={v}>{CATEGORY[v]}</option>)}
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-sm">Subject<Input required minLength={3} maxLength={200} value={form.subject} onChange={set("subject")} placeholder="In a few words" /></label>
      <label className="block space-y-1 text-sm">Details<textarea rows={5} maxLength={10000} value={form.message} onChange={set("message")} placeholder="What happened? What did you expect?" className="w-full rounded-lg border border-gray-200 p-2 text-sm" /></label>
      <ImagePicker files={files} setFiles={setFiles} onError={(m) => toast.error(m)} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Send request</Button>
      </div>
    </form>
  );
}

function MyTicket({ id, onChanged }) {
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    let cancelled = false;
    API.get(`/api/support/tickets/${id}`)
      .then(({ data }) => !cancelled && setDetail(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not open the request"));
    return () => {
      cancelled = true;
    };
  }, [id]);
  if (!detail) return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;
  return (
    <CustomerTicket
      data={detail}
      loadImage={loadImage}
      onReply={async (payload) => {
        const { data } = await API.post(`/api/support/tickets/${id}/messages`, { message: payload.message, images: payload.images });
        setDetail(data);
        onChanged();
        toast.success("Sent: the support team has your message");
      }}
      onRate={async (payload) => {
        try {
          const { data } = await API.post(`/api/support/tickets/${id}/feedback`, payload);
          setDetail((cur) => ({ ...cur, ticket: data.ticket }));
          toast.success("Thanks for your feedback");
        } catch (err) {
          toast.error(err.response?.data?.message || "Could not save your rating");
          throw err;
        }
      }}
    />
  );
}

export default function MySupportPage() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("ticket");
  const [list, setList] = useState(null);
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    API.get("/api/support/tickets?limit=100")
      .then(({ data }) => setList(data.tickets || []))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load your requests"));
  }, [reloadKey]);

  const open = (id) => {
    setCreating(false);
    setParams(id ? { ticket: id } : {}, { replace: true });
  };

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <PageHeader
        icon={Headphones}
        title="Support"
        description="Your requests to our support team: follow each one, reply, add screenshots and rate the help."
        actions={!creating && <Button onClick={() => { setParams({}, { replace: true }); setCreating(true); }}><Plus /> New request</Button>}
      />
      {creating ? (
        <NewRequest onCancel={() => setCreating(false)} onCreated={(id) => { setReloadKey((k) => k + 1); open(id); }} />
      ) : selected ? (
        <div className="space-y-3">
          <Button variant="ghost" size="sm" onClick={() => open(null)}><ArrowLeft /> All requests</Button>
          <MyTicket key={selected} id={selected} onChanged={() => setReloadKey((k) => k + 1)} />
        </div>
      ) : !list ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
      ) : !list.length ? (
        <div className="space-y-2 rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center text-sm text-gray-500">
          <Inbox className="mx-auto h-8 w-8 text-gray-300" />
          <p>No requests yet. Need help? Raise a new request and we&apos;ll reply here and by email.</p>
        </div>
      ) : (
        <ul data-surface className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-xs">
          {list.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => open(t.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-gray-50">
                <span className="text-xs font-semibold text-gray-500">{t.reference}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{t.subject}</span>
                {t.product?.name && <span className="text-xs text-gray-500">{t.product.name}</span>}
                <span className="text-xs text-gray-400">{when(t.lastMessageAt)}</span>
                <StatusBadge status={t.status} customer />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
