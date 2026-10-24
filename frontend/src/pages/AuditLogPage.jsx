import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, ScrollText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import API from "@/api/axiosInstance";

const AREAS = [
  ["", "All activity"],
  ["license.", "Licenses"],
  ["license_request.", "Suspension requests"],
  ["payment.", "Payments and refunds"],
  ["plan.", "Plans"],
  ["product.", "Products"],
  ["user.", "Users"],
  ["auth.", "Sign-in and security"],
  ["api_key.", "API keys"],
  ["organization.", "Organization"],
  ["partner_application.", "Partner program"],
];

const details = (entry) => {
  const parts = [entry.after, entry.meta].filter(Boolean).map((o) => JSON.stringify(o));
  return parts.join(" ").slice(0, 160);
};

// Read-only, append-only trail of who changed what
export default function AuditLogPage() {
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const fetchPage = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (area) params.set("action", area);
      const { data: res } = await API.get(`/api/audit-logs?${params}`);
      return res;
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load the audit log");
      return { entries: [], pagination: { page: 1, totalPages: 0, total: 0 } };
    }
  }, [area, page]);

  useEffect(() => {
    let cancelled = false;
    fetchPage().then((res) => {
      if (!cancelled) setData(res);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPage]);

  const { entries = [], pagination = {} } = data || {};

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Audit log</h1>
        <p className="text-sm text-gray-500">Every sensitive change, who made it and when. Entries can't be edited or deleted.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><ScrollText className="h-5 w-5 text-blue-600" /> Activity</CardTitle>
              <CardDescription>{pagination.total ?? 0} entries</CardDescription>
            </div>
            <select
              aria-label="Filter by area"
              className="border rounded-md h-9 px-2 bg-white text-sm"
              value={area}
              onChange={(e) => { setArea(e.target.value); setPage(1); }}
            >
              {AREAS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!data ? <Loader2 className="animate-spin h-4 w-4" /> : entries.length === 0 ? (
            <p className="text-sm text-gray-500">Nothing recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e._id}>
                    <TableCell>{new Date(e.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                    <TableCell>{e.actorId?.name || e.actorRole || "system"}{e.actorId?.role ? <span className="text-xs text-gray-500"> ({e.actorId.role})</span> : null}</TableCell>
                    <TableCell><code className="text-xs">{e.action}</code></TableCell>
                    <TableCell className="text-xs text-gray-600 whitespace-normal max-w-md">{details(e)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page} of {pagination.totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
