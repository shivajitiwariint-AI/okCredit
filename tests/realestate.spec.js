import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  fillEntry,
  dialog,
  button,
  save,
  nav,
  ledger,
  download,
  date,
  png,
  post,
  randomUUID,
} from "./helpers/auth";
import { sql, balances } from "./helpers/db-reset";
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

test("RE01 contacts, purposes, net funds, edit/delete, filters and exports", async ({
  page: p,
}) => {
  const u = await register(p, "RE Test User");
  await addParty(p, "Sunrise Properties");
  await open(p, "Sunrise Properties");

  await fillEntry(p, "Received", "500000", {
    counterparty: "Amit Sharma",
    mobile: "9876543210",
    purpose: "Booking Amount",
    project: "Sunrise Heights",
    mode: "UPI",
    ref: "AMT-001",
    note: "Booking amount",
  });
  await save(p);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹5,00,000");

  await fillEntry(p, "Given", "50000", {
    counterparty: "Rajesh Kumar",
    purpose: "Broker Commission",
    project: "Sunrise Heights",
    mode: "Cash",
    ref: "RK-1",
  });
  await save(p);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹4,50,000");

  await fillEntry(p, "Given", "300000", {
    counterparty: "Suresh Yadav",
    purpose: "Land Owner Payment",
    project: "Sunrise Heights",
    mode: "Bank Transfer",
    ref: "SY-1",
  });
  await save(p);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹1,50,000");

  const amitEntry = p.locator(".posting").filter({ hasText: "Amit Sharma" }).first();
  await expect(amitEntry).toContainText("Received from: Amit Sharma");
  await expect(amitEntry).toContainText("Booking Amount");
  await expect(amitEntry).toContainText("Sunrise Heights");

  await fillEntry(p, "Received", "1000", {
    counterparty: "Amit",
    purpose: "Installment",
    project: "Sunrise Heights",
    mode: "UPI",
  });
  await expect(
    dialog(p).getByRole("option", { name: /Amit Sharma/ }),
  ).toBeVisible();
  await dialog(p).getByRole("option", { name: /Amit Sharma/ }).click();
  await save(p);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹1,51,000");

  const [amitContact] = await sql(
    "SELECT id FROM contacts WHERE user_id=? AND name='Amit Sharma'",
    [u.id],
  );
  const amitEntries = await sql(
    "SELECT counterparty_id FROM transactions WHERE user_id=? AND counterparty_name='Amit Sharma' ORDER BY amount DESC",
    [u.id],
  );
  expect(amitEntries.length).toBe(2);
  expect(new Set(amitEntries.map((e) => e.counterparty_id)).size).toBe(1);
  expect(amitEntries[0].counterparty_id).toBe(amitContact.id);

  const rajesh = p.locator(".posting").filter({ hasText: "Rajesh Kumar" }).first();
  await rajesh.getByLabel("Edit entry").click();
  await p.locator("#amount").fill("60000");
  await p.locator("#purpose").selectOption({ label: "Contractor Payment" });
  await save(p);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹1,41,000");
  await expect(
    p.locator(".posting").filter({ hasText: "Rajesh Kumar" }).first(),
  ).toContainText("Contractor Payment");

  const suresh = p.locator(".posting").filter({ hasText: "Suresh Yadav" }).first();
  p.once("dialog", (d) => d.accept());
  await suresh.getByLabel("Delete entry").click();
  await expect(p.locator(".funds-bar strong")).toHaveText("₹4,41,000");
  await expect(
    p.locator(".posting").filter({ hasText: "Suresh Yadav" }),
  ).toHaveCount(0);

  await nav(p, "Transactions");
  await expect(p.locator(".funds-bar strong")).toHaveText("₹4,41,000");

  await p.getByLabel("All persons").selectOption("Rajesh Kumar");
  await expect(p.locator(".history-row")).toHaveCount(1);
  await expect(p.locator(".history-row").first()).toContainText(
    "Contractor Payment",
  );
  await expect(p.locator(".history-row").first()).toContainText("₹60,000");
  await p.getByRole("button", { name: "Clear filters", exact: true }).click();

  await p.getByLabel("All purposes").selectOption("Contractor Payment");
  await expect(p.locator(".history-row")).toHaveCount(1);
  await p.getByRole("button", { name: "Clear filters", exact: true }).click();

  await p.getByLabel("All projects").selectOption("Sunrise Heights");
  await expect(p.locator(".history-row")).toHaveCount(3);
  await p.getByRole("button", { name: "Clear filters", exact: true }).click();

  const dates = p.locator(".filter-bar input[type=date]");
  await dates.nth(0).fill(date());
  await dates.nth(1).fill(date());
  await expect(p.locator(".history-row")).toHaveCount(3);
  await p.getByRole("button", { name: "Clear filters", exact: true }).click();

  await p.locator(".tabs").getByRole("button", { name: "Given", exact: true }).click();
  await expect(p.locator(".history-row")).toHaveCount(1);
  await p.getByRole("button", { name: "All transactions", exact: true }).click();

  const pdfPath = await download(p, "Export PDF", "realestate.pdf");
  const text = await pdfText(pdfPath);
  for (const part of [
    "Amit Sharma",
    "Rajesh Kumar",
    "Booking Amount",
    "Installment",
    "Contractor Payment",
    "Sunrise Heights",
    "₹5,00,000",
    "₹60,000",
  ])
    expect(text).toContain(part);

  const xlsxPath = await download(p, "Export Excel", "realestate.xlsx");
  const x = await sheet(xlsxPath);
  const headers = [];
  for (let i = 1; i <= 14; i++) headers.push(x.getCell(3, i).value);
  expect(headers).toEqual([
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
  ]);
  expect(x.getCell(4, 4).value).toBe("Amit Sharma");
  expect(x.getCell(4, 6).value).toBe("Installment");
  expect(x.getCell(4, 7).value).toBe("Sunrise Heights");
  expect(x.getCell(4, 9).value).toBe(1000);
  expect(x.getCell(4, 14).value).toBe(-501000);

  expect((await balances(u.id))[0].balance).toBeDefined();
});

