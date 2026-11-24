import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Copy, Download, Webhook, Plus, Loader2, Send, RotateCw, Trash2, Power, ChevronDown, ChevronUp, KeyRound, BookOpen } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import { downloadFile } from "@/lib/payments";

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;
const BASE = typeof window !== "undefined" ? window.location.origin : "https://dashboard.licentic.org";

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Copy failed; select the text and copy it manually");
  }
};

function Code({ children }) {
  return (
    <div className="relative group">
      <pre className="bg-slate-950 text-slate-100 text-xs rounded-lg p-4 overflow-x-auto leading-relaxed"><code>{children}</code></pre>
      <button onClick={() => copyText(children)} className="absolute top-2 right-2 opacity-70 hover:opacity-100 bg-slate-800 text-slate-100 rounded px-2 py-1 text-xs inline-flex items-center gap-1" aria-label="Copy code">
        <Copy className="h-3 w-3" /> Copy
      </button>
    </div>
  );
}

const SNIPPETS = {
  node: `// npm: no install needed - download licentic.js (button above) next to your server code
import { Licentic } from "./licentic.js";

const licentic = new Licentic({ apiKey: process.env.LICENTIC_API_KEY, baseUrl: "${BASE}" });

// 1. On sign-in / app start: is the customer's license usable?
const check = await licentic.validate({ licenseKey, deviceId });
if (!check.valid) {
  // check.code: EXPIRED | SUSPENDED | REVOKED | NOT_ACTIVE | DEVICE_NOT_ACTIVATED | LICENSE_NOT_FOUND
  throw new Error(check.message);
}

// 2. First run on a device (respects the license's device limit)
await licentic.activate(licenseKey, { deviceId, name: os.hostname(), platform: process.platform });

// 3. Metered features (refused once the plan's limit is reached)
await licentic.recordUsage(licenseKey, "api-calls", 1);`,
  curl: `# Validate a license
curl -X POST ${BASE}/api/v1/licenses/validate \\
  -H "x-api-key: $LICENTIC_API_KEY" -H "Content-Type: application/json" \\
  -d '{"licenseKey":"LIC-XXXXX-XXXXX-XXXXX-XXXXX","deviceId":"device-123"}'

# Activate a device
curl -X POST ${BASE}/api/v1/licenses/LIC-XXXXX-XXXXX-XXXXX-XXXXX/activate \\
  -H "x-api-key: $LICENTIC_API_KEY" -H "Content-Type: application/json" \\
  -d '{"deviceId":"device-123","name":"Office PC","platform":"windows"}'

# Record usage of a metered feature
curl -X POST ${BASE}/api/v1/licenses/LIC-XXXXX-XXXXX-XXXXX-XXXXX/usage \\
  -H "x-api-key: $LICENTIC_API_KEY" -H "Content-Type: application/json" \\
  -d '{"feature":"api-calls","quantity":1}'`,
  php: `<?php
function licentic($method, $path, $body = null) {
    $ch = curl_init("${BASE}/api/v1" . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ["x-api-key: " . getenv("LICENTIC_API_KEY"), "Content-Type: application/json"],
        CURLOPT_POSTFIELDS => $body ? json_encode($body) : null,
        CURLOPT_TIMEOUT => 10,
    ]);
    $result = json_decode(curl_exec($ch), true);
    curl_close($ch);
    return $result;
}

$check = licentic("POST", "/licenses/validate", ["licenseKey" => $licenseKey, "deviceId" => $deviceId]);
if (!$check["valid"]) { die($check["message"]); }`,
  python: `import os, requests

BASE = "${BASE}/api/v1"
HEADERS = {"x-api-key": os.environ["LICENTIC_API_KEY"]}

check = requests.post(f"{BASE}/licenses/validate", json={"licenseKey": license_key, "deviceId": device_id}, headers=HEADERS, timeout=10).json()
if not check["valid"]:
    raise SystemExit(check["message"])   # EXPIRED, SUSPENDED, DEVICE_NOT_ACTIVATED, ...

requests.post(f"{BASE}/licenses/{license_key}/activate", json={"deviceId": device_id, "name": "Office PC"}, headers=HEADERS, timeout=10)`,
};

