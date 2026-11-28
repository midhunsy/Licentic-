// /support/t/:token — a customer's private page for one request (no account needed)
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Loader2, LinkIcon, Headphones } from "lucide-react";
import API from "@/api/axiosInstance";
import CustomerTicket from "@/components/support/CustomerTicket";

// A plain request: the link itself is the permission, whoever is signed in to Licentic here
const call = async (method, path, body) => {
  const res = await fetch(`${API.defaults.baseURL}${path}`, {
    method,
    credentials: "omit",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong"), { response: { data } });
  return data;
};

export default function PublicTicketPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);

  useEffect(() => {
    let cancelled = false;
    call("GET", `/api/public/support/t/${encodeURIComponent(token)}`)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setFailed(err.message));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const loadImage = useCallback((id) => `${API.defaults.baseURL}/api/public/support/t/${encodeURIComponent(token)}/attachments/${id}`, [token]);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700"><Headphones className="h-5 w-5 text-sky-600" /> Support request</div>
        {failed ? (
          <div className="rounded-xl border bg-white p-8 text-center">
            <LinkIcon className="mx-auto h-10 w-10 text-gray-300" />
            <h1 className="mt-2 text-lg font-semibold text-gray-900">This link doesn&apos;t work</h1>
            <p className="text-sm text-gray-500">{failed}</p>
          </div>
        ) : !data ? (
          <div className="flex justify-center py-20"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : (
          <CustomerTicket
            data={data}
            loadImage={loadImage}
            onReply={async (payload) => {
              const d = await call("POST", `/api/public/support/t/${encodeURIComponent(token)}/messages`, { message: payload.message, images: payload.images });
              setData(d);
              toast.success("Sent: the support team has your message");
            }}
            onRate={async (payload) => {
              try {
                const d = await call("POST", `/api/public/support/t/${encodeURIComponent(token)}/feedback`, payload);
                setData((cur) => ({ ...cur, ticket: d.ticket }));
                toast.success("Thanks for your feedback");
              } catch (err) {
                toast.error(err.message);
                throw err;
              }
            }}
          />
        )}
        <p className="text-center text-xs text-gray-400">Keep this link to yourself: anyone with it can see and answer this request.</p>
      </div>
    </div>
  );
}
