import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2, LinkIcon } from "lucide-react";
import API from "@/api/axiosInstance";
import { saveReferral, visitorId } from "@/lib/referral";

/**
 * /r/<code>: a partner's referral link. Records the click, remembers the code in this browser
 * (so a later purchase on Licentic's checkout still counts), then opens the link's landing.
 */
export default function ReferralRedirect() {
  const { code } = useParams();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // A plain request: opening a link is anonymous, whoever is signed in to Licentic in this browser
    fetch(`${API.defaults.baseURL}/api/public/referral/${encodeURIComponent(code)}/visit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify({ visitorId: visitorId(), referrer: document.referrer || null }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.target) throw new Error(data.message || "inactive");
        return { data };
      })
      .then(({ data }) => {
        if (cancelled) return;
        saveReferral(code);
        window.location.replace(data.target);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      {failed ? (
        <div className="max-w-sm text-center space-y-2">
          <LinkIcon className="h-10 w-10 text-gray-300 mx-auto" />
          <h1 className="text-lg font-semibold text-gray-900">This link isn&apos;t active</h1>
          <p className="text-sm text-gray-500">The referral link may have been paused or mistyped. Ask the person who shared it for a new one.</p>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm text-gray-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Opening…
        </div>
      )}
    </div>
  );
}