const VERIFY_SNIPPETS = {
  node: `import express from "express";
import { Licentic } from "./licentic.js";

// Keep the raw body: the signature covers the exact bytes Licentic sent
app.post("/licentic/webhook", express.raw({ type: "application/json" }), (req, res) => {
  let event;
  try {
    event = Licentic.verifyWebhook(req.body, req.get("Licentic-Signature"), process.env.LICENTIC_WEBHOOK_SECRET);
  } catch {
    return res.sendStatus(400);
  }
  switch (event.type) {
    case "license.expired":
    case "license.suspended": disableAccess(event.data.license.licenseKey); break;
    case "license.renewed":
    case "license.reactivated": enableAccess(event.data.license.licenseKey, event.data.license.endDate); break;
  }
  res.sendStatus(200);   // reply within 10 s; anything else is retried with backoff
});`,
  php: `<?php
$payload = file_get_contents("php://input");
$header = $_SERVER["HTTP_LICENTIC_SIGNATURE"] ?? "";
parse_str(str_replace(",", "&", $header), $parts);           // t=..., v1=...
$expected = hash_hmac("sha256", $parts["t"] . "." . $payload, getenv("LICENTIC_WEBHOOK_SECRET"));
if (!hash_equals($expected, $parts["v1"] ?? "") || abs(time() - (int)$parts["t"]) > 300) {
    http_response_code(400); exit;
}
$event = json_decode($payload, true);
// $event["type"], $event["data"]["license"]["licenseKey"], ...
http_response_code(200);`,
};

const V1_ENDPOINTS = [
  ["POST", "/api/v1/licenses/validate", "Is the license usable? Optional deviceId and productCode checks"],
  ["GET", "/api/v1/licenses/{licenseKey}", "License details, limits, usage and device count"],
  ["POST", "/api/v1/licenses/{licenseKey}/activate", "Activate a device (enforces max-devices, else the user limit)"],
  ["POST", "/api/v1/licenses/{licenseKey}/deactivate", "Remove a device to free its seat"],
  ["GET", "/api/v1/licenses/{licenseKey}/devices", "Active devices and the device limit"],
  ["POST", "/api/v1/licenses/{licenseKey}/usage", "Record usage of a metered feature (atomic)"],
  ["POST", "/api/v1/licenses/{licenseKey}/heartbeat", "Periodic check-in; returns the current state"],
  ["GET", "/api/v1/customers/{email}/licenses", "A customer's licenses (optional productCode, status)"],
  ["POST", "/api/v1/license/extend", "Add days to the current expiry (Refer & Earn): licenseId, email, days, referenceId; a repeated referenceId adds nothing"],
  ["POST", "/api/external/register", "Sign-up from inside the app (no key): name, mobile, email, productId, plan; creates the customer with an active free-plan license and emails a password link"],
];

