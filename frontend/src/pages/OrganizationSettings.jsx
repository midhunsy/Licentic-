import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Building2, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import API from "@/api/axiosInstance";

const FIELDS = ["name", "legalName", "gstin", "stateCode", "address", "invoicePrefix"];

// The company's own organization: name and the details printed on GST invoices
export default function OrganizationSettings() {
  const [org, setOrg] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    API.get("/api/organization/me")
      .then(({ data }) => {
        setOrg(data.organization);
        setForm(Object.fromEntries(FIELDS.map((f) => [f, data.organization[f] || ""])));
      })
      .catch((err) => toast.error(err.response?.data?.message || "Could not load organization"));
  }, []);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = Object.fromEntries(FIELDS.filter((f) => form[f] !== "").map((f) => [f, form[f]]));
      const { data } = await API.patch("/api/organization/me", payload);
      setOrg(data.organization);
      // Show what the server stored (e.g. the state code it takes from the GSTIN)
      setForm(Object.fromEntries(FIELDS.map((f) => [f, data.organization[f] || ""])));
      toast.success("Saved");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  if (!org) return <div className="p-6"><Loader2 className="animate-spin h-4 w-4" /></div>;

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Organization</h1>
        <p className="text-sm text-gray-500">
          Organization ID <code>{org.slug}</code>. Users who belong to several organizations enter this ID at login.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-blue-600" /> Invoice details</CardTitle>
          <CardDescription>Printed on every GST invoice and credit note. The GSTIN's first two digits set your state for CGST/SGST vs IGST.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label htmlFor="org-name">Display name</Label>
              <Input id="org-name" value={form.name} onChange={set("name")} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="org-legal">Legal name</Label>
              <Input id="org-legal" value={form.legalName} onChange={set("legalName")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="org-gstin">GSTIN</Label>
              <Input id="org-gstin" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} placeholder="27ABCDE1234F1Z5" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="org-state">State code</Label>
              <Input id="org-state" value={form.stateCode} onChange={set("stateCode")} placeholder="27" maxLength={2} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="org-address">Registered address</Label>
              <Textarea id="org-address" value={form.address} onChange={set("address")} rows={3} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="org-prefix">Invoice prefix</Label>
              <Input id="org-prefix" value={form.invoicePrefix} onChange={(e) => setForm((f) => ({ ...f, invoicePrefix: e.target.value.toUpperCase() }))} maxLength={8} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Save</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
