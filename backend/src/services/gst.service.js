/**
 * GST invoicing (India):
 * - consecutive invoice and credit-note numbers per organization and financial year
 *   (e.g. INV/2026-27/00042), allocated inside the payment's DB transaction so a
 *   rolled-back payment never leaves a gap
 * - CGST + SGST for intra-state supply, IGST for inter-state, by place of supply
 * - SAC 997331: licensing services for the right to use computer software
 */
import Counter from "../models/counter.model.js";
import Organization from "../models/organization.model.js";
import User from "../models/user.model.js";
import { GST_RATE, round2 } from "./pricing.service.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

export const SAC_CODE = "997331";

// Indian financial year: April to March, written "2026-27"
export const financialYear = (date = new Date()) => {
  const d = new Date(date);
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};

const nextNumber = async ({ tenantId, kind, prefix, date, session }) => {
  const fy = financialYear(date);
  const counter = await Counter.findOneAndUpdate(
    { _id: `${tenantId}:${kind}:${fy}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session }
  );
  return `${prefix}/${fy}/${String(counter.seq).padStart(5, "0")}`;
};

/**
 * Splits the GST on a taxable value by place of supply. When the buyer's state is
 * unknown (typical B2C), the supplier's state is the place of supply: intra-state.
 */
export const splitGst = ({ taxableValue, gstAmount, supplierStateCode, buyerStateCode }) => {
  const gst = gstAmount ?? round2(taxableValue * GST_RATE);
  const placeOfSupply = buyerStateCode || supplierStateCode || null;
  const interState = !!(supplierStateCode && placeOfSupply && supplierStateCode !== placeOfSupply);

  if (interState) return { placeOfSupply, interState, cgst: 0, sgst: 0, igst: round2(gst) };
  const half = round2(gst / 2);
  return { placeOfSupply, interState, cgst: half, sgst: round2(gst - half), igst: 0 };
};

/**
 * Gives a paid transaction its invoice number and tax breakdown (idempotent:
 * an existing number is kept). Call inside the payment's DB transaction.
 */
export const issueInvoice = async (transaction, session = null) => {
  if (transaction.tax?.sacCode && transaction.invoiceNumber) return transaction;

  const [org, buyer] = await withoutTenantScope(() =>
    Promise.all([
      Organization.findById(transaction.tenantId).lean(),
      User.findById(transaction.userId).select("name email orgName gstin stateCode billingAddress").lean(),
    ])
  );

  const date = transaction.invoiceDate || new Date();
  if (!transaction.invoiceNumber) {
    transaction.invoiceNumber = await nextNumber({
      tenantId: transaction.tenantId,
      kind: "INV",
      prefix: org?.invoicePrefix || "INV",
      date,
      session,
    });
  }
  transaction.invoiceDate = date;

  const split = splitGst({
    taxableValue: transaction.subtotal || 0,
    gstAmount: transaction.gstAmount,
    supplierStateCode: org?.stateCode,
    buyerStateCode: buyer?.stateCode,
  });

  transaction.tax = {
    sacCode: SAC_CODE,
    rate: GST_RATE * 100,
    supplierName: org?.legalName || org?.name || null,
    supplierGstin: org?.gstin || null,
    supplierStateCode: org?.stateCode || null,
    supplierAddress: org?.address || null,
    buyerName: buyer?.orgName || buyer?.name || null,
    buyerGstin: buyer?.gstin || null,
    buyerAddress: buyer?.billingAddress || null,
    ...split,
  };
  return transaction;
};

// Numbers the credit note that documents a full refund. Call inside the refund's DB transaction.
export const issueCreditNote = async (transaction, session = null) => {
  if (transaction.creditNoteNumber) return transaction;
  const org = await withoutTenantScope(() => Organization.findById(transaction.tenantId).lean());
  const date = new Date();
  transaction.creditNoteNumber = await nextNumber({
    tenantId: transaction.tenantId,
    kind: "CN",
    prefix: `${org?.invoicePrefix || "INV"}-CN`,
    date,
    session,
  });
  transaction.creditNoteDate = date;
  return transaction;
};
