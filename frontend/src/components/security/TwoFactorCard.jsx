// Two-factor authentication: several authenticator apps per account, and one-time recovery codes
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "react-toastify";
import { ShieldCheck, Loader2, Copy, FileDown, LifeBuoy, Smartphone, Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import API from "@/api/axiosInstance";

const errorMessage = (err, fallback) => err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null);

// New recovery codes, shown once: copy or download them before leaving
function RecoveryCodes({ codes, email, onDone }) {
  const text = `Licentic recovery codes for ${email || "your account"}\nEach code signs in once. Made ${new Date().toLocaleString("en-IN")}.\n\n${codes.join("\n")}\n`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      toast.success("Codes copied");
    } catch {
      toast.error("Couldn't copy; select the codes and copy them by hand");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "licentic-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="rounded-lg border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
      <div>
        <div className="font-semibold text-amber-900">Save your recovery codes now</div>
        <p className="text-sm text-amber-900/80">If you lose access to your authenticators, each code signs you in once. They won&apos;t be shown again.</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((c) => <li key={c} className="bg-white rounded border px-2 py-1 text-center">{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}><Copy /> Copy</Button>
        <Button type="button" variant="outline" size="sm" onClick={download}><FileDown /> Download</Button>
        <Button type="button" size="sm" onClick={onDone}>I&apos;ve saved them</Button>
      </div>
    </div>
  );
}

// Scan, name and confirm an authenticator (the first one, or another one)
function AddAuthenticator({ adding, onAdded, onCancel }) {
  const [setup, setSetup] = useState(null); // { secret, name, qr }
  const [form, setForm] = useState({ name: "", code: "", password: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    API.post("/api/auth/mfa/setup")
      .then(async ({ data }) => {
        const qr = await QRCode.toDataURL(data.otpauthUrl, { margin: 1, width: 200 });
        if (cancelled) return;
        setSetup({ ...data, qr });
        setForm((f) => ({ ...f, name: data.name || "" }));
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(errorMessage(err, "Could not start two-factor setup"));
        onCancel();
      });
    return () => {
      cancelled = true;
    };
  }, [onCancel]);

  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/mfa/enable", { code: form.code, name: form.name, ...(adding ? { password: form.password } : {}) });
      toast.success(data.message || "Authenticator added");
      onAdded(data);
    } catch (err) {
      toast.error(errorMessage(err, "That code didn't match"));
    } finally {
      setBusy(false);
    }
  };

  if (!setup) return <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Preparing…</div>;
  return (
    <form onSubmit={confirm} className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-col sm:flex-row gap-6 items-start">
        <img src={setup.qr} alt="QR code for your authenticator app" className="border rounded-lg" width={200} height={200} />
        <div className="min-w-0 space-y-2 text-sm">
          <p>1. Scan the QR code with the authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).</p>
          <p>2. Can&apos;t scan? Enter this key instead:</p>
          <code className="block break-all bg-gray-100 rounded px-2 py-1 font-mono">{setup.secret}</code>
          <p>3. Enter the 6-digit code the app shows.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="mfa-name">Name it</Label>
          <Input id="mfa-name" maxLength={40} value={form.name} placeholder="e.g. My phone" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="mfa-code">Code from the app</Label>
          <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, "") }))} required />
        </div>
        {adding && (
          <div className="space-y-1">
            <Label htmlFor="mfa-add-password">Your password</Label>
            <Input id="mfa-add-password" type="password" autoComplete="current-password" value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || form.code.length !== 6 || (adding && !form.password)}>
          {busy && <Loader2 className="animate-spin" />} {adding ? "Add authenticator" : "Turn on"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function DeviceRow({ device, isLast, onChanged }) {
  const [mode, setMode] = useState(null); // "rename" | "remove"
  const [name, setName] = useState(device.name);
  const [form, setForm] = useState({ password: "", code: "" });
  const [busy, setBusy] = useState(false);

  const rename = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await API.patch(`/api/auth/mfa/devices/${device.id}`, { name });
      toast.success("Renamed");
      setMode(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not rename"));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post(`/api/auth/mfa/devices/${device.id}/remove`, form);
      toast.success(data.message || "Removed");
      onChanged(data);
    } catch (err) {
      toast.error(errorMessage(err, "Could not remove"));
      setBusy(false);
    }
  };

  return (
    <li className="py-3 space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Smartphone className="h-5 w-5 shrink-0 text-gray-400" />
        <div className="min-w-0 flex-1">
          {mode === "rename" ? (
            <form onSubmit={rename} className="flex items-center gap-2">
              <Input aria-label="Authenticator name" className="h-8 max-w-xs" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              <Button type="submit" size="sm" disabled={busy || !name.trim()} aria-label="Save name"><Check /></Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setName(device.name); setMode(null); }} aria-label="Cancel"><X /></Button>
            </form>
          ) : (
            <div className="font-medium text-gray-900 truncate">{device.name}</div>
          )}
          <div className="text-xs text-gray-500">
            Added {day(device.createdAt)} · {device.lastUsedAt ? `last used ${day(device.lastUsedAt)}` : "not used to sign in yet"}
          </div>
        </div>
        {!mode && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setMode("rename")}><Pencil /> Rename</Button>
            <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setMode("remove")}><Trash2 /> Remove</Button>
          </div>
        )}
      </div>
      {mode === "remove" && (
        <form onSubmit={remove} className="ml-8 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-xs text-red-800">
            {isLast
              ? "This is your only authenticator: removing it turns two-factor authentication off. Enter a code from it or a recovery code."
              : `Codes from "${device.name}" will stop working.`}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`rm-pw-${device.id}`} className="text-xs">Password</Label>
              <Input id={`rm-pw-${device.id}`} type="password" className="h-9 w-44" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
            </div>
            {isLast && (
              <div className="space-y-1">
                <Label htmlFor={`rm-code-${device.id}`} className="text-xs">App or recovery code</Label>
                <Input id={`rm-code-${device.id}`} className="h-9 w-36" maxLength={11} value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/[^0-9a-fA-F-]/g, "") }))} required />
              </div>
            )}
            <Button type="submit" size="sm" variant="destructive" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Remove</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </li>
  );
}