test("RE02 multi-user isolation and legacy transaction compatibility", async ({
  page: p,
  browser,
}) => {
  const a = await register(p, "Isolation Alice");
  await addParty(p, "Alice Property");
  await open(p, "Alice Property");
  await fillEntry(p, "Received", "250000", {
    counterparty: "Bob Contact",
    purpose: "Property Payment",
    project: "Project A",
    mobile: "9000000001",
  });
  await save(p);
  await fillEntry(p, "Received", "1000", {
    counterparty: "Bob Contact",
    purpose: "Installment",
    file: await png(),
  });
  await save(p);

  const aData = await ledger(p);
  const aParty = aData.data.find((x) => x.name === "Alice Property");
  const fileEntry = aData.data
    .flatMap((x) => x.entries)
    .find((t) => t.attachment);
  expect(fileEntry).toBeTruthy();

  const context = await browser.newContext();
  const b = await context.newPage();
  await register(b, "Isolation Bob");
  const bLedger = await b.request.get("/api/ledger").then((r) => r.json());
  const bJson = JSON.stringify(bLedger);
  expect(bJson).not.toContain("Alice Property");
  expect(bJson).not.toContain("Bob Contact");
  expect(bJson).not.toContain("Project A");

  const denied = await post(b, {
    action: "addEntry",
    partyId: aParty.id,
    version: bLedger.version,
    entry: {
      type: "Given",
      amount: 1000,
      date: date(),
      note: "cross-tenant",
      paymentMode: "Cash",
      counterpartyName: "Mall",
      counterpartyType: "Individual",
    },
  });
  expect(denied.status()).toBe(404);

  expect((await b.request.get("/api/ledger?file=" + fileEntry.id)).status()).toBe(
    404,
  );
  expect((await p.request.get("/api/ledger?file=" + fileEntry.id)).status()).toBe(
    200,
  );
  await context.close();

  await nav(p, "Parties");
  await addParty(p, "Legacy Customer");
  await open(p, "Legacy Customer");
  const [legacyParty] = await sql(
    "SELECT id FROM parties WHERE user_id=? AND name='Legacy Customer'",
    [a.id],
  );
  const legacyId = randomUUID();
  await sql(
    "INSERT INTO transactions(id,party_id,user_id,type,amount,date,note) VALUES(?,?,?,'Given',25000,?, 'Legacy before contacts')",
    [legacyId, legacyParty.id, a.id, date()],
  );
  await p.reload();
  await open(p, "Legacy Customer");
  await expect(p.locator(".posting")).toHaveCount(1);
  await expect(p.locator(".posting")).toContainText("₹250");

  await nav(p, "Transactions");
  await p.getByLabel("All persons").selectOption("Legacy Customer");
  await expect(p.locator(".history-row")).toHaveCount(1);
  await expect(p.locator(".history-row").first()).toContainText("Legacy Customer");
  await p.getByRole("button", { name: "Parties", exact: true }).click();
  await open(p, "Legacy Customer");

  await p.locator(".posting").first().getByLabel("Edit entry").click();
  await expect(p.locator("#counterparty")).toHaveValue("");
  await p.locator("#counterparty").fill("Legacy Customer");
  await p.locator("#paymentMode").selectOption({ label: "Cash" });
  await p.locator("#purpose").selectOption({ label: "Property Payment" });
  await p.locator("#propertyProject").fill("Legacy Project");
  await save(p);

  const [updated] = await sql(
    "SELECT counterparty_id,counterparty_name,payment_purpose,property_project FROM transactions WHERE id=?",
    [legacyId],
  );
  expect(updated.counterparty_id).toBeTruthy();
  expect(updated.counterparty_name).toBe("Legacy Customer");
  expect(updated.payment_purpose).toBe("Property Payment");
  expect(updated.property_project).toBe("Legacy Project");
  const [legacyContact] = await sql(
    "SELECT id FROM contacts WHERE user_id=? AND name='Legacy Customer'",
    [a.id],
  );
  expect(updated.counterparty_id).toBe(legacyContact.id);
});

