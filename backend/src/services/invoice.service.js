import PDFDocument from "pdfkit";
import Transaction from "../models/transaction.model.js";
import User from "../models/user.model.js";
import Organization from "../models/organization.model.js";
import ApiError from "../utils/ApiError.js";
import { SAC_CODE, splitGst } from "./gst.service.js";
import { GST_RATE } from "./pricing.service.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

// The built-in PDF fonts (Helvetica) have no rupee sign: amounts print as "INR 1,234.00"
const money = (n) =>
  `INR ${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const belowThousand = (n) =>
  n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${belowHundred(n % 100)}` : ""}` : belowHundred(n);

// Indian numbering (lakh, crore), e.g. 5888.20 -> "Five Thousand Eight Hundred Eighty Eight Rupees and Twenty Paise Only"
export const amountInWords = (amount) => {
  const rupees = Math.floor(Number(amount) || 0);
  const paise = Math.round(((Number(amount) || 0) - rupees) * 100);
  const parts = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  const words = `${parts.join(" ") || "Zero"} Rupees`;
  return `${words}${paise ? ` and ${belowHundred(paise)} Paise` : ""} Only`;
};

const STATUS_LABELS = {
  SUCCESS: "Paid",
  PAYMENT_VERIFIED: "Paid",
  REFUNDED: "Refunded",
  REFUND_INITIATED: "Refund in progress",
  PENDING: "Payment pending",
  PROCESSING: "Payment pending",
};

/**
 * Collects everything printed on the document. Older transactions invoiced
 * before GST numbering get their tax split worked out from the organization.
 */
const loadInvoiceData = async (transactionId, kind) => {
  const transaction = await Transaction.findById(transactionId).populate({
    path: "licenseId",
    populate: { path: "licenseTypeId productId" },
  });
  if (!transaction) throw new ApiError(404, "Transaction not found");

  if (kind === "credit-note" && !transaction.creditNoteNumber) {
    throw new ApiError(404, "No credit note has been issued for this transaction");
  }
  if (kind === "invoice" && !["SUCCESS", "PAYMENT_VERIFIED", "REFUNDED", "REFUND_INITIATED"].includes(transaction.status)) {
    throw new ApiError(400, "An invoice is only available once the payment has succeeded");
  }

  const [user, org] = await withoutTenantScope(() =>
    Promise.all([
      User.findById(transaction.userId).lean(),
      Organization.findById(transaction.tenantId).lean(),
    ])
  );
  if (!user) throw new ApiError(400, "User data not found");

  const subtotal = transaction.subtotal || 0;
  const gstAmount = transaction.gstAmount ?? Math.round(subtotal * GST_RATE * 100) / 100;
  const total = transaction.amount || subtotal + gstAmount;

  const tax = transaction.tax?.sacCode
    ? transaction.tax
    : {
        sacCode: SAC_CODE,
        rate: GST_RATE * 100,
        supplierName: org?.legalName || org?.name,
        supplierGstin: org?.gstin,
        supplierStateCode: org?.stateCode,
        supplierAddress: org?.address,
        buyerName: user.orgName || user.name,
        buyerGstin: user.gstin,
        buyerAddress: user.billingAddress,
        ...splitGst({
          taxableValue: subtotal,
          gstAmount,
          supplierStateCode: org?.stateCode,
          buyerStateCode: user.stateCode,
        }),
      };

  return { transaction, user, tax, subtotal, gstAmount, total };
};

const describeLine = (transaction) => {
  const product = transaction.licenseId?.productId?.name || "Software License";
  const plan = transaction.licenseId?.licenseTypeId?.name || "Plan";
  const meta = transaction.upgradeMetadata || {};

  if (transaction.transactionType === "WALLET_TOPUP") {
    const { credit, discount } = transaction.notes?.wallet || {};
    return {
      description: `Prepaid partner credit of Rs. ${Number(credit || 0).toLocaleString("en-IN")}${discount ? ` (${discount}% partner discount)` : ""}`,
      period: "Prepaid",
    };
  }
  if (transaction.transactionType === "USER_LIMIT_UPGRADE") {
    return {
      description: `${product} - ${plan}: additional ${meta.limitLabel ? meta.limitLabel.toLowerCase() : "users"} (${meta.currentUserLimit} to ${meta.newUserLimit})`,
      period: "Seat top-up",
    };
  }
  const kind = transaction.isRenewal ? "renewal" : transaction.isUpgrade ? "upgrade" : "subscription";
  return {
    description: `${product} - ${plan} (${kind})`,
    period: (transaction.billingCycle || "monthly").replace(/^./, (c) => c.toUpperCase()),
  };
};

const COLORS = {
  primary: "#0066CC",
  text: "#1F2937",
  light: "#6B7280",
  muted: "#9CA3AF",
  border: "#E5E7EB",
  band: "#EBF5FF",
  success: "#10B981",
  danger: "#EF4444",
  white: "#FFFFFF",
};

/**
 * Renders a GST tax invoice (or the credit note for a refund) as a PDFKit document.
 * The caller pipes it somewhere and calls end().
 */
export const buildInvoiceDocument = ({ transaction, user, tax, subtotal, gstAmount, total }, kind = "invoice") => {
  const isCreditNote = kind === "credit-note";
  // Small bottom margin so the footer fits on the page
  const doc = new PDFDocument({ margins: { top: 50, left: 50, right: 50, bottom: 20 }, size: "A4" });
  const left = 50;
  const width = doc.page.width - 100;
  const right = left + width;

  // Header band
  doc.rect(0, 0, doc.page.width, 110).fill(COLORS.primary);
  doc.fillColor(COLORS.white).font("Helvetica-Bold").fontSize(26)
    .text(isCreditNote ? "CREDIT NOTE" : "TAX INVOICE", left, 38);
  doc.font("Helvetica").fontSize(9).fillColor("#E0E7FF")
    .text(isCreditNote ? "Issued against a refunded supply" : "Original for recipient", left, 72);

  const metaX = right - 200;
  const metaRows = isCreditNote
    ? [
        ["Credit note no", transaction.creditNoteNumber],
        ["Date", formatDate(transaction.creditNoteDate)],
        ["Against invoice", `${transaction.invoiceNumber || "-"} (${formatDate(transaction.invoiceDate)})`],
      ]
    : [
        ["Invoice no", transaction.invoiceNumber || `DRAFT-${transaction._id.toString().slice(-8).toUpperCase()}`],
        ["Invoice date", formatDate(transaction.invoiceDate || transaction.createdAt)],
      ];
  let y = 30;
  for (const [label, value] of metaRows) {
    doc.font("Helvetica").fontSize(8).fillColor("#E0E7FF").text(label, metaX, y, { width: 200 });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(COLORS.white).text(value, metaX, y + 10, { width: 200 });
    y += 26;
  }

  // Supplier and buyer
  y = 135;
  const colW = width / 2 - 10;
  const party = (title, x, rows) => {
    let py = y;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.primary).text(title, x, py);
    doc.rect(x, py + 13, 40, 1.5).fill(COLORS.primary);
    py += 22;
    for (const [i, row] of rows.filter(Boolean).entries()) {
      doc.font(i === 0 ? "Helvetica-Bold" : "Helvetica").fontSize(i === 0 ? 11 : 9)
        .fillColor(i === 0 ? COLORS.text : COLORS.light)
        .text(row, x, py, { width: colW });
      py = doc.y + 3;
    }
    return py;
  };

  const supplierEnd = party("SUPPLIER", left, [
    tax.supplierName || "Licentic",
    tax.supplierAddress,
    tax.supplierGstin ? `GSTIN: ${tax.supplierGstin}` : "GSTIN: not registered",
    tax.supplierStateCode ? `State code: ${tax.supplierStateCode}` : null,
  ]);
  const buyerEnd = party("BILL TO", left + colW + 20, [
    tax.buyerName || user.name || "Customer",
    user.email,
    tax.buyerAddress,
    tax.buyerGstin ? `GSTIN: ${tax.buyerGstin}` : "Unregistered (B2C)",
    tax.placeOfSupply ? `Place of supply: state code ${tax.placeOfSupply}` : null,
  ]);
  y = Math.max(supplierEnd, buyerEnd) + 18;

  // Line items
  const cols = [
    { label: "DESCRIPTION", x: left + 10, w: 220 },
    { label: "SAC", x: left + 235, w: 55 },
    { label: "PERIOD", x: left + 295, w: 80 },
    { label: "TAXABLE VALUE", x: left + 380, w: width - 390, align: "right" },
  ];
  doc.rect(left, y, width, 26).fill(COLORS.band);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.primary);
  for (const c of cols) doc.text(c.label, c.x, y + 9, { width: c.w, align: c.align || "left" });
  y += 34;

  const line = describeLine(transaction);
  doc.font("Helvetica").fontSize(9).fillColor(COLORS.text);
  doc.text(line.description, cols[0].x, y, { width: cols[0].w });
  const rowEnd = doc.y;
  doc.text(tax.sacCode || SAC_CODE, cols[1].x, y, { width: cols[1].w });
  doc.text(line.period, cols[2].x, y, { width: cols[2].w });
  doc.text(money(subtotal), cols[3].x, y, { width: cols[3].w, align: "right" });
  y = Math.max(rowEnd, y + 12) + 8;

  if (transaction.isUpgrade && transaction.proratedCredit > 0) {
    doc.font("Helvetica-Oblique").fontSize(8).fillColor(COLORS.light)
      .text(`Includes a credit of ${money(transaction.proratedCredit)} for the unused part of the previous plan.`, cols[0].x, y, { width: width - 20 });
    y = doc.y + 6;
  }
  doc.strokeColor(COLORS.border).lineWidth(1).moveTo(left, y).lineTo(right, y).stroke();
  y += 14;

  // Tax summary
  const rate = tax.rate || GST_RATE * 100;
  const summary = [["Taxable value", money(subtotal)]];
  if (tax.interState) {
    summary.push([`IGST @ ${rate}%`, money(tax.igst)]);
  } else {
    summary.push([`CGST @ ${rate / 2}%`, money(tax.cgst)]);
    summary.push([`SGST @ ${rate / 2}%`, money(tax.sgst)]);
  }
  const boxX = right - 250;
  const boxH = summary.length * 18 + 48;
  doc.roundedRect(boxX, y - 6, 250, boxH, 6).fill("#F3F4F6");
  let sy = y + 4;
  for (const [label, value] of summary) {
    doc.font("Helvetica").fontSize(9).fillColor(COLORS.light).text(label, boxX + 12, sy, { width: 120 });
    doc.fillColor(COLORS.text).text(value, boxX + 12, sy, { width: 226, align: "right" });
    sy += 18;
  }
  doc.rect(boxX + 12, sy, 226, 1).fill(COLORS.primary);
  sy += 8;
  doc.font("Helvetica-Bold").fontSize(11).fillColor(COLORS.text)
    .text(isCreditNote ? "Total credited" : "Total", boxX + 12, sy, { width: 120 });
  doc.fillColor(COLORS.primary).text(money(total), boxX + 12, sy, { width: 226, align: "right" });

  // Left of the summary: amount in words and payment details
  doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.light).text("AMOUNT IN WORDS", left, y);
  doc.font("Helvetica").fontSize(9).fillColor(COLORS.text).text(amountInWords(total), left, y + 12, { width: width - 270 });
  let ly = doc.y + 12;
  const payment = [
    ["Order ID", transaction.orderId],
    ["Payment ID", transaction.transactionId],
    ["Reverse charge", "No"],
  ];
  for (const [label, value] of payment) {
    if (!value) continue;
    doc.font("Helvetica").fontSize(8).fillColor(COLORS.light).text(`${label}: `, left, ly, { continued: true })
      .fillColor(COLORS.text).text(value);
    ly = doc.y + 2;
  }

  y = Math.max(y + boxH, ly) + 20;
  const status = isCreditNote ? "Refunded" : STATUS_LABELS[transaction.status] || "Payment failed";
  const statusColor = ["Paid", "Refunded"].includes(status) ? (status === "Paid" ? COLORS.success : COLORS.light) : COLORS.danger;
  doc.roundedRect(left, y, 140, 26, 5).fill(statusColor);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(COLORS.white).text(status, left, y + 8, { width: 140, align: "center" });

  // Footer
  const footerY = doc.page.height - 90;
  doc.strokeColor(COLORS.border).lineWidth(1).moveTo(left, footerY).lineTo(right, footerY).stroke();
  doc.font("Helvetica-Oblique").fontSize(8).fillColor(COLORS.muted)
    .text(`This is a computer-generated ${isCreditNote ? "credit note" : "invoice"} and does not require a signature.`, left, footerY + 12, { width, align: "center" });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(COLORS.primary)
    .text("THANK YOU FOR YOUR BUSINESS", left, footerY + 30, { width, align: "center" });

  return doc;
};

/**
 * Streams the invoice (kind "invoice") or credit note (kind "credit-note") PDF.
 */
export const generateInvoicePdf = async (transactionId, res, kind = "invoice") => {
  const data = await loadInvoiceData(transactionId, kind);
  const number = kind === "credit-note" ? data.transaction.creditNoteNumber : data.transaction.invoiceNumber || data.transaction._id;
  const filename = `${kind === "credit-note" ? "CreditNote" : "Invoice"}-${String(number).replace(/[^\w-]+/g, "-")}.pdf`;

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=${filename}`);

  const doc = buildInvoiceDocument(data, kind);
  doc.pipe(res);
  doc.end();
};
