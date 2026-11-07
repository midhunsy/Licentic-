import { useState } from "react";
import { toast } from "react-toastify";
import { Copy, Check, MailCheck, MailWarning } from "lucide-react";

// After adding someone: their invitation was emailed, and here's the link in case it doesn't arrive
export default function InviteLinkNotice({ invite, email }) {
  const [copied, setCopied] = useState(false);
  if (!invite) return null;
  const until = new Date(invite.expiresAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
    } catch {
      toast.error("Copy failed; select the link and copy it");
    }
  };
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm space-y-2">
      <p className="flex items-start gap-2 text-sky-900">
        {invite.emailed ? <MailCheck className="h-4 w-4 mt-0.5 shrink-0" /> : <MailWarning className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />}
        <span>
          {invite.emailed ? <>An invitation was emailed to <b>{email}</b>.</> : <>The invitation email to <b>{email}</b> couldn't be sent.</>} They choose their own
          password with it; nobody else ever sees it. The link works once, until {until}.
        </span>
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 rounded-lg bg-white border px-2 py-1.5 text-xs break-all">{invite.url}</code>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-1.5 text-xs hover:bg-slate-50">
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <p className="text-xs text-sky-800/80">Share the link only with them, if the email doesn't arrive.</p>
    </div>
  );
}