// Turns two-factor off entirely: every authenticator and recovery code stops working
function TurnOff({ onOff }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ password: "", code: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await API.post("/api/auth/mfa/disable", form);
      toast.success("Two-factor authentication is off");
      setOpen(false);
      setForm({ password: "", code: "" });
      onOff();
    } catch (err) {
      toast.error(errorMessage(err, "Password or code is incorrect"));
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return <Button variant="ghost" size="sm" className="text-red-600" onClick={() => setOpen(true)}>Turn off two-factor authentication</Button>;
  }
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-[1fr_1fr_auto_auto] gap-3 items-end rounded-lg border border-red-200 bg-red-50 p-3">
      <div className="space-y-1">
        <Label htmlFor="mfa-off-password">Password</Label>
        <Input id="mfa-off-password" type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="mfa-off-code">Authenticator or recovery code</Label>
        <Input id="mfa-off-code" maxLength={11} value={form.code}
          onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/[^0-9a-fA-F-]/g, "") }))} required />
      </div>
      <Button type="submit" variant="destructive" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Turn off</Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

export default function TwoFactorCard({ user, onEnabledChange }) {
  const [info, setInfo] = useState(null); // { enabled, devices, max, recoveryCodes }
  const [adding, setAdding] = useState(false);
  const [codes, setCodes] = useState(null); // new recovery codes, shown once
  const [regen, setRegen] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await API.get("/api/auth/mfa/devices");
      setInfo(data);
      return data;
    } catch (err) {
      toast.error(errorMessage(err, "Could not load two-factor settings"));
      return null;
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const cancelAdding = useCallback(() => setAdding(false), []);
  const afterAdded = async (data) => {
    setAdding(false);
    if (data.backupCodes) setCodes(data.backupCodes);
    const next = await load();
    if (next) onEnabledChange?.(next.enabled);
  };
  const afterDeviceChange = async () => {
    const next = await load();
    if (next) onEnabledChange?.(next.enabled);
  };

  const regenerate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      // A 6-digit code from any authenticator, or the account password
      const { data } = await API.post("/api/auth/mfa/backup-codes", /^\d{6}$/.test(regen) ? { code: regen, password: regen } : { password: regen });
      setCodes(data.backupCodes);
      setRegen("");
      toast.success("New recovery codes made. The old ones no longer work.");
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not make new codes"));
    } finally {
      setBusy(false);
    }
  };

  const enabled = !!info?.enabled;
  const devices = info?.devices || [];
  const rc = info?.recoveryCodes;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-blue-600" /> Two-factor authentication</CardTitle>
        <CardDescription>
          {!info
            ? "Loading…"
            : enabled
              ? `On. Each login asks for a code from any of your authenticators (up to ${info.max}).`
              : "Off. Add a code from an authenticator app to every login."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {codes && <RecoveryCodes codes={codes} email={user?.email} onDone={() => setCodes(null)} />}

        {info && !enabled && !adding && <Button onClick={() => setAdding(true)}>Set up two-factor</Button>}

        {enabled && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-800">Authenticators</h3>
              {!adding && (
                <Button size="sm" variant="outline" onClick={() => setAdding(true)} disabled={devices.length >= info.max}>
                  <Plus /> Add another
                </Button>
              )}
            </div>
            <ul className="divide-y divide-gray-100">
              {devices.map((d) => <DeviceRow key={d.id} device={d} isLast={devices.length === 1} onChanged={afterDeviceChange} />)}
            </ul>
            {devices.length >= info.max && <p className="text-xs text-gray-500">That&apos;s the most allowed: remove one to add another.</p>}
          </div>
        )}

        {adding && <AddAuthenticator adding={enabled} onAdded={afterAdded} onCancel={cancelAdding} />}

        {enabled && !codes && (
          <div className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
              <LifeBuoy className="h-4 w-4 text-blue-600" /> Recovery codes
              {rc && (
                <span className={`text-xs font-normal ${rc.remaining <= 3 ? "text-amber-700" : "text-gray-500"}`}>
                  {rc.total ? `${rc.remaining} of ${rc.total} left` : "none yet"}
                  {rc.generatedAt ? ` · made ${day(rc.generatedAt)}` : ""}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              One-time codes for when you can&apos;t use any authenticator (lost or new phone). Each signs you in once. Making new ones cancels the old ones.
            </p>
            <form onSubmit={regenerate} className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="mfa-regen" className="text-xs">Authenticator code or your password</Label>
                <Input id="mfa-regen" type="password" className="w-56" autoComplete="current-password" value={regen} onChange={(e) => setRegen(e.target.value)} required />
              </div>
              <Button type="submit" variant="outline" disabled={busy || !regen}>{busy && <Loader2 className="animate-spin" />} Get new recovery codes</Button>
            </form>
          </div>
        )}

        {enabled && !adding && <TurnOff onOff={afterDeviceChange} />}
      </CardContent>
    </Card>
  );
}
