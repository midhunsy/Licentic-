import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2, ShieldCheck, AlertTriangle, Eye, EyeOff, KeyRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import PasswordRules from "@/components/PasswordRules";
import { passwordOk } from "@/lib/passwordPolicy";

const ROLE = { company: "Organization owner", staff: "Staff", distributor: "Distributor", channel_partner: "Channel partner", customer: "Customer", admin: "Platform admin" };

// /accept-invite/:token — the person chooses their own password and is signed in
export default function AcceptInvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    API.get(`/api/user/invite/${token}`)
      .then(({ data }) => !cancelled && setInvite(data))
      .catch((err) => !cancelled && setError(err.response?.data?.message || "This invitation link isn't valid"));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const ok = invite && passwordOk(form.password, invite) && form.password === form.confirm;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post(`/api/user/invite/${token}`, { password: form.password });
      if (data.signedIn) {
        login(data.user, data.token);
        navigate("/", { replace: true });
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not set your password");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-indigo-50 px-4 py-10 sm:py-16">
      <div className="max-w-md mx-auto">
        <Card className="shadow-lg">
          <CardContent className="p-6 sm:p-8">
            {!invite && !error && <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>}

            {error && (
              <div className="text-center py-6 space-y-3">
                <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
                <p className="text-gray-800">{error}</p>
                <Button asChild variant="outline"><Link to="/login">Go to sign in</Link></Button>
              </div>
            )}

            {invite && !error && (
              <form onSubmit={submit} className="space-y-5">
                <div className="space-y-1">
                  <div className="h-11 w-11 rounded-xl bg-sky-600 text-white flex items-center justify-center"><KeyRound className="h-5 w-5" /></div>
                  <h1 className="text-2xl font-bold text-gray-900 pt-2">Welcome, {invite.name.split(" ")[0]}</h1>
                  <p className="text-sm text-gray-600">
                    Choose a password for <b>{invite.email}</b>
                    {invite.organization ? <> at {invite.organization}</> : null} ({ROLE[invite.role] || invite.role}).
                  </p>
                </div>
                <label className="block text-sm text-gray-700 space-y-1">New password
                  <div className="relative">
                    <Input type={show ? "text" : "password"} autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pr-10" />
                    <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400" aria-label={show ? "Hide password" : "Show password"}>
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <PasswordRules password={form.password} email={invite.email} name={invite.name} />
                </label>
                <label className="block text-sm text-gray-700 space-y-1">Type it again
                  <Input type={show ? "text" : "password"} autoComplete="new-password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
                  {form.confirm && form.confirm !== form.password && <span className="text-xs text-red-600">The two don't match yet</span>}
                </label>
                <Button type="submit" className="w-full h-11" disabled={!ok || busy}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Set password and sign in</Button>
                <p className="text-xs text-gray-500 text-center">This link works once and expires {new Date(invite.expiresAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.</p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
