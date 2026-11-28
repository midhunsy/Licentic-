// Where the organization's products keep feedback images (MinIO or any S3-compatible storage)
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, HardDrive, PlugZap, Trash2, Copy } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const EMPTY = { endpoint: "", region: "us-east-1", bucket: "", extraBuckets: "", accessKey: "", secretKey: "" };

export default function ImageStorageSettings() {
  const [state, setState] = useState(null); // { configured, storage }
  const [form, setForm] = useState(EMPTY);
  const [testKey, setTestKey] = useState("");
  const [busy, setBusy] = useState(null); // "save" | "test" | "remove"
  const [result, setResult] = useState(null);

  const apply = (data) => {
    setState(data);
    const s = data.storage;
    setForm(
      s && s.source === "organization"
        ? { endpoint: s.endpoint, region: s.region, bucket: s.bucket, extraBuckets: (s.extraBuckets || []).join(", "), accessKey: s.accessKey || "", secretKey: "" }
        : EMPTY
    );
  };

  useEffect(() => {
    API.get("/api/feedback/storage")
      .then(({ data }) => apply(data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load the image storage settings"));
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const own = state?.storage?.source === "organization";

  const save = async (e) => {
    e.preventDefault();
    setBusy("save");
    setResult(null);
    try {
      const { data } = await API.put("/api/feedback/storage", form);
      apply(data);
      toast.success("Image storage saved");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save");
    } finally {
      setBusy(null);
    }
  };
  const test = async () => {
    setBusy("test");
    try {
      const { data } = await API.post("/api/feedback/storage/test", testKey ? { key: testKey } : {});
      setResult(data);
    } catch (err) {
      setResult({ ok: false, message: err.response?.data?.message || "Test failed" });
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!window.confirm("Remove these storage settings? Images stop showing until storage is set up again.")) return;
    setBusy("remove");
    try {
      const { data } = await API.delete("/api/feedback/storage");
      apply(data);
      setResult(null);
      toast.success("Image storage removed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not remove");
    } finally {
      setBusy(null);
    }
  };

  const example = `"images": ["feedback/2026/11/screenshot.png", "s3://other-bucket/path/photo.jpg"]`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(example);
      toast.success("Copied");
    } catch {
      toast.error("Clipboard not available");
    }
  };

  if (!state) return <div className="flex justify-center py-14"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <form onSubmit={save} data-surface className="min-w-0 space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-2">
          <HardDrive className="mt-0.5 h-5 w-5 text-sky-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">Image storage (MinIO / S3)</h2>
            <p className="text-sm text-gray-500">
              Your products upload the images people attach to feedback to your bucket. Licentic reads them from there to show them with the feedback; the bucket stays private.
            </p>
          </div>
        </div>

        {state.storage?.source === "server" && (
          <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
            Using the server&apos;s storage settings: <span className="font-mono">{state.storage.endpoint}</span>, bucket <span className="font-mono">{state.storage.bucket}</span>. Save your own below to use another bucket.
          </p>
        )}
        {!state.configured && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Not set up yet: images sent with feedback are listed but can&apos;t be shown.</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="st-endpoint">Endpoint</Label>
            <Input id="st-endpoint" placeholder="https://minio.example.com:9000" value={form.endpoint} onChange={set("endpoint")} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="st-bucket">Bucket</Label>
            <Input id="st-bucket" placeholder="feedback-images" value={form.bucket} onChange={set("bucket")} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="st-region">Region</Label>
            <Input id="st-region" placeholder="us-east-1" value={form.region} onChange={set("region")} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="st-extra">More buckets (optional, comma-separated)</Label>
            <Input id="st-extra" value={form.extraBuckets} onChange={set("extraBuckets")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="st-access">Access key</Label>
            <Input id="st-access" autoComplete="off" value={form.accessKey} onChange={set("accessKey")} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="st-secret">Secret key</Label>
            <Input id="st-secret" type="password" autoComplete="new-password" placeholder={own ? "Saved; leave blank to keep it" : ""} value={form.secretKey} onChange={set("secretKey")} required={!own} />
          </div>
        </div>
        <p className="text-xs text-gray-500">Use a key that can only read this bucket. The secret key is stored on the server and never shown again.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!!busy}>{busy === "save" && <Loader2 className="animate-spin" />} Save</Button>
          {own && <Button type="button" variant="ghost" className="text-red-600" onClick={remove} disabled={!!busy}><Trash2 /> Remove</Button>}
        </div>
      </form>

      <div className="min-w-0 space-y-5">
        <div data-surface className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-gray-900">Test the connection</h3>
          <div className="space-y-1">
            <Label htmlFor="st-testkey" className="text-xs">An image key to read (optional)</Label>
            <Input id="st-testkey" placeholder="feedback/2026/11/screenshot.png" value={testKey} onChange={(e) => setTestKey(e.target.value)} />
          </div>
          <Button type="button" variant="outline" onClick={test} disabled={!!busy || !state.configured}>{busy === "test" ? <Loader2 className="animate-spin" /> : <PlugZap />} Test</Button>
          {result && (
            <p className={`rounded-lg px-3 py-2 text-sm ${result.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} role="status">{result.message}</p>
          )}
        </div>
        <div data-surface className="space-y-2 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-gray-900">Sending images with feedback</h3>
          <p className="text-xs text-gray-500">
            The product uploads the image to the bucket first, then sends its key (up to 5) with <code>POST /api/v1/feedback</code>:
          </p>
          <div className="relative">
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-gray-900 p-3 pr-12 text-xs text-gray-100">{example}</pre>
            <Button size="sm" variant="secondary" className="absolute right-1.5 top-1.5" onClick={copy} aria-label="Copy example"><Copy /></Button>
          </div>
          <p className="text-xs text-gray-500">PNG, JPEG, GIF, WebP, BMP or AVIF, up to 10 MB each.</p>
        </div>
      </div>
    </div>
  );
}
