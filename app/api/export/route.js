import {protectedRoute,requireActiveAccess} from "../../../lib/access";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { ledger } from "../../../lib/ledger";
import {
  money,
  totals,
  transactionRows,
  time,
  balance,
  openingBalance,
  status,
} from "../../../lib/finance";

const headers = [
  "Date",
  "Time",
  "Party",
  "Counterparty",
  "Mobile",
  "Payment purpose",
  "Property / project",
  "Type",
  "Amount",
  "Payment mode",
  "Reference",
  "Note",
  "Attachment",
  "Running balance",
];
function values({ x, t, running }) {
  return [
    t.date,
    time(t),
    x.name,
    t.counterpartyName || x.name,
    t.counterpartyMobile || "",
    t.paymentPurpose || "",
    t.propertyProject || "",
    t.type,
    t.amount,
    t.paymentMode || "Unspecified",
    t.reference,
    t.note,
    t.attachment ? "Yes" : "",
    running,
  ];
}
async function excel(title, summary, rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Transactions", {
    views: [{ state: "frozen", ySplit: 3 }],
  });
  sheet.columns = [14, 10, 22, 24, 18, 22, 24, 12, 16, 18, 18, 18, 40, 18].map(
    (width) => ({ width }),
  );
  for (const line of [title, summary]) {
    sheet.addRow([line]);
    sheet.mergeCells(sheet.rowCount, 1, sheet.rowCount, 14);
  }
  sheet.addRow(headers);
  for (const item of rows) {
    const row = sheet.addRow(values(item));
    for (const n of [9, 14]) {
      const cell = row.getCell(n);
      cell.value = cell.value / 100;
      cell.numFmt = '"₹"#,##0.00;[Red]-"₹"#,##0.00';
    }
    row.alignment = { vertical: "middle", wrapText: true };
  }
  for (const i of [1, 2, 3]) {
    const row = sheet.getRow(i);
    row.height = 25;
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: i === 3 ? "FF35375A" : "FF5743DF" },
    };
  }
  return workbook.xlsx.writeBuffer();
}
async function pdf(title, summary, rows) {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 32 });
  const chunks = [];
  const out = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const font = "C:/Windows/Fonts/Nirmala.ttc";
  const unicode = existsSync(font);
  if (unicode) doc.font(font, "NirmalaUI");
  else doc.font("Helvetica");
  const printable = (s) => unicode ? s : s.replaceAll("₹", "INR ").replaceAll("−", "-");
  // All fourteen columns must fit between the landscape A4 margins.
  const widths = [49, 37, 54, 64, 52, 64, 59, 40, 62, 61, 45, 70, 44, 69];
  let y;
  function heading() {
    doc.fillColor("#5743df").fontSize(16).text(title, 32, 25, { width: 772 });
    doc
      .fillColor("#202849")
      .fontSize(10)
      .text(printable(summary), 32, doc.y + 5);
    y = doc.y + 12;
    doc.rect(30, y, 781, 32).fill("#5144ce");
    let x = 34;
    doc.fillColor("white").fontSize(8);
    headers.forEach((label, i) => {
      doc.text(i === 12 ? "File" : label, x, y + 6, { width: widths[i] - 4 });
      x += widths[i];
    });
    y += 34;
  }
  heading();
  for (const row of rows) {
    const base = values(row).map((v) =>
      typeof v === "number" ? printable(money(v)) : v || "—",
    );
    const note = Array.from((base[11] || "").replace(/\s+/g, " "));
    const chunks = [];
    if (note.length) chunks.push(note.splice(0, 460).join(""));
    while (note.length) chunks.push(note.splice(0, 460).join(""));
    for (const chunk of chunks.length ? chunks : [""]) {
      const fields = base.map((s, i) => (i === 11 ? chunk : s));
      const height =
        Math.max(
          ...fields.map((s, i) =>
            doc.heightOfString(s, { width: widths[i] - 6 }),
          ),
        ) + 16;
      if (y + height > 555) {
        doc.addPage();
        heading();
      }
      let x = 34;
      fields.forEach((s, i) => {
        doc
          .fillColor(
            i === 7
              ? row.t.type === "Given"
                ? "#ad284c"
                : "#007955"
              : "#202849",
          )
          .text(s, x, y + 7, { width: widths[i] - 6 });
        x += widths[i];
      });
      y += height;
      doc.moveTo(32, y).lineTo(808, y).strokeColor("#d9deee").stroke();
    }
  }
  doc.end();
  return out;
}
export const GET=protectedRoute(requireActiveAccess,async(req,user)=>{
  const { format, partyId, kind, mode, type, from, to, query, version, person, purpose, project } =
    Object.fromEntries(req.nextUrl.searchParams);
  if (!["xlsx", "pdf"].includes(format))
    return new Response("Invalid format", { status: 400 });
  const snapshot = await ledger(user.id);
  const party = snapshot.data.find((x) => x.id === partyId);
  if (partyId && !party)
    return new Response("Party unavailable", { status: 404 });
  if (version !== undefined && String(snapshot.version) !== version)
    return new Response("Ledger changed. Refresh before exporting.", {
      status: 409,
    });
  const rows = transactionRows(
    snapshot.data,
    {
      partyId,
      kind,
      mode,
      type,
      from,
      to,
      query,
      person,
      purpose,
      project,
    },
    !party,
  );
  const { given, received, net } = totals(rows.map((r) => r.t));
  const opening = party ? openingBalance(party) : 0;
  const title =
    "Digital Khata  /  " +
    (party ? party.name + "  ·  " + party.kind : "Transaction history");
  const summary = [
    rows.length + " entries",
    party &&
      opening &&
      "Opening balance " + money(Math.abs(opening)) + " " + status(opening),
    "Given " + money(given),
    "Received " + money(received),
    "Net " + money(net),
    party &&
      "Current balance " +
        money(Math.abs(balance(party))) +
        " " +
        status(balance(party)),
  ]
    .filter(Boolean)
    .join("     •     ");
  const isPdf = format === "pdf";
  const bytes = await (isPdf ? pdf : excel)(title, summary, rows);
  return new Response(bytes, {
    headers: {
      "Content-Type": isPdf
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="khata-' +
        (party ? "statement" : "transactions") +
        "." +
        format +
        '"',
      "Cache-Control": "private, no-store",
    },
  });
});
