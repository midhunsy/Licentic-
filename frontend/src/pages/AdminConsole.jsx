import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Building2, Loader2, Plus, BarChart3, ScrollText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";

const errorMessage = (err, fallback) =>
  err.response?.data?.message || err.response?.data?.errors?.[0] || fallback;
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const EMPTY_FORM = { name: "", gstin: "", ownerName: "", ownerEmail: "" };

// Platform admin: organizations (tenants) and the daily platform summary
export default function AdminConsole() {
  const [orgs, setOrgs] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [created, setCreated] = useState(null); // { org, owner, temporaryPassword }
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);

  const loadOrgs = useCallback(async () => {
    try {
      const { data } = await API.get("/api/organizations");
      setOrgs(data.organizations || []);
    } catch (err) {
      toast.error(errorMessage(err, "Could not load organizations"));
      setOrgs([]);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await API.get("/api/admin/daily-summary/latest");
      setSummary(data.data);
    } catch {
      setSummary(null);
    }
  }, []);

  useEffect(() => {
    loadOrgs();
    loadSummary();
  }, [loadOrgs, loadSummary]);

  const createOrg = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/organizations", {
        name: form.name,
        gstin: form.gstin || undefined,
        owner: { name: form.ownerName, email: form.ownerEmail },
      });
      setCreated(data);
      setForm(EMPTY_FORM);
      loadOrgs();
      toast.success("Organization created");
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the organization"));
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (org, status) => {
    if (status === "suspended" && !window.confirm(`Suspend ${org.name}? Its users will be locked out.`)) return;
    try {
      await API.patch(`/api/organizations/${org._id}`, { status });
      loadOrgs();
    } catch (err) {
      toast.error(errorMessage(err, "Could not change the status"));
    }
  };

  const generateSummary = async () => {
    try {
      await API.post("/api/admin/daily-summary/generate");
      toast.success("Summary generated");
    } catch (err) {
      toast.error(errorMessage(err, "Summary generated, but the email could not be sent"));
    }
    loadSummary();
  };

  const metrics = summary?.metrics || {};

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Platform admin</h1>
          <p className="text-sm text-gray-500">Organizations on the platform and the daily summary.</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/activity"><ScrollText /> Activity log</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-blue-600" /> Daily summary</CardTitle>
          <CardDescription>{summary ? `Latest: ${new Date(summary.date).toDateString()}` : "No summary yet."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><div className="text-gray-500">Active licenses</div><div className="text-xl font-semibold">{metrics.totalActive ?? "—"}</div></div>
              <div><div className="text-gray-500">Expiring in 7 days</div><div className="text-xl font-semibold">{metrics.expiringIn7Days ?? "—"}</div></div>
              <div><div className="text-gray-500">Revenue (day)</div><div className="text-xl font-semibold">{inr(metrics.dailyRevenue)}</div></div>
              <div><div className="text-gray-500">New users (24 h)</div><div className="text-xl font-semibold">{metrics.newUsersLast24h ?? "—"}</div></div>
            </div>
          )}
          <Button variant="outline" onClick={generateSummary}>Generate now</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-blue-600" /> Organizations</CardTitle>
          <CardDescription>Each organization's data is isolated. Suspending one locks out all its users.</CardDescription>
        </CardHeader>
        <CardContent>
          {orgs === null ? (
            <Loader2 className="animate-spin h-4 w-4" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Organization ID</TableHead>
                  <TableHead>GSTIN</TableHead>
                  <TableHead className="text-right">Users</TableHead>
                  <TableHead className="text-right">Active licenses</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {orgs.map((o) => (
                  <TableRow key={o._id}>
                    <TableCell className="font-medium">{o.name}{o.isDefault && <span className="text-xs text-gray-500"> (default)</span>}</TableCell>
                    <TableCell><code className="text-xs">{o.slug}</code></TableCell>
                    <TableCell>{o.gstin || "—"}</TableCell>
                    <TableCell className="text-right">{o.stats?.users ?? 0}</TableCell>
                    <TableCell className="text-right">{o.stats?.activeLicenses ?? 0}</TableCell>
                    <TableCell>
                      <Badge className={o.status === "active" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>{o.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {!o.isDefault && (o.status === "active"
                        ? <Button size="sm" variant="ghost" onClick={() => setStatus(o, "suspended")}>Suspend</Button>
                        : <Button size="sm" variant="ghost" onClick={() => setStatus(o, "active")}>Reactivate</Button>)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5 text-blue-600" /> New organization</CardTitle>
          <CardDescription>Creates the organization and its owner. The owner gets a temporary password and must change it at first login.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={createOrg} className="grid md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label htmlFor="org-name">Organization name</Label>
              <Input id="org-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="org-gstin">GSTIN (optional)</Label>
              <Input id="org-gstin" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="27ABCDE1234F1Z5" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="owner-name">Owner name</Label>
              <Input id="owner-name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="owner-email">Owner email</Label>
              <Input id="owner-email" type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} required />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Create organization</Button>
            </div>
          </form>

          {created && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm space-y-1">
              <p className="font-medium">{created.organization.name} is ready (ID <code>{created.organization.slug}</code>).</p>
              <p>Owner: {created.owner.email}. Temporary password, shown once (also emailed if email is configured):</p>
              <code className="block bg-white border rounded px-2 py-1 font-mono">{created.temporaryPassword}</code>
              <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>Done</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
