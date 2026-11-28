import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { KeyRound, LogOut, Loader2, FileDown, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { downloadFile } from "@/lib/payments";
import TwoFactorCard from "@/components/security/TwoFactorCard";

const errorMessage = (err, fallback) =>
  err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;

export default function SecurityPage() {
  const navigate = useNavigate();
  const { user, login, token, logout } = useAuth();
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

      <TwoFactorCard user={user} onEnabledChange={(on) => on !== !!user?.mfaEnabled && login({ ...user, mfaEnabled: on }, token)} />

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
