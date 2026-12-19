import { useState } from "react";
import { toast } from "react-toastify";
import { Copy, KeyRound, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import API from "@/api/axiosInstance";

const errorMessage = (err, fallback) =>
  err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;
const day = (value) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : null;

export default function PasskeyCard({ user, onStatusChange }) {
  const enabled = !!user?.passkeyEnabled;
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceMessage, setReplaceMessage] = useState("");
  const [revokeOpen, setRevokeOpen] = useState(false);

  const generate = async (confirmed = false) => {
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/passkey/generate", confirmed ? { confirm: true } : {});
      setReplaceOpen(false);
      setSecret(data.passkey);
      onStatusChange?.({
        passkeyEnabled: true,
        passkeyCreatedAt: data.passkeyCreatedAt,
        passkeyLastUsedAt: null,
      });
      toast.success(data.message || "Passkey generated");
    } catch (err) {
      if (err.response?.status === 409 && !confirmed) {
        setReplaceMessage(err.response?.data?.message || "Replace your existing Passkey?");
        setReplaceOpen(true);
      } else {
        toast.error(errorMessage(err, "Could not generate a Passkey"));
      }
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/passkey/revoke");
      setRevokeOpen(false);
      onStatusChange?.({
        passkeyEnabled: false,
        passkeyCreatedAt: null,
        passkeyLastUsedAt: null,
      });
      toast.success(data.message || "Passkey revoked");
    } catch (err) {
      toast.error(errorMessage(err, "Could not revoke the Passkey"));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      toast.success("Passkey copied");
    } catch {
      toast.error("Couldn't copy; select the Passkey and copy it by hand");
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-600" /> Passkey
          </CardTitle>
          <CardDescription>
            A unique Licentic secret you can use with your email instead of your password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {enabled ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                  Active
                </span>
                <span className="text-sm text-gray-600">Your account can sign in with a Passkey.</span>
              </div>
              <div className="grid gap-1 text-xs text-gray-500 sm:grid-cols-2">
                <span>Created: {day(user?.passkeyCreatedAt) || "Not available"}</span>
                <span>Last used: {day(user?.passkeyLastUsedAt) || "Never"}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={busy} onClick={() => generate(false)}>
                  {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Regenerate Passkey
                </Button>
                <Button variant="destructive" disabled={busy} onClick={() => setRevokeOpen(true)}>
                  <Trash2 /> Revoke Passkey
                </Button>
              </div>
            </div>
          ) : (
            <Button disabled={busy} onClick={() => generate(false)}>
              {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Generate Passkey
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!secret} onOpenChange={(open) => !open && setSecret("")}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Save your Passkey now</DialogTitle>
            <DialogDescription>
              This is the only time your Passkey will be shown.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Copy it and keep it somewhere safe. It cannot be recovered after you close this dialog.
            </p>
            <code className="block break-all rounded-lg border bg-gray-50 p-3 font-mono text-sm select-all">{secret}</code>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={copy}><Copy /> Copy</Button>
            <Button onClick={() => setSecret("")}>I&apos;ve saved it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={replaceOpen} onOpenChange={setReplaceOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your Passkey?</AlertDialogTitle>
            <AlertDialogDescription>{replaceMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => generate(true)}>
              {busy ? <Loader2 className="animate-spin" /> : null} Replace Passkey
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke your Passkey?</AlertDialogTitle>
            <AlertDialogDescription>
              Passkey sign-in will stop working immediately. Your password and authenticator apps are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={revoke}>
              {busy ? <Loader2 className="animate-spin" /> : null} Revoke Passkey
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
