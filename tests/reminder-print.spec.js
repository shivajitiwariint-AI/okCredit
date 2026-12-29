import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  button,
  nav,
  shot,
  download,
  date,
  ledger,
} from "./helpers/auth";
import ExcelJS from "exceljs";
import fs from "node:fs";
async function pdfText(path) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    data: new Uint8Array(fs.readFileSync(path)),
    isEvalSupported: false,
  });
  const doc = await task.promise;
  const strings = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    strings.push(...(await page.getTextContent()).items.map((x) => x.str));
  }
  await task.destroy();
  return strings.join(" ").replace(/\s+/g, " ");
}
async function sheet(path) {
  const w = new ExcelJS.Workbook();
  await w.xlsx.readFile(path);
  return w.worksheets[0];
}
test("R01 Call and WhatsApp compose locally without sending", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", "1200.01");
  await expect(p.locator(".call")).toHaveAttribute("href", "tel:9800000101");
  await p.evaluate(() => {
    window.open = (url) => (window.composed = url);
  });
  await button(p, "WhatsApp reminder").click();
  const url = new URL(await p.evaluate(() => window.composed));
  expect(url.pathname).toBe("/919800000101");
  expect(url.searchParams.get("text")).toContain("₹1,200.01");
});
test("R02 Party statement PDF and XLSX contents, upload PDF and verify preview", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", "1300.25", {
    mode: "Bank Transfer",
    ref: "BT101",
    note: "Chai invoice",
  });
  await add(p, "Received", 300);
  const path = await download(p, "Download PDF statement", "statement.pdf");
  const text = await pdfText(path);
  for (const part of [
    "Lotus Market",
    "Chai invoice",
    "BT101",
    "₹1,000.25",
    "Bank Transfer",
  ])
    expect(text).toContain(part);
  const x = await sheet(await download(p, "Export Excel", "statement.xlsx"));
  expect(x.rowCount).toBe(5);
  expect(x.getCell("A2").value).toContain("Net ₹1,000.25");
  expect(x.getCell("I4").value).toBe(300);
  expect(x.getCell("I5").value).toBe(1300.25);
  await add(p, "Given", 1, { file: path });
  const src = await p.getByText("Preview PDF").getAttribute("href");
  const r = await p.request.get(src);
  expect(r.headers()["content-type"]).toBe("application/pdf");
  expect((await r.body()).equals(fs.readFileSync(path))).toBe(true);
});
test("R03 Read-only reporting, filters, exports, navigation and highlight", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", 1000, {
    mode: "Cheque",
    note: "Excluded item",
    date: date(-45),
  });
  await add(p, "Received", "456.78", {
    mode: "UPI",
    note: "Cinnamon",
    ref: "UPI-87",
  });
  await nav(p, "Parties");
  await addParty(p, "Indigo Mill", "Supplier");
  await open(p, "Indigo Mill");
  await add(p, "Given", 200, { mode: "Other" });
  await nav(p, "Transactions");
  const rows = p.locator(".history-row");
  await expect(rows).toHaveCount(3);
  await expect(p.locator(".card strong")).toHaveText([
    "₹743.22",
    "₹1,200",
    "₹456.78",
  ]);
  await expect(
    p.locator(
      'dialog,.entry-actions,[aria-label="Edit entry"],[aria-label="Delete entry"]',
    ),
  ).toHaveCount(0);
  await expect(p.getByText(/add transaction/i)).toHaveCount(0);
  await shot(p, "history");
  await button(p, "Given").click();
  await expect(rows).toHaveCount(2);
  await p.getByLabel("All categories").selectOption("Supplier");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Indigo Mill");
  await button(p, "Clear filters").click();
  for (const period of ["Today", "This week", "This month"]) {
    await p.getByLabel("All dates").selectOption(period);
    await expect(rows).toHaveCount(2);
  }
  await p.getByLabel("All dates").selectOption("Custom date range");
  await p.getByLabel("From", { exact: true }).fill(date(-50));
  await p.getByLabel("To", { exact: true }).fill(date(-40));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Excluded item");
  await button(p, "Clear filters").click();
  await p.getByLabel("All parties").selectOption({ index: 2 });
  await expect(rows).toHaveCount(2);
  await p.getByLabel("All categories").selectOption("Customer");
  await p.getByLabel("All payment modes").selectOption("UPI");
  await button(p, "Received").click();
  await p.getByLabel("Search").fill("UPI-87");
  await expect(rows).toHaveCount(1);
  await expect(p.locator(".card strong")).toHaveText([
    "−₹456.78",
    "₹0",
    "₹456.78",
  ]);
  await shot(p, "filtered-history");
  const x = await sheet(await download(p, "Export Excel", "filtered.xlsx"));
  expect(x.rowCount).toBe(4);
  expect(x.getCell("I4").value).toBe(456.78);
  expect(x.getCell("L4").value).toBe("Cinnamon");
  expect(x.getCell("A2").value).toContain("Net −₹456.78");
  const text = await pdfText(await download(p, "Export PDF", "filtered.pdf"));
  expect(text).toContain("Cinnamon");
  expect(text).toContain("₹456.78");
  expect(text).not.toMatch(/Indigo Mill|Excluded item/);
  await rows.click();
  await expect(p.locator(".highlighted")).toContainText("Cinnamon");
  await expect(p.locator(".posting")).toHaveCount(2);
  await p.getByLabel("Search").fill("Excluded");
  await expect(p.locator(".posting")).toHaveCount(1);
  await p.getByLabel("Search").fill("");
  await p.getByLabel("From", { exact: true }).fill(date(-5));
  await expect(p.locator(".posting")).toHaveCount(1);
  await expect(p.locator(".posting")).toContainText("Balance ₹543.22");
  await button(p, "Back to transactions").click();
  await expect(rows).toHaveCount(1);
  await expect(p.getByLabel("Search")).toHaveValue("UPI-87");
});
