/**
 * Bulk import and export (dashboard → Bulk import).
 *
 *   POST /api/bulk/:type/preview   { rows: [{column: value}], sendInvites }  check every row, write nothing
 *   POST /api/bulk/:type/import    same body: do each row; one bad row never stops the others
 *   GET  /api/bulk/customers/export  customers as CSV, in the import template's columns
 *
 * :type is customers | partners | allocations. Rows are read in the browser from CSV or Excel.
 */
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { recordAudit } from "../services/audit.service.js";
import { partnerNetwork } from "../services/partnerScope.service.js";
import { inviteStatus } from "../services/invite.service.js";
import { stateName } from "../utils/zones.js";
import { MAX_ROWS, importAllocations, importCustomers, importPartners, summarize } from "../services/bulkImport.service.js";

const IMPORTERS = { customers: importCustomers, partners: importPartners, allocations: importAllocations };

const run = (dryRun) =>
  catchAsync(async (req, res, next) => {
    const importer = IMPORTERS[req.params.type];
    if (!importer) return next(new ApiError(404, "Import customers, partners or allocations"));
    const rows = req.body?.rows;
    if (!Array.isArray(rows) || rows.length === 0) return next(new ApiError(400, "The file has no rows under its headings"));
    if (rows.length > MAX_ROWS) return next(new ApiError(400, `At most ${MAX_ROWS} rows per file. Split it and import the parts one after another.`));
    if (rows.some((r) => !r || typeof r !== "object" || Array.isArray(r))) return next(new ApiError(400, "Each row must be a set of column values"));

    const results = await importer(req, rows, { dryRun, sendInvites: req.body?.sendInvites !== false });
    const summary = summarize(results);
    if (!dryRun) {
      await recordAudit({
        action: `bulk.import_${req.params.type}`,
        entityType: "import",
        entityLabel: `${req.params.type}: ${summary.done} done, ${summary.exists} already there, ${summary.errors} errors`,
        after: summary,
        req,
      });
    }
    sendResponse(res, 200, dryRun ? "Preview" : "Imported", { summary, results });
  });

export const previewImport = run(true);
export const runImport = run(false);

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // no spreadsheet formulas
  return `"${safe.replace(/"/g, '""')}"`;
};

export const exportCustomers = catchAsync(async (req, res) => {
  const filter = { role: "customer", isDeleted: { $ne: true } };
  if (["distributor", "channel_partner"].includes(req.user.role)) {
    filter._id = { $in: [...(await partnerNetwork({ _id: req.user.userid, role: req.user.role }))] };
  }
  const customers = await User.find(filter)
    .select("name email orgName gstin stateCode createdAt invite passwordChangedAt addedBy isDefaultPassword")
    .sort({ createdAt: -1 })
    .limit(20_000)
    .lean();
  const counts = new Map(
    (await License.aggregate([
      { $match: { ownerUserId: { $in: customers.map((c) => c._id) }, status: { $in: ["active", "queued"] } } },
      { $group: { _id: "$ownerUserId", n: { $sum: 1 } } },
    ])).map((x) => [String(x._id), x.n])
  );
  const head = ["name", "email", "organization", "gstin", "state", "active_licenses", "signed_up", "added_on"];
  const lines = customers.map((c) =>
    [
      c.name,
      c.email,
      c.orgName,
      c.gstin,
      stateName(c.stateCode),
      counts.get(String(c._id)) || 0,
      ["pending", "expired"].includes(inviteStatus(c)) ? "invited" : "yes",
      new Date(c.createdAt).toISOString().slice(0, 10),
    ].map(csvCell).join(",")
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.status(200).send("﻿" + [head.join(","), ...lines].join("\r\n"));
});
