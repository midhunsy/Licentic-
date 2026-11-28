import { useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  FileSpreadsheet, Upload, Download, Loader2, CheckCircle2, AlertCircle, CircleDot, FileDown, X, RefreshCw,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/kit";
import { useAuth } from "@/context/AuthContext";
import { effectiveRole } from "@/lib/access";
import { downloadFile } from "@/lib/payments";
import { readSpreadsheet, toCsv, downloadText } from "@/lib/spreadsheet";

// What each import expects; the first row of the file holds these headings
const KINDS = {
  customers: {
    label: "Customers",
    blurb: "Add many customers at once. Anyone already a customer is left as they are.",
    columns: [
      ["name", true, "Asha Verma", "3 or more characters"],
      ["email", true, "asha@example.com", "Their login; one account per email"],
      ["organization", false, "Verma Traders", "Company name"],
      ["gstin", false, "27AAPFU0939F1ZV", "Sets the state too"],
      ["state", false, "Maharashtra", "Name or GST code (27)"],
    ],
    examples: [
      { name: "Asha Verma", email: "asha@example.com", organization: "Verma Traders", gstin: "27AAPFU0939F1ZV", state: "" },
      { name: "Rahul Mehta", email: "rahul@example.com", organization: "", gstin: "", state: "Gujarat" },
    ],
  },
  partners: {
    label: "Partners",
    companyOnly: true,
    blurb: "Add distributors and channel partners. Put distributors above the channel partners who work under them.",
    columns: [
      ["name", true, "North Distribution", "3 or more characters"],
      ["email", true, "north@example.com", "Their login"],
      ["role", true, "distributor", "distributor or channel partner"],
      ["distributor_email", false, "north@example.com", "For a channel partner: who they work under"],
      ["organization", false, "North Distribution Pvt Ltd", ""],
      ["gstin", false, "", ""],
      ["state", false, "Delhi", "Name or GST code"],
    ],
    examples: [
      { name: "North Distribution", email: "north@example.com", role: "distributor", distributor_email: "", organization: "North Distribution Pvt Ltd", gstin: "", state: "Delhi" },
      { name: "Pune Tech", email: "pune@example.com", role: "channel partner", distributor_email: "north@example.com", organization: "Pune Tech Solutions", gstin: "", state: "Maharashtra" },
    ],
  },
  allocations: {
    label: "License allocations",
    blurb: "Give licenses from your pools. With a name, someone new is added as a customer first. A customer who already has an active license for the product is refused (one active license per customer per product).",
    columns: [
      ["email", true, "asha@example.com", "Customer or partner"],
      ["name", false, "Asha Verma", "Only to add a new customer"],
      ["product", true, "GeoTrack", "Name or product code"],
      ["plan", true, "Professional", "Plan name as in License Types"],
      ["billing_period", false, "yearly", "monthly, quarterly, half-yearly or yearly (default yearly)"],
      ["units", false, "1", "Customers get 1; partners any number"],
      ["days", false, "", "Organization only: any length in days instead of the period, e.g. 7 for a trial"],
      ["end_date", false, "", "Organization only: or the day it ends, e.g. 2027-03-31"],
    ],
    examples: [
      { email: "asha@example.com", name: "Asha Verma", product: "GeoTrack", plan: "Professional", billing_period: "yearly", units: "1", days: "", end_date: "" },
      { email: "ravi@example.com", name: "Ravi Kumar", product: "GeoTrack", plan: "Free Trial", billing_period: "", units: "1", days: "7", end_date: "" },
      { email: "pune@example.com", name: "", product: "GeoTrack", plan: "Starter", billing_period: "yearly", units: "10", days: "", end_date: "" },
    ],
  },
};

const STATUS = {
  ready: ["Ready", "bg-sky-50 text-sky-700", CircleDot],
  done: ["Done", "bg-emerald-50 text-emerald-700", CheckCircle2],
  exists: ["Already there", "bg-gray-100 text-gray-600", CheckCircle2],
  error: ["Error", "bg-red-50 text-red-700", AlertCircle],
};

function ResultTable({ results, onlyErrors }) {
  const shown = onlyErrors ? results.filter((r) => r.status === "error") : results;
  return (
    <div className="max-h-[28rem] overflow-auto rounded-lg border border-gray-100">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-gray-50 text-left text-xs text-gray-500">
          <tr>
            <th className="px-3 py-2 font-medium">Row</th>
            <th className="px-3 py-2 font-medium">Email</th>
            <th className="px-3 py-2 font-medium">Result</th>
            <th className="px-3 py-2 font-medium">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {shown.map((r) => {
            const [label, tone, Icon] = STATUS[r.status] || STATUS.error;
            return (
              <tr key={r.row}>
                <td className="px-3 py-2 tabular-nums text-gray-500">{r.row}</td>
                <td className="px-3 py-2 text-gray-900">{r.email || "–"}</td>
                <td className="px-3 py-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}><Icon className="h-3.5 w-3.5" />{label}</span>
                </td>
                <td className="px-3 py-2 text-gray-700">{r.message}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function BulkImportPage() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  const kinds = Object.entries(KINDS).filter(([, k]) => !k.companyOnly || role === "company");
  const [kind, setKind] = useState(kinds[0][0]);
  const [file, setFile] = useState(null); // { name, headings, rows }
  const [sendInvites, setSendInvites] = useState(true);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(null); // "reading" | "checking" | "importing"
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const spec = KINDS[kind];

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setOnlyErrors(false);
    if (inputRef.current) inputRef.current.value = "";
  };
  const switchKind = (k) => {
    setKind(k);
    reset();
  };

  const check = async (parsed, invites = sendInvites) => {
    setBusy("checking");
    setResult(null);
    try {
      const { data } = await API.post(`/api/bulk/${kind}/preview`, { rows: parsed.rows, sendInvites: invites });
      setPreview(data);
      setOnlyErrors(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not check the file");
    } finally {
      setBusy(null);
    }
  };

  const pick = async (f) => {
    if (!f) return;
    setBusy("reading");
    setPreview(null);
    setResult(null);
    try {
      const parsed = await readSpreadsheet(f);
      if (!parsed.rows.length) throw new Error("The file has headings but no rows under them");
      const required = spec.columns.filter(([, req]) => req).map(([c]) => c);
      const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      const have = new Set(parsed.headings.map(norm));
      const missing = required.filter((c) => !have.has(c));
      if (missing.length) toast.warn(`The file has no ${missing.join(", ")} column. Rows will be checked anyway; download the template to see the expected headings.`);
      const next = { name: f.name, ...parsed };
      setFile(next);
      setBusy(null);
      await check(next);
    } catch (err) {
      setBusy(null);
      toast.error(err.message || "Could not read the file");
    }
  };

  const doImport = async () => {
    setBusy("importing");
    try {
      const { data } = await API.post(`/api/bulk/${kind}/import`, { rows: file.rows, sendInvites });
      setResult(data);
      setOnlyErrors(false);
      toast.success(`${data.summary.done} done${data.summary.errors ? `, ${data.summary.errors} with errors` : ""}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setBusy(null);
    }
  };

  const template = () => {
    const headings = spec.columns.map(([c]) => c);
    downloadText(toCsv(headings, spec.examples), `licentic-${kind}-template.csv`);
  };

  // The rows that failed, with the reason, to fix and upload again
  const downloadErrors = (results) => {
    const bad = new Map(results.filter((r) => r.status === "error").map((r) => [r.row, r.message]));
    const rows = file.rows.map((r, i) => ({ row: i + 2, data: r })).filter((x) => bad.has(x.row)).map((x) => ({ ...x.data, error: bad.get(x.row) }));
    downloadText(toCsv([...file.headings, "error"], rows), `licentic-${kind}-errors.csv`);
  };

  const shown = result || preview;
  const summary = shown?.summary;
  const canImport = preview && !result && preview.summary.ready > 0;
  const exportButtons = useMemo(() => {
    const items = [["Customers", () => downloadFile("/api/bulk/customers/export", `customers-${new Date().toISOString().slice(0, 10)}.csv`)]];
    if (["company"].includes(role)) items.push(["Partners", () => downloadFile("/api/reports/partners?format=csv", `partners-${new Date().toISOString().slice(0, 10)}.csv`)]);
    items.push(["Licenses", () => downloadFile("/api/reports/licenses?format=csv", `licenses-${new Date().toISOString().slice(0, 10)}.csv`)]);
    return items;
  }, [role]);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader
        icon={FileSpreadsheet}
        title="Bulk import"
        description="Add customers, partners or license allocations from a spreadsheet instead of one by one. You see what will happen to every row before anything is saved."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500">Export:</span>
            {exportButtons.map(([label, fn]) => (
              <Button key={label} variant="outline" size="sm" onClick={() => fn().catch(() => toast.error("Could not export"))}><FileDown /> {label}</Button>
            ))}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2" role="tablist">
        {kinds.map(([k, s]) => (
          <button
            key={k}
            role="tab"
            aria-selected={kind === k}
            onClick={() => switchKind(k)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${kind === k ? "border-sky-600 bg-sky-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* Step 1: template */}
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">1. Fill in the template</h2>
              <p className="text-sm text-gray-500">{spec.blurb}</p>
            </div>
            <Button variant="outline" size="sm" onClick={template}><Download /> Template</Button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="py-1.5 font-medium">Column</th>
                <th className="py-1.5 font-medium">Example</th>
                <th className="py-1.5 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {spec.columns.map(([c, req, ex, note]) => (
                <tr key={c}>
                  <td className="py-1.5 font-mono text-xs text-gray-900">{c}{req && <span className="ml-1 text-red-600" title="Required">*</span>}</td>
                  <td className="py-1.5 text-xs text-gray-600">{ex}</td>
                  <td className="py-1.5 text-xs text-gray-500">{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-gray-500"><span className="text-red-600">*</span> required. Up to 1,000 rows per file; CSV or Excel (.xlsx). Column names may differ a little (e.g. “Email address”, “Company”).</p>
        </div>

        {/* Step 2: upload */}
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-gray-900">2. Upload it</h2>
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${dragging ? "border-sky-500 bg-sky-50" : "border-gray-200 hover:border-sky-300 hover:bg-gray-50"}`}
          >
            {busy === "reading" || busy === "checking" ? <Loader2 className="h-7 w-7 animate-spin text-sky-600" /> : <Upload className="h-7 w-7 text-sky-600" />}
            <span className="text-sm font-medium text-gray-900">
              {busy === "reading" ? "Reading the file…" : busy === "checking" ? "Checking every row…" : file ? file.name : "Drop a CSV or Excel file here, or click to choose"}
            </span>
            {file && !busy && <span className="text-xs text-gray-500">{file.rows.length} row{file.rows.length === 1 ? "" : "s"} · click to choose another file</span>}
            <input ref={inputRef} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {kind !== "partners" || role === "company" ? (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-sky-600"
                checked={sendInvites}
                onChange={(e) => {
                  setSendInvites(e.target.checked);
                  if (file && !result) check(file, e.target.checked);
                }}
              />
              <span>Email an invitation to everyone new, so they choose their own password. <span className="text-gray-500">Off: send it later from User Management.</span></span>
            </label>
          ) : null}
          {file && (
            <Button variant="ghost" size="sm" onClick={reset}><X /> Clear</Button>
          )}
        </div>
      </div>

      {/* Step 3: preview and import */}
      {summary && (
        <div data-surface className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">{result ? "Done" : "3. Check and import"}</h2>
              <p className="text-sm text-gray-500">{result ? "Each row was handled on its own; rows with errors changed nothing." : "Nothing has been saved yet."}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {!result && <span className="rounded-full bg-sky-50 px-2.5 py-1 font-semibold text-sky-700">{summary.ready} ready</span>}
              {result && <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">{summary.done} done</span>}
              <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">{summary.exists} already there</span>
              <span className={`rounded-full px-2.5 py-1 font-semibold ${summary.errors ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-600"}`}>{summary.errors} error{summary.errors === 1 ? "" : "s"}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canImport && (
              <Button onClick={doImport} disabled={busy === "importing"}>
                {busy === "importing" ? <Loader2 className="animate-spin" /> : <Upload />}
                {busy === "importing" ? "Importing…" : `Import ${summary.ready} row${summary.ready === 1 ? "" : "s"}`}
              </Button>
            )}
            {!result && summary.errors > 0 && <span className="text-xs text-gray-500">Rows with errors are skipped. Fix them in the file and upload it again, or import the rest now.</span>}
            {summary.errors > 0 && (
              <>
                <Button variant="outline" size="sm" onClick={() => setOnlyErrors((v) => !v)}>{onlyErrors ? "Show all rows" : "Show only errors"}</Button>
                <Button variant="outline" size="sm" onClick={() => downloadErrors(shown.results)}><Download /> Rows with errors</Button>
              </>
            )}
            {result && <Button variant="outline" size="sm" onClick={reset}><RefreshCw /> Import another file</Button>}
          </div>

          <ResultTable results={shown.results} onlyErrors={onlyErrors} />
        </div>
      )}
    </div>
  );
}
