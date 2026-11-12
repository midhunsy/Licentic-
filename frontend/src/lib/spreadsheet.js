// Reads a CSV or Excel file in the browser into rows of { heading: value }, and writes CSV files.

// Excel adds this mark at the start of a CSV, and needs it to read a CSV as UTF-8
const BOM = String.fromCharCode(0xfeff);

// CSV with quotes, doubled quotes, line breaks inside quotes, a BOM, and comma/semicolon/tab
// separators (Excel uses ";" in some regions)
export const parseCsv = (text) => {
  const src = String(text || "").startsWith(BOM) ? String(text).slice(1) : String(text || ""); // Excel's byte-order mark
  const firstLine = src.split(/\r?\n/, 1)[0] || "";
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch] += 1;
  }
  const [best, seen] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const sep = seen > 0 ? best : ",";

  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

const cellText = (v) => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
};

// First non-empty row = headings; fully empty rows are dropped
const toObjects = (matrix) => {
  const rows = matrix.map((r) => r.map(cellText));
  const start = rows.findIndex((r) => r.some((c) => c !== ""));
  if (start < 0) return { headings: [], rows: [] };
  const headings = rows[start].map((h) => h.trim());
  const out = [];
  for (const r of rows.slice(start + 1)) {
    if (!r.some((c) => c !== "")) continue;
    const obj = {};
    headings.forEach((h, i) => {
      if (h) obj[h] = r[i] ?? "";
    });
    out.push(obj);
  }
  return { headings: headings.filter(Boolean), rows: out };
};

export const readSpreadsheet = async (file) => {
  const name = (file?.name || "").toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { default: readXlsxFile } = await import("read-excel-file");
    return toObjects(await readXlsxFile(file));
  }
  if (name.endsWith(".xls")) throw new Error("Old .xls files can't be read. In Excel, use Save As → Excel Workbook (.xlsx) or CSV.");
  if (name.endsWith(".csv") || name.endsWith(".txt") || file?.type === "text/csv") return toObjects(parseCsv(await file.text()));
  throw new Error("Choose a .csv or .xlsx file");
};

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (headings, rows) => [headings.map(csvCell).join(","), ...rows.map((r) => headings.map((h) => csvCell(r[h])).join(","))].join("\r\n");

export const downloadText = (text, filename, type = "text/csv;charset=utf-8") => {
  const url = URL.createObjectURL(new Blob([BOM + text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