function WebhookEndpoint({ endpoint, products, onChanged }) {
  const [open, setOpen] = useState(false);
  const [deliveries, setDeliveries] = useState(null);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState(null);

  const loadDeliveries = useCallback(async () => {
    try {
      const { data } = await API.get(`/api/webhooks/${endpoint._id}/deliveries?limit=25`);
      setDeliveries(data.deliveries || []);
    } catch (err) {
      toast.error(errorMessage(err, "Could not load deliveries"));
    }
  }, [endpoint._id]);

  const act = async (fn, success) => {
    setBusy(true);
    try {
      const result = await fn();
      if (success) toast.success(typeof success === "function" ? success(result) : success);
      onChanged();
      if (open) loadDeliveries();
      return result;
    } catch (err) {
      toast.error(errorMessage(err, "Action failed"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const sendTest = () =>
    act(async () => {
      const { data } = await API.post(`/api/webhooks/${endpoint._id}/test`);
      if (!data.delivered) toast.error(`Test failed: ${data.error || `HTTP ${data.statusCode}`}`);
      return data;
    }, (d) => (d?.delivered ? `Delivered (HTTP ${d.statusCode}, ${d.durationMs} ms)` : null));

  const ok = endpoint.last24h?.succeeded || 0;
  const failed = (endpoint.last24h?.failed || 0) + (endpoint.last24h?.pending || 0);

  return (
    <div className="border rounded-lg">
      <div className="p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <code className="text-sm break-all">{endpoint.url}</code>
            {endpoint.enabled ? <Badge className="bg-green-100 text-green-800">on</Badge> : <Badge className="bg-gray-100 text-gray-600">off</Badge>}
          </div>
          {endpoint.description && <div className="text-xs text-gray-500 mt-1">{endpoint.description}</div>}
          <div className="text-xs text-gray-500 mt-1">
            {endpoint.events.includes("*") ? "All events" : endpoint.events.join(", ")}
            {endpoint.productIds?.length ? ` · ${endpoint.productIds.map((p) => p.name || products.find((x) => x._id === p)?.name).join(", ")}` : ""}
          </div>
          <div className="text-xs mt-1">
            <span className="text-green-700">{ok} delivered</span>
            {failed > 0 && <span className="text-red-600"> · {failed} failing</span>}
            <span className="text-gray-400"> in the last 24 h</span>
          </div>
          {endpoint.disabledReason && <div className="text-xs text-red-600 mt-1">{endpoint.disabledReason}</div>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={sendTest} disabled={busy || !endpoint.enabled}><Send /> Test</Button>
          <Button size="sm" variant="ghost" onClick={() => act(() => API.patch(`/api/webhooks/${endpoint._id}`, { enabled: !endpoint.enabled }), endpoint.enabled ? "Switched off" : "Switched on")} disabled={busy}><Power /> {endpoint.enabled ? "Switch off" : "Switch on"}</Button>
          <Button size="sm" variant="ghost" onClick={async () => {
            if (!window.confirm("Rotate the signing secret? Your receiver must use the new one immediately.")) return;
            const r = await act(() => API.post(`/api/webhooks/${endpoint._id}/rotate-secret`));
            if (r) setSecret(r.data.secret);
          }} disabled={busy}><RotateCw /> Rotate secret</Button>
          <Button size="sm" variant="ghost" className="text-red-600" onClick={() => window.confirm("Delete this endpoint?") && act(() => API.delete(`/api/webhooks/${endpoint._id}`), "Endpoint deleted")} disabled={busy}><Trash2 /></Button>
          <Button size="sm" variant="ghost" onClick={() => { setOpen(!open); if (!open) loadDeliveries(); }}>{open ? <ChevronUp /> : <ChevronDown />} Deliveries</Button>
        </div>
      </div>
      {secret && (
        <div className="mx-4 mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm space-y-2">
          <p className="font-medium">New signing secret. Copy it now; it won't be shown again.</p>
          <div className="flex gap-2"><code className="flex-1 break-all bg-white border rounded px-2 py-1">{secret}</code><Button size="sm" variant="outline" onClick={() => copyText(secret)}><Copy /></Button></div>
          <Button size="sm" variant="ghost" onClick={() => setSecret(null)}>Done</Button>
        </div>
      )}
      {open && (
        <div className="border-t p-4">
          {deliveries === null ? <Loader2 className="animate-spin h-4 w-4" /> : deliveries.length === 0 ? <p className="text-xs text-gray-500">No deliveries yet. Send a test event.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Status</TableHead><TableHead>Reply</TableHead><TableHead>Attempts</TableHead><TableHead>When</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {deliveries.map((d) => (
                  <TableRow key={d._id}>
                    <TableCell className="font-mono text-xs">{d.eventType}</TableCell>
                    <TableCell>
                      <Badge className={d.status === "succeeded" ? "bg-green-100 text-green-800" : d.status === "failed" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}>
                        {d.status === "pending" && d.attempts > 0 ? "retrying" : d.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{d.lastStatusCode ? `HTTP ${d.lastStatusCode}` : d.lastError || "—"}{d.durationMs ? ` · ${d.durationMs} ms` : ""}</TableCell>
                    <TableCell>{d.attempts}</TableCell>
                    <TableCell className="text-xs">{new Date(d.createdAt).toLocaleString("en-IN")}</TableCell>
                    <TableCell className="text-right">
                      {d.status !== "succeeded" && <Button size="sm" variant="ghost" onClick={() => act(() => API.post(`/api/webhooks/deliveries/${d._id}/retry`), "Retried")}>Retry now</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  );
}

// Per product: what's done and what's left before an application can go live
function ProductSetup() {
  const [products, setProducts] = useState(null);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/reports/product-setup")
      .then(({ data }) => !cancelled && setProducts(data.products || []))
      .catch(() => !cancelled && setProducts([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (products === null) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect a product</CardTitle>
        <CardDescription>Each application you sell goes through these steps once. Add a new application under Products, then follow its checklist.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {products.length === 0 ? (
          <p className="text-sm text-gray-500">No products yet. <Link to="/products" className="text-blue-600">Add your first product</Link>.</p>
        ) : (
          products.map((p) => (
            <div key={p.id} className="border rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium">{p.name}</span>
                  {p.code && <code className="ml-2 text-xs text-gray-500">{p.code}</code>}
                  {p.lastSeenAt && <span className="ml-2 text-xs text-green-700">connected · last call {new Date(p.lastSeenAt).toLocaleDateString("en-IN")}</span>}
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <div className="w-32 h-1.5 rounded bg-gray-100"><div className={`h-1.5 rounded ${p.progress === 100 ? "bg-green-500" : "bg-blue-500"}`} style={{ width: `${p.progress}%` }} /></div>
                  {p.progress}%
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.steps.map((s) =>
                  s.done ? (
                    <span key={s.key} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-green-50 text-green-800 border border-green-200">✓ {s.label}</span>
                  ) : (
                    <Link key={s.key} to={s.to} className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${s.optional ? "border-gray-200 text-gray-500" : "border-amber-300 bg-amber-50 text-amber-800"} hover:underline`}>
                      {s.label} →
                    </Link>
                  )
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

// Everything a developer needs to connect an application or website to Licentic
export default function DevelopersPage() {
  const [webhooks, setWebhooks] = useState(null);
  const [events, setEvents] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ url: "", description: "", events: ["*"], productIds: [] });
  const [adding, setAdding] = useState(false);
  const [newSecret, setNewSecret] = useState(null);
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const [{ data: w }, products] = await Promise.all([
        API.get("/api/webhooks"),
        API.get("/api/product").then(({ data }) => data.products || []).catch(() => []),
      ]);
      return { endpoints: w.endpoints || [], events: w.events || [], products };
    } catch (err) {
      toast.error(errorMessage(err, "Could not load webhooks"));
      return { endpoints: [], events: [], products: [] };
    }
  }, []);

  const apply = (r) => {
    setWebhooks(r.endpoints);
    setEvents(r.events);
    setProducts(r.products);
  };
  const load = useCallback(() => fetchAll().then(apply), [fetchAll]);

  useEffect(() => {
    let cancelled = false;
    fetchAll().then((r) => !cancelled && apply(r));
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const toggleEvent = (type) => {
    if (type === "*") return setForm({ ...form, events: form.events.includes("*") ? [] : ["*"] });
    const current = form.events.filter((e) => e !== "*");
    setForm({ ...form, events: current.includes(type) ? current.filter((e) => e !== type) : [...current, type] });
  };

  const create = async (e) => {
    e.preventDefault();
    if (!form.events.length) return toast.error("Pick at least one event");
    setBusy(true);
    try {
      const { data } = await API.post("/api/webhooks", form);
      setNewSecret(data.secret);
      setForm({ url: "", description: "", events: ["*"], productIds: [] });
      setAdding(false);
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not add the endpoint"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Developers</h1>
        <p className="text-sm text-gray-500">Connect your applications and websites to Licentic: check licenses with the API, get notified with webhooks.</p>
      </div>

      <ProductSetup />

      <Card>
        <CardHeader>
          <CardTitle>Quick start</CardTitle>
          <CardDescription>Three steps. Call the API from your server, never from browser or mobile code.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="grid sm:grid-cols-3 gap-3 text-sm">
            <li className="rounded-lg border p-3"><div className="font-medium">1. Create an API key</div><p className="text-gray-500 text-xs mt-1">One per application. Optionally limit it to one product.</p><Link to="/api-keys" className="text-blue-600 text-xs inline-flex items-center gap-1 mt-2"><KeyRound className="h-3 w-3" /> API keys</Link></li>
            <li className="rounded-lg border p-3"><div className="font-medium">2. Add the SDK</div><p className="text-gray-500 text-xs mt-1">One file, no dependencies (Node 18+). Or call the REST API from any language.</p><button className="text-blue-600 text-xs inline-flex items-center gap-1 mt-2" onClick={() => downloadFile("/api/developers/sdk/licentic.js", "licentic.js").catch(() => toast.error("Download failed"))}><Download className="h-3 w-3" /> Download licentic.js</button></li>
            <li className="rounded-lg border p-3"><div className="font-medium">3. Validate on start-up</div><p className="text-gray-500 text-xs mt-1">Check the license, activate the device, record usage. Add a webhook to react to changes.</p><a href="/api/docs/openapi.json" target="_blank" rel="noreferrer" className="text-blue-600 text-xs inline-flex items-center gap-1 mt-2"><BookOpen className="h-3 w-3" /> OpenAPI reference</a></li>
          </ol>
          <Tabs defaultValue="node">
            <TabsList>
              <TabsTrigger value="node">Node.js (SDK)</TabsTrigger>
              <TabsTrigger value="curl">cURL</TabsTrigger>
              <TabsTrigger value="php">PHP</TabsTrigger>
              <TabsTrigger value="python">Python</TabsTrigger>
            </TabsList>
            {Object.entries(SNIPPETS).map(([lang, code]) => <TabsContent key={lang} value={lang}><Code>{code}</Code></TabsContent>)}
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Webhook className="h-5 w-5 text-blue-600" /> Webhooks</CardTitle>
              <CardDescription>Licentic POSTs signed events to your endpoint when licenses and payments change. Failed deliveries retry for about a day.</CardDescription>
            </div>
            {!adding && <Button onClick={() => setAdding(true)}><Plus /> Add endpoint</Button>}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {newSecret && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm space-y-2">
              <p className="font-medium">Signing secret for the new endpoint. Copy it now; it won't be shown again.</p>
              <div className="flex gap-2"><code className="flex-1 break-all bg-white border rounded px-2 py-1 font-mono">{newSecret}</code><Button size="sm" variant="outline" onClick={() => copyText(newSecret)}><Copy /> Copy</Button></div>
              <Button size="sm" variant="ghost" onClick={() => setNewSecret(null)}>I've stored it</Button>
            </div>
          )}

          {adding && (
            <form onSubmit={create} className="rounded-lg border p-4 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="wh-url">Endpoint URL</Label>
                  <Input id="wh-url" type="url" required placeholder="https://api.yourapp.com/licentic/webhook" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="wh-desc">Description (optional)</Label>
                  <Input id="wh-desc" placeholder="GeoTrack production" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Events</Label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.events.includes("*")} onChange={() => toggleEvent("*")} /> All events (including ones added later)</label>
                {!form.events.includes("*") && (
                  <div className="grid sm:grid-cols-2 gap-1">
                    {events.filter((ev) => ev.type !== "webhook.test").map((ev) => (
                      <label key={ev.type} className="flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-1" checked={form.events.includes(ev.type)} onChange={() => toggleEvent(ev.type)} />
                        <span><code className="text-xs">{ev.type}</code><span className="block text-xs text-gray-500">{ev.description}</span></span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              {products.length > 0 && (
                <div className="space-y-2">
                  <Label>Products (optional: leave empty for all)</Label>
                  <div className="flex flex-wrap gap-3">
                    {products.map((p) => (
                      <label key={p._id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.productIds.includes(p._id)} onChange={() => setForm({ ...form, productIds: form.productIds.includes(p._id) ? form.productIds.filter((x) => x !== p._id) : [...form.productIds, p._id] })} />
                        {p.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Add endpoint</Button>
                <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </form>
          )}

          {webhooks === null ? <Loader2 className="animate-spin h-4 w-4" /> : webhooks.length === 0 && !adding ? (
            <p className="text-sm text-gray-500">No endpoints yet.</p>
          ) : (
            <div className="space-y-3">{webhooks.map((w) => <WebhookEndpoint key={w._id} endpoint={w} products={products} onChanged={load} />)}</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Verifying webhooks</CardTitle>
          <CardDescription>
            Each request has <code>Licentic-Signature: t=&lt;unix time&gt;,v1=&lt;HMAC-SHA256 of "t.body"&gt;</code>, plus <code>Licentic-Event</code> and <code>Licentic-Delivery</code>. Reject bad signatures and timestamps older than 5 minutes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="node">
            <TabsList><TabsTrigger value="node">Node.js / Express</TabsTrigger><TabsTrigger value="php">PHP</TabsTrigger></TabsList>
            {Object.entries(VERIFY_SNIPPETS).map(([lang, code]) => <TabsContent key={lang} value={lang}><Code>{code}</Code></TabsContent>)}
          </Tabs>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>API v1 endpoints</CardTitle><CardDescription>Authenticate with <code>x-api-key</code> or <code>Authorization: Bearer</code>.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {V1_ENDPOINTS.map(([m, path, desc]) => (
              <div key={path + m} className="text-sm">
                <span className={`inline-block w-12 text-xs font-mono ${m === "GET" ? "text-green-700" : "text-blue-700"}`}>{m}</span>
                <code className="text-xs">{path}</code>
                <div className="text-xs text-gray-500 ml-12">{desc}</div>
              </div>
            ))}
            <p className="text-xs text-gray-500 pt-2">Errors: <code>{`{ "error": { "code", "message" } }`}</code>. Codes include API_KEY_REQUIRED, INVALID_API_KEY, LICENSE_NOT_FOUND, DEVICE_LIMIT_REACHED, USAGE_LIMIT_REACHED, SUSPENDED, EXPIRED. Limit: 600 requests per minute.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Events</CardTitle><CardDescription>Every event: <code>{`{ id, type, createdAt, organizationId, data }`}</code>.</CardDescription></CardHeader>
          <CardContent className="space-y-1">
            {events.map((ev) => (
              <div key={ev.type} className="text-sm"><code className="text-xs">{ev.type}</code><span className="text-xs text-gray-500"> · {ev.description}</span></div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
