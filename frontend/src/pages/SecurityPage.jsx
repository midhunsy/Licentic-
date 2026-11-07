import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { toast } from "react-toastify";
import { ShieldCheck, KeyRound, LogOut, Loader2, FileDown, Trash2, Copy, LifeBuoy } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";

const errorMessage = (err, fallback) =>
  err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;

// The new backup codes, shown once: copy or download them before leaving
function BackupCodes({ codes, email, onDone }) {
  const text = `Licentic backup codes for ${email || "your account"}\nEach code signs in once. Made ${new Date().toLocaleString("en-IN")}.\n\n${codes.join("\n")}\n`;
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
    a.download = "licentic-backup-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="rounded-lg border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
      <div>
        <div className="font-semibold text-amber-900">Save your backup codes now</div>
        <p className="text-sm text-amber-900/80">If you lose your phone, each code signs you in once. They won&apos;t be shown again.</p>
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

export default function SecurityPage() {
  const navigate = useNavigate();
  const { user, login, token, logout } = useAuth();
  const [mfaEnabled, setMfaEnabled] = useState(!!user?.mfaEnabled);
  const [setup, setSetup] = useState(null); // { secret, otpauthUrl, qr }
  const [code, setCode] = useState("");
  const [disableForm, setDisableForm] = useState({ password: "", code: "" });
  const [busy, setBusy] = useState(false);
  const [backupCodes, setBackupCodes] = useState(null); // shown once, right after they're made
  const [backupStatus, setBackupStatus] = useState(null); // { remaining, total }
  const [regenCode, setRegenCode] = useState("");

  useEffect(() => {
    API.get("/api/auth/me")
      .then(({ data }) => setMfaEnabled(!!data.user?.mfaEnabled))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!mfaEnabled) return;
    let cancelled = false;
    API.get("/api/auth/mfa/backup-codes")
      .then(({ data }) => !cancelled && setBackupStatus(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mfaEnabled, backupCodes]);

  const regenerate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/mfa/backup-codes", { code: regenCode });
      setBackupCodes(data.backupCodes);
      setRegenCode("");
      toast.success("New backup codes made. The old ones no longer work.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not make new codes"));
    } finally {
      setBusy(false);
    }
  };

  const startSetup = async () => {
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/mfa/setup");
      const qr = await QRCode.toDataURL(data.otpauthUrl, { margin: 1, width: 200 });
      setSetup({ ...data, qr });
    } catch (err) {
      toast.error(errorMessage(err, "Could not start two-factor setup"));
    } finally {
      setBusy(false);
    }
  };

  const confirmSetup = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/mfa/enable", { code });
      setBackupCodes(data.backupCodes || null);
      setMfaEnabled(true);
      setSetup(null);
      setCode("");
      login({ ...user, mfaEnabled: true }, token);
      toast.success("Two-factor authentication is on");
    } catch (err) {
      toast.error(errorMessage(err, "That code didn't match"));
    } finally {
      setBusy(false);
    }
  };

  const disableMfa = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await API.post("/api/auth/mfa/disable", disableForm);
      setMfaEnabled(false);
      setDisableForm({ password: "", code: "" });
      login({ ...user, mfaEnabled: false }, token);
      toast.success("Two-factor authentication is off");
    } catch (err) {
      toast.error(errorMessage(err, "Password or code is incorrect"));
    } finally {
      setBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    if (!window.confirm("Sign out of every device, including this one?")) return;
    try {
      await API.post("/api/auth/logout-all");
    } catch {
      // the local session is cleared either way
    }
    logout();
    navigate("/login");
    toast.success("Signed out of all devices");
  };

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Security</h1>
        <p className="text-sm text-gray-500">Password, two-factor authentication, sessions and your data.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-blue-600" /> Password</CardTitle>
          <CardDescription>Changing it signs out every other device.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => navigate("/change-password")}>Change password</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-blue-600" /> Two-factor authentication</CardTitle>
          <CardDescription>
            {mfaEnabled
              ? "On. Each login asks for a code from your authenticator app."
              : "Off. Add a code from an authenticator app (Google Authenticator, Authy, 1Password) to every login."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!mfaEnabled && !setup && (
            <Button onClick={startSetup} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Set up two-factor
            </Button>
          )}

          {!mfaEnabled && setup && (
            <form onSubmit={confirmSetup} className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <img src={setup.qr} alt="QR code for your authenticator app" className="border rounded-lg" width={200} height={200} />
                <div className="space-y-2 text-sm">
                  <p>1. Scan the QR code with your authenticator app.</p>
                  <p>2. Can't scan? Enter this key instead:</p>
                  <code className="block break-all bg-gray-100 rounded px-2 py-1 font-mono">{setup.secret}</code>
                  <p>3. Enter the 6-digit code the app shows.</p>
                </div>
              </div>
              <div className="max-w-xs space-y-1">
                <Label htmlFor="mfa-code">Code</Label>
                <Input id="mfa-code" inputMode="numeric" maxLength={6} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={busy || code.length !== 6}>Turn on</Button>
                <Button type="button" variant="ghost" onClick={() => setSetup(null)}>Cancel</Button>
              </div>
            </form>
          )}

          {backupCodes && <BackupCodes codes={backupCodes} email={user?.email} onDone={() => setBackupCodes(null)} />}

          {mfaEnabled && !backupCodes && (
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                <LifeBuoy className="h-4 w-4 text-blue-600" /> Backup codes
                {backupStatus && (
                  <span className={`text-xs font-normal ${backupStatus.remaining <= 3 ? "text-amber-700" : "text-gray-500"}`}>
                    {backupStatus.total ? `${backupStatus.remaining} of ${backupStatus.total} left` : "none yet"}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500">Each one signs you in once if you lose your phone. Making new ones cancels the old ones.</p>
              <form onSubmit={regenerate} className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="mfa-regen-code" className="text-xs">Code from your app</Label>
                  <Input id="mfa-regen-code" className="w-32" inputMode="numeric" maxLength={6} value={regenCode}
                    onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, ""))} required />
                </div>
                <Button type="submit" variant="outline" disabled={busy || regenCode.length !== 6}>Get new backup codes</Button>
              </form>
            </div>
          )}

          {mfaEnabled && (
            <form onSubmit={disableMfa} className="grid sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <Label htmlFor="mfa-off-password">Password</Label>
                <Input id="mfa-off-password" type="password" value={disableForm.password}
                  onChange={(e) => setDisableForm((f) => ({ ...f, password: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mfa-off-code">App code or backup code</Label>
                <Input id="mfa-off-code" maxLength={11} value={disableForm.code}
                  onChange={(e) => setDisableForm((f) => ({ ...f, code: e.target.value.replace(/[^0-9a-fA-F-]/g, "") }))} required />
              </div>
              <Button type="submit" variant="destructive" disabled={busy}>Turn off</Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><LogOut className="h-5 w-5 text-blue-600" /> Sessions</CardTitle>
          <CardDescription>Lost a device or shared a password? End every session at once.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={signOutEverywhere}>Sign out of all devices</Button>
        </CardContent>
      </Card>

      <YourData role={user?.role} onErased={() => { logout(); navigate("/login"); }} />
    </div>
  );
}

// Download a copy of your personal data; customers can also erase their account
function YourData({ role, onErased }) {
  const [erasing, setErasing] = useState(false);
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    try {
      await downloadFile("/api/user/me/data-export", "licentic-my-data.json");
    } catch (err) {
      toast.error(errorMessage(err, "Could not prepare your data"));
    }
  };

  const erase = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/user/me/erase", form);
      toast.success(data.message || "Your account has been erased");
      onErased();
    } catch (err) {
      toast.error(errorMessage(err, "Could not erase your account"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><FileDown className="h-5 w-5 text-blue-600" /> Your data</CardTitle>
        <CardDescription>
          Download everything we hold about you{role === "customer" ? ", or erase your account" : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button variant="outline" onClick={exportData}><FileDown /> Download my data</Button>

        {role === "customer" && !erasing && (
          <div>
            <Button variant="ghost" className="text-red-600" onClick={() => setErasing(true)}>
              <Trash2 /> Erase my account
            </Button>
          </div>
        )}

        {role === "customer" && erasing && (
          <form onSubmit={erase} className="space-y-3 border border-red-200 rounded-lg p-4 bg-red-50">
            <p className="text-sm text-red-800">
              This removes your name, email and billing details and signs you out everywhere. It can't be undone.
              Invoices are kept for the period GST law requires. Any live license must have ended first.
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="erase-password">Password</Label>
                <Input id="erase-password" type="password" value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="erase-confirm">Type DELETE to confirm</Label>
                <Input id="erase-confirm" value={form.confirm}
                  onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} required />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="destructive" disabled={busy || form.confirm !== "DELETE"}>
                {busy && <Loader2 className="animate-spin" />} Erase account
              </Button>
              <Button type="button" variant="ghost" onClick={() => setErasing(false)}>Cancel</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
