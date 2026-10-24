import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { toast } from "react-toastify";
import { ShieldCheck, KeyRound, LogOut, Loader2, FileDown, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";

const errorMessage = (err, fallback) =>
  err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;

export default function SecurityPage() {
  const navigate = useNavigate();
  const { user, login, token, logout } = useAuth();
  const [mfaEnabled, setMfaEnabled] = useState(!!user?.mfaEnabled);
  const [setup, setSetup] = useState(null); // { secret, otpauthUrl, qr }
  const [code, setCode] = useState("");
  const [disableForm, setDisableForm] = useState({ password: "", code: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    API.get("/api/auth/me")
      .then(({ data }) => setMfaEnabled(!!data.user?.mfaEnabled))
      .catch(() => {});
  }, []);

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
      await API.post("/api/auth/mfa/enable", { code });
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

          {mfaEnabled && (
            <form onSubmit={disableMfa} className="grid sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <Label htmlFor="mfa-off-password">Password</Label>
                <Input id="mfa-off-password" type="password" value={disableForm.password}
                  onChange={(e) => setDisableForm((f) => ({ ...f, password: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mfa-off-code">Current code</Label>
                <Input id="mfa-off-code" inputMode="numeric" maxLength={6} value={disableForm.code}
                  onChange={(e) => setDisableForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, "") }))} required />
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
