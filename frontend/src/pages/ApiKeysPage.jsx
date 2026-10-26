import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Copy, KeyRound, Loader2, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";
import WebsitePricingEmbed from "@/components/dashboard/WebsitePricingEmbed";

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Never");

// Server-to-server keys for product apps (heartbeat, usage, license checks)
export default function ApiKeysPage() {
  const [keys, setKeys] = useState(null);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ name: "", productId: "" });
  const [newKey, setNewKey] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ data: k }, { data: p }] = await Promise.all([API.get("/api/api-keys"), API.get("/api/product")]);
      setKeys(k.keys || []);
      setProducts(p.products || []);
    } catch (err) {
      toast.error(errorMessage(err, "Could not load API keys"));
      setKeys([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/api-keys", { name: form.name, productId: form.productId || null });
      setNewKey(data.key);
      setForm({ name: "", productId: "" });
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the key"));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (key) => {
    if (!window.confirm(`Revoke "${key.name}"? Apps using it stop working immediately.`)) return;
    try {
      await API.delete(`/api/api-keys/${key._id}`);
      toast.success("Key revoked");
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not revoke the key"));
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(newKey);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed; select the key and copy it manually");
    }
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">API keys</h1>
        <p className="text-sm text-gray-500">
          Product backends send a key in the <code>x-api-key</code> header for heartbeat, usage and license checks.
          A key only reaches your organization's data. Never put a key in browser or mobile code.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-blue-600" /> New key</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={create} className="grid sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <Label htmlFor="key-name">Name</Label>
              <Input id="key-name" placeholder="GeoTrack production backend" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="key-product">Product (optional)</Label>
              <select id="key-product" className="w-full border rounded-md h-9 px-2 bg-white text-sm" value={form.productId}
                onChange={(e) => setForm({ ...form, productId: e.target.value })}>
                <option value="">Any product</option>
                {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </div>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Create key</Button>
          </form>

          {newKey && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm space-y-2">
              <p className="font-medium">Copy this key now. It won't be shown again.</p>
              <div className="flex gap-2">
                <code className="flex-1 break-all bg-white border rounded px-2 py-1 font-mono">{newKey}</code>
                <Button size="sm" variant="outline" onClick={copy}><Copy /> Copy</Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>I've stored it</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Keys</CardTitle>
          <CardDescription>Revoke a key the moment it may have leaked, then create a new one.</CardDescription>
        </CardHeader>
        <CardContent>
          {keys === null ? <Loader2 className="animate-spin h-4 w-4" /> : keys.length === 0 ? (
            <p className="text-sm text-gray-500">No keys yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Last used</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map((k) => (
                  <TableRow key={k._id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell><code className="text-xs">{k.prefix}_…</code></TableCell>
                    <TableCell>{k.productId?.name || "Any"}</TableCell>
                    <TableCell>{when(k.lastUsedAt)}</TableCell>
                    <TableCell>
                      {k.revokedAt
                        ? <Badge className="bg-gray-100 text-gray-600">revoked</Badge>
                        : <Badge className="bg-green-100 text-green-800">active</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      {!k.revokedAt && <Button size="sm" variant="ghost" onClick={() => revoke(k)}><Trash2 /> Revoke</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <WebsitePricingEmbed products={products} />
    </div>
  );
}
