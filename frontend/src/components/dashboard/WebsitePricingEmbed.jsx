import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Copy, Globe, ExternalLink, RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CYCLES = [
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["half-yearly", "Half-yearly"],
  ["yearly", "Yearly"],
];

// Loads the public pricing widget into the dashboard once, for the live preview
let widgetLoading = null;
const loadWidget = (origin) => {
  if (window.LicenticPricing) return Promise.resolve(window.LicenticPricing);
  widgetLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${origin}/api/public/pricing-widget.js`;
    s.async = true;
    s.onload = () => resolve(window.LicenticPricing);
    s.onerror = () => {
      widgetLoading = null;
      reject(new Error("Could not load the pricing widget"));
    };
    document.body.appendChild(s);
  });
  return widgetLoading;
};

const escapeAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * The code a product website pastes once; after that its pricing follows the plans in
 * Licentic. Uses the product's public code, never an API key (pages are public).
 */
export default function WebsitePricingEmbed({ products }) {
  const origin = window.location.origin;
  const withCode = products.filter((p) => p.productId);
  const [productId, setProductId] = useState("");
  const [buyMode, setBuyMode] = useState("licentic"); // licentic | own | none
  const [ownUrl, setOwnUrl] = useState("");
  // "licentic": the button opens Licentic's checkout, which always charges the plan's real price
  const buyUrl = buyMode === "licentic" ? "licentic" : buyMode === "own" ? ownUrl.trim() : "";
  const [cycle, setCycle] = useState("monthly");
  const [accent, setAccent] = useState("#0EA5E9");
  const previewRef = useRef(null);

  const product = withCode.find((p) => p._id === productId) || withCode[0];
  const code = product?.productId || "";

  const productName = product?.name || "";
  const snippet = (() => {
    if (!code) return "";
    const attrs = [`data-licentic-pricing="${escapeAttr(code)}"`];
    if (buyUrl) attrs.push(`data-buy-url="${escapeAttr(buyUrl)}"`);
    if (cycle !== "monthly") attrs.push(`data-cycle="${cycle}"`);
    if (accent && accent.toLowerCase() !== "#0ea5e9") attrs.push(`data-accent="${escapeAttr(accent)}"`);
    return `<!-- ${productName} pricing from Licentic: updates by itself when you change plans -->\n<div ${attrs.join("\n     ")}></div>\n<script src="${origin}/api/public/pricing-widget.js" async></script>`;
  })();

  // Live preview, redrawn when an option changes
  useEffect(() => {
    const el = previewRef.current;
    if (!el || !code) return;
    el.setAttribute("data-licentic-pricing", code);
    for (const [attr, value] of [["data-cycle", cycle], ["data-accent", accent]]) el.setAttribute(attr, value);
    if (buyUrl) el.setAttribute("data-buy-url", buyUrl);
    else el.removeAttribute("data-buy-url");
    loadWidget(origin)
      .then((w) => w.render(el))
      .catch((err) => toast.error(err.message));
  }, [code, buyUrl, cycle, accent, origin]);

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Copy failed; select the text and copy it");
    }
  };

  if (!withCode.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5 text-blue-600" /> Pricing on your website</CardTitle>
          <CardDescription>Add a product first; its plans can then be shown on any website.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const jsonUrl = `${origin}/api/public/pricing/${encodeURIComponent(code)}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5 text-blue-600" /> Pricing on your website</CardTitle>
        <CardDescription>
          Paste this code once into the product&apos;s website (its pricing page). From then on, when you change a plan, its price,
          discounts or features here, the website updates by itself within a minute. No API key is involved: the code only reads
          public prices.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label htmlFor="emb-product">Product</Label>
            <select id="emb-product" className="w-full border rounded-md h-9 px-2 bg-white text-sm" value={product?._id || ""} onChange={(e) => setProductId(e.target.value)}>
              {withCode.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.productId})</option>)}
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label htmlFor="emb-buy">Buy button</Label>
            <div className="flex gap-2">
              <select id="emb-buy" className="border rounded-md h-9 px-2 bg-white text-sm shrink-0" value={buyMode} onChange={(e) => setBuyMode(e.target.value)}>
                <option value="licentic">Licentic checkout (recommended)</option>
                <option value="own">My own page</option>
                <option value="none">No button</option>
              </select>
              {buyMode === "own" && (
                <Input aria-label="Your page's link" value={ownUrl} onChange={(e) => setOwnUrl(e.target.value)} placeholder="https://yourproduct.com/signup?plan={planId}&cycle={cycle}" />
              )}
            </div>
            {buyMode === "licentic" && <p className="text-xs text-gray-500">Buyers pay on a secure Licentic page at the plan's real price; the license key and GST invoice are emailed to them.</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="emb-cycle">Show first</Label>
              <select id="emb-cycle" className="w-full border rounded-md h-9 px-2 bg-white text-sm" value={cycle} onChange={(e) => setCycle(e.target.value)}>
                {CYCLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="emb-accent">Colour</Label>
              <input id="emb-accent" type="color" className="w-full h-9 border rounded-md bg-white" value={accent} onChange={(e) => setAccent(e.target.value)} />
            </div>
          </div>
        </div>
        <p className="text-xs text-gray-500">
          In the button link, <code>{"{planId}"}</code>, <code>{"{plan}"}</code>, <code>{"{cycle}"}</code> and <code>{"{licenseId}"}</code> are filled in per plan.
          Leave it empty to show prices without buttons.
        </p>

        <div className="relative">
          <pre className="rounded-lg bg-slate-900 text-slate-100 text-xs p-4 overflow-x-auto whitespace-pre"><code>{snippet}</code></pre>
          <Button size="sm" className="absolute top-2 right-2" variant="secondary" onClick={() => copy(snippet, "Code")}><Copy /> Copy code</Button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Button size="sm" variant="outline" onClick={() => copy(jsonUrl, "Link")}><Copy /> Copy JSON link (for your own design)</Button>
          <Button size="sm" variant="ghost" asChild>
            <a href={jsonUrl} target="_blank" rel="noreferrer"><ExternalLink /> Open JSON</a>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => previewRef.current && window.LicenticPricing?.render(previewRef.current)}><RefreshCw /> Refresh preview</Button>
        </div>

        <div>
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Live preview: what the website shows now</div>
          <div className="rounded-xl border bg-gray-50 p-4">
            <div ref={previewRef} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
