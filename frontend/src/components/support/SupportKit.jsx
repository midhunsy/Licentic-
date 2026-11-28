// Shared pieces of the help desk: badges, the conversation, the reply box and the rating
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Send, Star, X, Lock, Download, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { STATUS, CUSTOMER_STATUS, STAGE_ORDER, when } from "@/lib/support";
import { shrinkImage } from "@/lib/shrinkImage";

export function StatusBadge({ status, customer = false }) {
  const [label, tone] = (customer ? CUSTOMER_STATUS : STATUS)[status] || [status, "bg-gray-100 text-gray-600 border-gray-200"];
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

/** Where the ticket is: the five stages, the current one highlighted. */
export function StageBar({ status, customer = false }) {
  const at = STAGE_ORDER.indexOf(status);
  return (
    <ol className="flex flex-wrap items-center gap-1 text-[11px]" aria-label="Stage">
      {STAGE_ORDER.map((s, i) => (
        <li key={s} className="flex items-center gap-1">
          <span className={`rounded-full px-2 py-0.5 ${i === at ? "bg-sky-600 text-white font-semibold" : i < at ? "bg-sky-100 text-sky-800" : "bg-gray-100 text-gray-500"}`}>
            {(customer ? CUSTOMER_STATUS : STATUS)[s][0]}
          </span>
          {i < STAGE_ORDER.length - 1 && <span className="text-gray-300">›</span>}
        </li>
      ))}
    </ol>
  );
}

export function Stars({ value, onChange, size = "h-6 w-6", label = "Rating" }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1" role={onChange ? "radiogroup" : "img"} aria-label={onChange ? label : `${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (hover || value) >= n;
        const star = <Star className={`${size} ${on ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => onChange(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} className="rounded focus-visible:outline-2 focus-visible:outline-sky-500">
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- images in the conversation

/** An attached image; `load(id)` resolves to an object URL (signed-in requests) or a plain URL. */
function Attachment({ att, load, onOpen }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let created = null;
    Promise.resolve(load(att.id))
      .then((u) => {
        if (cancelled) return;
        if (u?.startsWith("blob:")) created = u;
        setUrl(u);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [att.id, load]);
  if (failed) return <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed text-gray-400" title={att.name}><ImageOff className="h-5 w-5" /></div>;
  if (!url) return <div className="flex h-20 w-20 items-center justify-center rounded-lg border bg-gray-50"><Loader2 className="h-4 w-4 animate-spin text-gray-400" /></div>;
  return (
    <button type="button" onClick={() => onOpen({ ...att, url })} className="h-20 w-20 overflow-hidden rounded-lg border bg-white hover:ring-2 hover:ring-sky-400" aria-label={`Open ${att.name}`} title={att.name}>
      <img src={url} alt={att.name} className="h-full w-full object-cover" />
    </button>
  );
}

export function Conversation({ messages, load, customer = false }) {
  const [open, setOpen] = useState(null);
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages?.length]);
  return (
    <>
      <ol className="space-y-3">
        {(messages || []).map((m) => {
          const fromCustomer = m.from === "customer";
          const mine = customer ? fromCustomer : !fromCustomer;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl border px-4 py-3 text-sm ${
                  m.internal ? "border-amber-200 bg-amber-50" : mine ? "border-sky-200 bg-sky-50" : "border-gray-200 bg-white"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span className="font-semibold text-gray-700">{m.name || (fromCustomer ? "Customer" : "Support")}</span>
                  {m.internal && <span className="inline-flex items-center gap-1 font-medium text-amber-800"><Lock className="h-3 w-3" /> Internal note (the customer doesn&apos;t see it)</span>}
                  <span>{when(m.at)}</span>
                </div>
                {m.body && <p className="whitespace-pre-wrap break-words text-gray-900">{m.body}</p>}
                {m.attachments?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.attachments.map((a) => <Attachment key={a.id} att={a} load={load} onOpen={setOpen} />)}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={end} />
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="sm:max-w-4xl">
          <DialogTitle className="truncate pr-8">{open?.name}</DialogTitle>
          <DialogDescription className="sr-only">Image attached to the request</DialogDescription>
          {open && (
            <div className="space-y-3">
              <img src={open.url} alt={open.name} className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain" />
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm"><a href={open.url} download={open.name}><Download /> Download</a></Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------- reply box

const MAX_FILES = 5;
const MAX_ORIGINAL = 25 * 1024 * 1024; // a phone photo before it's shrunk

/** Screenshots to send: up to 5 images, shrunk in the browser (phone photos are large), as data URLs. */
export function ImagePicker({ files, setFiles, onError, disabled }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (list) => {
    const chosen = Array.from(list || []);
    const room = MAX_FILES - files.length;
    if (chosen.length > room) onError?.(`Up to ${MAX_FILES} images per message`);
    const ok = chosen.slice(0, room).filter((f) => {
      if (!/^image\//.test(f.type)) return onError?.(`${f.name} isn't an image`), false;
      if (f.size > MAX_ORIGINAL) return onError?.(`${f.name} is too large`), false;
      return true;
    });
    setBusy(true);
    try {
      const read = await Promise.all(ok.map((f) => shrinkImage(f)));
      setFiles((cur) => [...cur, ...read]);
    } catch (e) {
      onError?.(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {files.map((f, i) => (
        <div key={`${f.name}-${i}`} className="relative h-14 w-14 overflow-hidden rounded-lg border">
          <img src={f.data} alt={f.name} className="h-full w-full object-cover" />
          <button type="button" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label={`Remove ${f.name}`}>
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
      {files.length < MAX_FILES && (
        <>
          <Button type="button" variant="outline" size="sm" disabled={disabled || busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Add screenshots</Button>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              pick(e.target.files);
              e.target.value = "";
            }}
          />
        </>
      )}
      <span className="text-xs text-gray-400">Up to 5 images</span>
    </div>
  );
}

/**
 * The reply box. onSend({ message, images, internal, status }) returns a promise.
 * agent: shows "internal note" and "set stage on send".
 */
export function Composer({ onSend, agent = false, disabled = false, placeholder = "Write a reply…", closedNote }) {
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState([]);
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (closedNote) return <p className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">{closedNote}</p>;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!message.trim() && !files.length) return setError("Write a message or add a screenshot");
    setBusy(true);
    try {
      await onSend({ message: message.trim(), images: files, internal, status: status || undefined });
      setMessage("");
      setFiles([]);
      setStatus("");
      setInternal(false);
    } catch (err) {
      setError(err.response?.status === 413 ? "The screenshots are too large to send: try fewer at a time" : err.response?.data?.message || err.message || "Couldn't send");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`space-y-2 rounded-xl border p-3 ${internal ? "border-amber-300 bg-amber-50/50" : "border-gray-200 bg-white"}`}>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={4}
        maxLength={10000}
        placeholder={internal ? "Internal note for your team (the customer won't see it)…" : placeholder}
        className="w-full resize-y rounded-lg border border-gray-200 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        aria-label={internal ? "Internal note" : "Reply"}
        disabled={disabled || busy}
      />
      <ImagePicker files={files} setFiles={setFiles} onError={setError} disabled={disabled || busy} />
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {agent ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note</label>
            {!internal && (
              <label className="inline-flex items-center gap-2 text-gray-600">
                then
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded-md border border-gray-200 bg-white px-1 text-sm" aria-label="Stage after sending">
                  <option value="">wait for the customer</option>
                  <option value="IN_PROGRESS">keep in progress</option>
                  <option value="RESOLVED">mark resolved</option>
                  <option value="CLOSED">close</option>
                </select>
              </label>
            )}
          </div>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={disabled || busy}>{busy ? <Loader2 className="animate-spin" /> : <Send />} {internal ? "Add note" : "Send"}</Button>
      </div>
    </form>
  );
}

/** The customer's rating, once the request is resolved. */
export function RateBox({ ticket, onRate }) {
  const [score, setScore] = useState(ticket.rating?.score || 0);
  const [comment, setComment] = useState(ticket.rating?.comment || "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(!!ticket.rating);
  if (!ticket.canRate) return null;
  if (done && ticket.rating) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
        <div className="flex items-center gap-3"><span className="font-semibold text-emerald-900">Thanks for your feedback</span><Stars value={ticket.rating.score} size="h-4 w-4" /></div>
        {ticket.rating.comment && <p className="mt-1 text-emerald-900/80">“{ticket.rating.comment}”</p>}
        <button type="button" className="mt-2 text-xs text-emerald-800 underline" onClick={() => setDone(false)}>Change it</button>
      </div>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!score) return;
        setBusy(true);
        try {
          await onRate({ rating: score, comment });
          setDone(true);
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-4"
    >
      <div className="text-sm font-semibold text-gray-900">How did we do?</div>
      <Stars value={score} onChange={setScore} label="Rate the help" />
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={2000} placeholder="Anything we could do better? (optional)" className="w-full rounded-lg border border-gray-200 bg-white p-2 text-sm" aria-label="Feedback" />
      <Button type="submit" size="sm" disabled={!score || busy}>{busy && <Loader2 className="animate-spin" />} Send feedback</Button>
    </form>
  );
}