test("RE03 mobile layout, autocomplete and duplicate submission", async ({
  page: p,
}) => {
  const u = await register(p, "Mobile User");
  await addParty(p, "Mobile Properties");
  await open(p, "Mobile Properties");

  await p.setViewportSize({ width: 360, height: 900 });
  await fillEntry(p, "Received", "1234.56", {
    counterparty: "Mobile Contact",
    purpose: "Installment",
    project: "Mobile Project",
    mode: "UPI",
  });
  await save(p);
  let overflow = await p.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  for (const width of [390, 768, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await fillEntry(p, "Received", "1234.56", {
      counterparty: "Mobile Contact",
      purpose: "Installment",
      project: "Mobile Project",
      mode: "UPI",
    });
    if (width === 390)
      await expect(p.locator(".contact-list")).toBeVisible();
    await save(p);
    overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await expect(p.locator(".funds-bar strong")).toHaveText("₹4,938.24");
  await expect(p.locator(".posting")).toHaveCount(4);

  await fillEntry(p, "Given", "777", {
    counterparty: "Duplicate Contact",
    purpose: "Other",
  });
  await dialog(p)
    .locator("form")
    .evaluate((f) => {
      f.requestSubmit();
      f.requestSubmit();
    });
  await expect(p.locator(".posting")).toHaveCount(5);
  await expect(p.locator(".funds-bar strong")).toHaveText("₹4,161.24");
  expect(
    (
      await sql(
        "SELECT COUNT(*) c FROM transactions WHERE user_id=? AND counterparty_name='Duplicate Contact'",
        [u.id],
      )
    )[0].c,
  ).toBe(1);
});

test("RE04 validation and custom company purpose", async ({ page: p }) => {
  const u = await register(p, "Validation User");
  await addParty(p, "Validation Properties");
  await open(p, "Validation Properties");
  const before = await ledger(p);

  await p.locator(".entry-actions").getByText("Given", { exact: true }).click();
  await p.locator("#amount").fill("100");
  await p.locator("#paymentMode").selectOption("Cash");
  await button(dialog(p), "Save").click();
  await expect(dialog(p).getByRole("alert")).toContainText(
    "Recipient / sender name is required",
  );
  await button(dialog(p), "Cancel").click();
  await expect(p.locator(".posting")).toHaveCount(0);

  const denied = await post(p, {
    action: "addEntry",
    partyId: before.data[0].id,
    version: before.version,
    entry: {
      type: "Given",
      amount: 100,
      date: date(),
      note: "",
      paymentMode: "Cash",
    },
  });
  expect(denied.status()).toBe(400);

  await fillEntry(p, "Given", "200", {
    counterparty: "Custom Co",
    counterpartyType: "Company",
    purpose: "Other",
    customPurpose: "Society maintenance",
    project: "Proj X",
  });
  await save(p);
  const [row] = await sql(
    "SELECT counterparty_name,payment_purpose,property_project FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 1",
    [u.id],
  );
  expect(row.counterparty_name).toBe("Custom Co");
  expect(row.payment_purpose).toBe("Society maintenance");
  expect(row.property_project).toBe("Proj X");
  const [contact] = await sql(
    "SELECT kind FROM contacts WHERE user_id=? AND name='Custom Co'",
    [u.id],
  );
  expect(contact.kind).toBe("Company");
});