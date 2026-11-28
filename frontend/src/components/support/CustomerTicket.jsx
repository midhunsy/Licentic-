// One request as the customer sees it: stage, conversation, reply box and rating
import { StageBar, StatusBadge, Conversation, Composer, RateBox } from "./SupportKit";
import { CATEGORY, when } from "@/lib/support";

export default function CustomerTicket({ data, loadImage, onReply, onRate }) {
  const t = data.ticket;
  const closed = t.status === "CLOSED";
  return (
    <div className="space-y-4">
      <div data-surface className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-gray-500">Request {t.reference}{t.product?.name ? ` · ${t.product.name}` : ""} · {CATEGORY[t.category] || t.category}</div>
            <h1 className="break-words text-lg font-semibold text-gray-900">{t.subject}</h1>
            <div className="text-xs text-gray-500">Raised {when(t.createdAt)}</div>
          </div>
          <StatusBadge status={t.status} customer />
        </div>
        <StageBar status={t.status} customer />
        {t.status === "WAITING_ON_CUSTOMER" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Our team is waiting for your reply below.</p>}
        {t.status === "RESOLVED" && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">We&apos;ve marked this resolved. Still not sorted? Reply below and it reopens.</p>}
      </div>
      <RateBox key={t.rating?.at || "unrated"} ticket={t} onRate={onRate} />
      <div data-surface className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 shadow-xs">
        <Conversation messages={data.messages} load={loadImage} customer />
      </div>
      <Composer
        onSend={onReply}
        placeholder="Add details or reply to the support team…"
        closedNote={closed ? "This request is closed. If you still need help, please raise a new request." : null}
      />
    </div>
  );
}
