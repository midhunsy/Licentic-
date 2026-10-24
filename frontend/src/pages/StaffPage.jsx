import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Copy, Loader2, Pencil, UsersRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;
const MODULE_SHORT = {
  products: "Products",
  licenses: "Licenses",
  partners: "Partners",
  users: "Users",
  payments: "Payments",
  support: "Support",
  reports: "Reports",
  settings: "Settings",
};

function ModulePicker({ modules, value, onChange, idPrefix }) {
  const toggle = (key) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);
  return (
    <div className="grid sm:grid-cols-2 gap-2">
      {modules.map((m) => (
        <label key={m.key} htmlFor={`${idPrefix}-${m.key}`} className="flex items-start gap-2 rounded-md border p-2 text-sm cursor-pointer hover:bg-gray-50">
          <input id={`${idPrefix}-${m.key}`} type="checkbox" className="mt-0.5" checked={value.includes(m.key)} onChange={() => toggle(m.key)} />
          <span>
            <span className="font-medium">{MODULE_SHORT[m.key] || m.key}</span>
            <span className="block text-xs text-gray-500">{m.label}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

// Organization employees with access to selected parts of the dashboard (owner only)
export default function StaffPage() {
  const [staff, setStaff] = useState(null);
  const [modules, setModules] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", permissions: [] });
  const [created, setCreated] = useState(null); // { email, temporaryPassword }
  const [editing, setEditing] = useState(null); // { id, permissions }
  const [busy, setBusy] = useState(false);

  const fetchStaff = useCallback(async () => {
    try {
      const { data } = await API.get("/api/organization/staff");
      return { staff: data.staff || [], modules: data.modules || [] };
    } catch (err) {
      toast.error(errorMessage(err, "Could not load staff"));
      return { staff: [], modules: [] };
    }
  }, []);

  const apply = (result) => {
    setStaff(result.staff);
    setModules(result.modules);
  };
  const load = useCallback(() => fetchStaff().then(apply), [fetchStaff]);

  useEffect(() => {
    let cancelled = false;
    fetchStaff().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchStaff]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.permissions.length) {
      toast.error("Pick at least one section");
      return;
    }
    setBusy(true);
    try {
      const { data } = await API.post("/api/organization/staff", form);
      setCreated({ email: data.staff.email, temporaryPassword: data.temporaryPassword });
      setForm({ name: "", email: "", permissions: [] });
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not add the staff member"));
    } finally {
      setBusy(false);
    }
  };

  const savePermissions = async () => {
    try {
      await API.patch(`/api/organization/staff/${editing.id}`, { permissions: editing.permissions });
      toast.success("Access updated. It applies on their next action.");
      setEditing(null);
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not update access"));
    }
  };

  const setActive = async (member, active) => {
    if (!active && !window.confirm(`Deactivate ${member.name}? They are signed out everywhere at once.`)) return;
    try {
      await API.post(`/api/organization/staff/${member._id}/${active ? "reactivate" : "deactivate"}`);
      toast.success(active ? "Staff member reactivated" : "Staff member deactivated");
      load();
    } catch (err) {
      toast.error(errorMessage(err, "Could not change the account"));
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed; select the password and copy it manually");
    }
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Staff</h1>
        <p className="text-sm text-gray-500">
          Give employees access to the parts of the dashboard they need. They act on your organization's data;
          the audit log records who did what. Only you can manage staff.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UsersRound className="h-5 w-5 text-blue-600" /> Add a staff member</CardTitle>
          <CardDescription>They receive a temporary password by email and choose their own at first sign-in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={create} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="staff-name">Name</Label>
                <Input id="staff-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={3} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="staff-email">Email</Label>
                <Input id="staff-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Sections they can use</Label>
              <ModulePicker idPrefix="new" modules={modules} value={form.permissions} onChange={(permissions) => setForm({ ...form, permissions })} />
            </div>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Add staff member</Button>
          </form>

          {created && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm space-y-2">
              <p className="font-medium">
                Temporary password for {created.email}. It was also emailed; it's shown only once here in case email isn't set up.
              </p>
              <div className="flex gap-2">
                <code className="flex-1 break-all bg-white border rounded px-2 py-1 font-mono">{created.temporaryPassword}</code>
                <Button size="sm" variant="outline" onClick={copyPassword}><Copy /> Copy</Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>Done</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Staff members</CardTitle>
        </CardHeader>
        <CardContent>
          {staff === null ? <Loader2 className="animate-spin h-4 w-4" /> : staff.length === 0 ? (
            <p className="text-sm text-gray-500">No staff yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Access</TableHead>
                  <TableHead>2FA</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((s) => (
                  <TableRow key={s._id}>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-gray-500">{s.email}</div>
                    </TableCell>
                    <TableCell className="max-w-sm">
                      {editing?.id === s._id ? (
                        <div className="space-y-2">
                          <ModulePicker idPrefix={s._id} modules={modules} value={editing.permissions} onChange={(permissions) => setEditing({ ...editing, permissions })} />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={savePermissions}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {(s.permissions || []).map((p) => <Badge key={p} className="bg-blue-50 text-blue-700">{MODULE_SHORT[p] || p}</Badge>)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{s.mfaEnabled ? "On" : "Off"}</TableCell>
                    <TableCell>
                      {s.isDeleted
                        ? <Badge className="bg-gray-100 text-gray-600">deactivated</Badge>
                        : s.mustChangePassword
                          ? <Badge className="bg-amber-100 text-amber-800">invited</Badge>
                          : <Badge className="bg-green-100 text-green-800">active</Badge>}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {!s.isDeleted && editing?.id !== s._id && (
                        <Button size="sm" variant="ghost" onClick={() => setEditing({ id: s._id, permissions: s.permissions || [] })}><Pencil /> Access</Button>
                      )}
                      {s.isDeleted
                        ? <Button size="sm" variant="ghost" onClick={() => setActive(s, true)}>Reactivate</Button>
                        : <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setActive(s, false)}>Deactivate</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
