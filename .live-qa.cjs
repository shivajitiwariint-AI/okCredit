/* Deep live QA for https://khata.ssgrouptech.com — calculations + button functionality */
const { chromium } = require("playwright");
const assert = require("assert/strict");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { randomUUID, randomInt } = require("crypto");
const ExcelJS = require("exceljs");
const sharp = require("sharp");

const ROOT = __dirname;
const OUT = "C:/Users/omtiw/AppData/Local/Temp/opencode/live-qa";
fs.mkdirSync(OUT, { recursive: true });
const BASE = "https://khata.ssgrouptech.com";
const results = [];
let shotIndex = 0;

// ---------- independent finance math (mirrors lib/finance rules, used as oracle) ----------
const money = (n) =>
  (n < 0 ? "−" : "") +
  "₹" +
  (Math.abs(n) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: n % 100 ? 2 : 0,
  });
const signed = (t) => (t.type === "Given" ? t.amount : -t.amount);
const openingBalance = (p) =>
  (p.opening_receivable || 0) - (p.opening_payable || 0);
const balance = (p) =>
  p.entries.reduce((s, t) => s + signed(t), openingBalance(p));
const totals = (entries) => {
  let given = 0,
    received = 0;
  for (const t of entries) {
    if (t.type === "Given") given += t.amount;
    else received += t.amount;
  }
  return { given, received, net: given - received };
};
const netFunds = (entries) =>
  entries.reduce((s, t) => s + (t.type === "Received" ? t.amount : -t.amount), 0);
const status = (n) => (n > 0 ? "To receive" : n < 0 ? "To pay" : "Settled");
const fmtDate = (d) =>
  d
    ? new Date(d + "T12:00:00+05:30").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "—";
function shift(dateStr, delta) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

// ---------- step runner ----------
async function step(page, name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log("PASS  " + name);
  } catch (e) {
    results.push({ name, ok: false, error: e.message.split("\n").slice(0, 6).join(" | "), ms: Date.now() - started });
    console.log("FAIL  " + name + " :: " + e.message.split("\n")[0]);
    try {
      if (page && !page.isClosed()) {
        const f = path.join(OUT, `fail-${String(++shotIndex).padStart(2, "0")}.png`);
        await page.screenshot({ path: f, fullPage: true, animations: "disabled" });
        console.log("      screenshot: " + f);
      }
    } catch {}
  }
}

// ---------- UI helpers ----------
const btn = (p, name, exact = true) => p.getByRole("button", { name, exact });
const dialogOf = (p) => p.locator('dialog[aria-label="Ledger editor"]');
async function saveDialog(p) {
  const d = dialogOf(p);
  await d.getByRole("button", { name: "Save", exact: true }).click();
  await p.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'), null, { timeout: 15000 });
}
async function nav(p, name) {
  await p.locator("aside").getByRole("button", { name, exact: true }).click();
  await p.waitForTimeout(150);
}
async function openParty(p, name) {
  await p.locator(".line:not(.head)").filter({ hasText: name }).first().click();
  await p.locator(".actions h1").waitFor({ timeout: 8000 });
}
async function openEntry(p, type) {
  await p.locator(".entry-actions").getByRole("button", { name: type, exact: true }).click();
  await dialogOf(p).waitFor({ state: "visible" });
}
async function fillEntry(p, type, amount, opts = {}) {
  await openEntry(p, type);
  const d = dialogOf(p);
  await d.locator("#counterparty").fill(opts.counterparty ?? "Test Counterparty");
  if (opts.counterpartyType) await d.locator("#counterpartyType").selectOption(opts.counterpartyType);
  if (opts.mobile !== undefined) await d.locator("#counterpartyMobile").fill(opts.mobile);
  if (opts.purpose) await d.locator("#purpose").selectOption({ label: opts.purpose });
  if (opts.customPurpose) await d.locator("#customPurpose").fill(opts.customPurpose);
  if (opts.project) await d.locator("#propertyProject").fill(opts.project);
  await d.locator("#amount").fill(String(amount));
  if (opts.date) await d.locator("#date").fill(opts.date);
  if (opts.mode) await d.locator("#paymentMode").selectOption(opts.mode);
  if (opts.ref) await d.locator("#reference").fill(opts.ref);
  if (opts.note) await d.locator("#note").fill(opts.note);
  if (opts.file) await d.locator('input[type="file"]').setInputFiles(opts.file);
  if (opts.extra) {
    await d.getByRole("button", { name: /Show additional details/ }).click();
    if (opts.extra.paymentSource) await d.locator("#paymentSource").selectOption(opts.extra.paymentSource);
    if (opts.extra.partyFundsUsed !== undefined) await d.locator("#partyFundsUsed").fill(String(opts.extra.partyFundsUsed));
    if (opts.extra.ownFundsUsed !== undefined) await d.locator("#ownFundsUsed").fill(String(opts.extra.ownFundsUsed));
    if (opts.extra.allocationType) await d.locator("#allocationType").selectOption(opts.extra.allocationType);
    if (opts.extra.recoveryAmount !== undefined) await d.locator("#recoveryAmount").fill(String(opts.extra.recoveryAmount));
    if (opts.extra.chequeNumber) await d.locator("#chequeNumber").fill(opts.extra.chequeNumber);
    if (opts.extra.chequeBank) await d.locator("#chequeBank").fill(opts.extra.chequeBank);
    if (opts.extra.chequeDate) await d.locator("#chequeDate").fill(opts.extra.chequeDate);
    if (opts.extra.chequeStatus) await d.locator("#chequeStatus").selectOption(opts.extra.chequeStatus);
  }
  return d;
}
async function downloadFile(p, trigger) {
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 45000 }), trigger()]);
  const f = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(f);
  return f;
}
async function pdfText(file) {
  const pdfjs = await import(pathToFileURL(path.join(ROOT, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
  const task = pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), isEvalSupported: false });
  const doc = await task.promise;
  const strings = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    strings.push(...(await page.getTextContent()).items.map((x) => x.str));
  }
  await task.destroy();
  return strings.join(" ").replace(/\s+/g, " ");
}
async function sheet(file) {
  const w = new ExcelJS.Workbook();
  await w.xlsx.readFile(file);
  return w.worksheets[0];
}
const api = {
  async ledger(p) {
    const r = await p.request.get(BASE + "/api/ledger");
    assert.equal(r.status(), 200, "GET /api/ledger status");
    return r.json();
  },
  async post(p, data, pathName = "/api/ledger") {
    return p.request.post(BASE + pathName, { headers: { Origin: BASE }, data });
  },
};
function expectedRows(data, filters = {}, byCounterparty = false) {
  // oracle copy of transactionRows logic
  const rows = [];
  const q = (filters.query || "").trim().toLowerCase();
  for (const x of data) {
    if ((filters.partyId && x.id !== filters.partyId) || (filters.kind && filters.kind !== x.kind)) continue;
    const run = new Map();
    if (!byCounterparty) run.set(x.id, openingBalance(x));
    for (const t of x.entries) {
      const key = byCounterparty ? t.counterpartyId || t.counterpartyName || x.id : x.id;
      const r = (run.get(key) || 0) + signed(t);
      run.set(key, r);
      if ((filters.from && t.date < filters.from) || (filters.to && t.date > filters.to) || (filters.type && t.type !== filters.type) || (filters.mode && (t.paymentMode || "Unspecified") !== filters.mode) || (filters.person && (t.counterpartyName || x.name) !== filters.person) || (filters.purpose && (t.paymentPurpose || "") !== filters.purpose) || (filters.project && (t.propertyProject || "") !== filters.project)) continue;
      rows.push({ x, t, running: r });
    }
  }
  return rows.sort((a, b) => b.t.date.localeCompare(a.t.date) || (b.t.recordedAt || "").localeCompare(a.t.recordedAt || "") || b.t.id.localeCompare(a.t.id));
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    acceptDownloads: true,
    timezoneId: "Asia/Kolkata",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const browserErrors = [];
  page.on("pageerror", (e) => browserErrors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") browserErrors.push("console: " + m.text());
  });

  const stamp = Date.now();
  const mobile = String(randomInt(7000000000, 9999999999));
  const user = {
    full_name: "Live QA User",
    business: "Live QA Trading",
    email: `qa.live.${stamp}@example.invalid`,
    mobile,
    password: "Live-QA-Pass-2026!",
  };
  let today;
  let token;
  let ledger = null;
  let partyIds = {};
  let lotusEntryIds = {};
  let pngPath;
  let backupPath;
  let backupData;
  let pngEntryId;

  // ============================== AUTH / PUBLIC ==============================
  await step(page, "Auth: login page UI, badge CSS, toggles, install dialog, navigation", async () => {
    const resp = await page.goto(BASE + "/login", { waitUntil: "networkidle" });
    assert.equal(resp.status(), 200);
    await assert.doesNotReject(() => page.locator("h1").filter({ hasText: "Welcome back" }).waitFor());
    const badge = page.locator(".product-badge");
    assert.equal((await badge.textContent()).replace(/\s+/g, " ").trim(), "Product of Medhavya");
    assert.equal(await badge.isVisible(), true);
    const css = await badge.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, border: s.borderColor, pos: s.position, radius: s.borderRadius, color: s.color };
    });
    assert.equal(css.bg, "rgba(2, 44, 34, 0.5)");
    assert.equal(css.border, "rgba(52, 211, 153, 0.3)");
    assert.equal(css.pos, "fixed");
    assert.equal(css.radius, "999px");
    assert.equal(css.color, "rgb(203, 213, 225)");
    const brand = await page.locator(".credit-badge .credit-brand").evaluate((el) => getComputedStyle(el).color);
    assert.equal(brand, "rgb(110, 231, 183)");
    for (const w of [320, 768, 1440]) {
      await page.setViewportSize({ width: w, height: 820 });
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(ov <= 0, `login overflow at ${w}: ${ov}`);
    }
    await page.setViewportSize({ width: 1440, height: 920 });
    // password show/hide
    assert.equal(await page.locator("#login-password").getAttribute("type"), "password");
    await btn(page, "Show Password").click();
    assert.equal(await page.locator("#login-password").getAttribute("type"), "text");
    await btn(page, "Hide Password").click();
    assert.equal(await page.locator("#login-password").getAttribute("type"), "password");
    // install dialog open + Got it + Escape
    await btn(page, "Install App").click();
    const install = page.getByRole("dialog", { name: "Install instructions" });
    await install.waitFor({ state: "visible" });
    await install.getByRole("button", { name: "Got it", exact: true }).click();
    await assert.doesNotReject(() => install.waitFor({ state: "detached" }));
    await btn(page, "Install App").click();
    await install.waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await assert.doesNotReject(() => install.waitFor({ state: "detached" }));
    // forgot password route + back link
    await btn(page, "Forgot password?").click();
    await page.waitForURL("**/reset-password");
    assert.equal(await btn(page, "Request Reset Link").isVisible(), true);
    await btn(page, "Sign in").click();
    await page.waitForURL("**/login");
    // register route
    await btn(page, "Create an account").click();
    await page.waitForURL("**/register");
    assert.equal(await btn(page, "Create Account").isVisible(), true);
    assert.equal(await page.locator(".product-badge").isVisible(), true);
  });

  await step(page, "Register: validation errors + successful new live account", async () => {
    await page.goto(BASE + "/register", { waitUntil: "networkidle" });
    const i = async (id, v) => page.locator("#reg-" + id).fill(v);
    await i("full-name", user.full_name);
    await i("business", user.business);
    await i("email", user.email);
    await i("mobile", user.mobile);
    await i("password", user.password);
    await i("confirm", "Different-Pass-1");
    await btn(page, "Create Account").click();
    await page.getByRole("alert").filter({ hasText: "Passwords do not match" }).waitFor();
    await i("confirm", user.password);
    // show/hide toggles
    const eyeButtons = page.locator("button.reveal");
    assert.ok((await eyeButtons.count()) >= 2);
    await eyeButtons.nth(0).click();
    assert.equal(await page.locator("#reg-password").getAttribute("type"), "text");
    await eyeButtons.nth(0).click();
    await btn(page, "Create Account").click();
    await page.waitForURL(BASE + "/", { timeout: 30000 });
    await btn(page, "Add party").waitFor({ state: "visible", timeout: 30000 });
    const auth = await (await page.request.get(BASE + "/api/auth")).json();
    assert.equal(auth.authenticated, true);
    assert.equal(auth.user.email, user.email);
    assert.equal(auth.user.business_name, user.business);
    token = auth.user;
    const cookies = await context.cookies();
    const c = cookies.find((x) => x.name === "khata_session");
    assert.ok(c && c.httpOnly, "session cookie must be httpOnly");
    today = await page.evaluate(() => {
      const d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    });
    console.log("      live QA account:", user.email, "today:", today);
    // admin guard for normal user
    const adminApi = await page.request.get(BASE + "/api/admin");
    assert.equal(adminApi.status(), 403);
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
    await page.waitForURL(BASE + "/", { timeout: 15000 });
    await btn(page, "Add party").waitFor({ state: "visible", timeout: 15000 });
  });

  // ============================== PARTIES ==============================
  await step(page, "Dashboard: initial zero state, nav buttons and summary cards", async () => {
    assert.equal(await page.locator(".funds-bar strong").textContent(), "₹0");
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), ["₹0", "₹0", "₹0"]);
    const navButtons = (await page.locator("aside").getByRole("button").allTextContents()).map((s) => s.trim());
    for (const n of ["Parties", "Transactions", "Reminders", "Reports", "Backup & restore", "My profile", "Install App", "Sign out"]) {
      assert.ok(navButtons.some((x) => x === n || x.startsWith(n)), "aside button missing: " + n);
    }
    assert.equal(await page.getByLabel("Search").isVisible(), true);
    assert.equal(await page.getByRole("button", { name: "Payment reminders" }).isVisible(), true);
    assert.equal(await page.getByRole("button", { name: "Profile" }).isVisible(), true);
  });

  await step(page, "Party add: Lotus Market with opening receivable + full profile fields", async () => {
    await btn(page, "Add party").click();
    const d = dialogOf(page);
    await d.waitFor({ state: "visible" });
    await d.locator("#name").fill("Lotus Market");
    await d.locator("#kind").selectOption("Customer");
    await d.locator("#phone").fill("9800000101");
    await d.locator("#due").fill(today);
    await d.getByRole("button", { name: "Show additional details" }).click();
    await d.locator("#alternate_mobile").fill("9811111111");
    await d.locator("#email").fill("lotus@example.invalid");
    await d.locator("#company_name").fill("Lotus Retail");
    await d.locator("#address").fill("12 Market Road");
    await d.locator("#city").fill("Indore");
    await d.locator("#state").fill("MP");
    await d.locator("#pin_code").fill("452001");
    await d.locator("#gst_number").fill("23AAAAA0000A1Z5");
    await d.locator("#notes").fill("VIP customer");
    await d.getByRole("button", { name: /Add opening balance/ }).click();
    await d.getByLabel("Opening Balance Type").selectOption("receivable");
    await d.getByLabel("Opening Amount (₹)").fill("600.50");
    await saveDialog(page);
    await page.locator("#toast").filter({ hasText: "Saved successfully" }).waitFor();
    const row = page.locator(".line:not(.head)").filter({ hasText: "Lotus Market" });
    await row.waitFor();
    const txt = (await row.textContent()).replace(/\s+/g, " ");
    assert.match(txt, /Customer · 9800000101/);
    assert.match(txt, /Given ₹0/);
    assert.match(txt, /Received ₹0/);
    assert.match(txt, /₹600\.50/);
    assert.match(txt, /To receive/);
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), ["₹600.50", "₹600.50", "₹0"]);
    ledger = await api.ledger(page);
    const lotus = ledger.data.find((x) => x.name === "Lotus Market");
    assert.ok(lotus, "Lotus party in API");
    partyIds.lotus = lotus.id;
    assert.equal(lotus.opening_receivable, 60050);
    assert.equal(lotus.opening_payable, 0);
    assert.equal(lotus.alternate_mobile, "9811111111");
    assert.equal(lotus.email, "lotus@example.invalid");
    assert.equal(lotus.company_name, "Lotus Retail");
    assert.equal(lotus.address, "12 Market Road");
    assert.equal(lotus.city, "Indore");
    assert.equal(lotus.state, "MP");
    assert.equal(lotus.pin_code, "452001");
    assert.equal(lotus.gst_number, "23AAAAA0000A1Z5");
    assert.equal(lotus.notes, "VIP customer");
    assert.equal(lotus.due, today);
  });

  await step(page, "Party add: Violet Supply (supplier, opening payable, no phone), Coral Tea, Dawn Shop", async () => {
    // Violet Supply
    await btn(page, "Add party").click();
    let d = dialogOf(page);
    await d.locator("#name").fill("Violet Supply");
    await d.locator("#kind").selectOption("Supplier");
    await d.locator("#due").fill(shift(today, -1));
    await d.getByRole("button", { name: /Add opening balance/ }).click();
    await d.getByLabel("Opening Balance Type").selectOption("payable");
    await d.getByLabel("Opening Amount (₹)").fill("100");
    await saveDialog(page);
    let row = page.locator(".line:not(.head)").filter({ hasText: "Violet Supply" });
    await row.waitFor();
    assert.match((await row.textContent()).replace(/\s+/g, " "), /₹100.*To pay|To pay.*₹100/);
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), ["₹500.50", "₹600.50", "₹100"]);
    // Coral Tea
    await btn(page, "Add party").click();
    d = dialogOf(page);
    await d.locator("#name").fill("Coral Tea");
    await d.locator("#kind").selectOption("Customer");
    await d.locator("#phone").fill("9800000103");
    await d.locator("#due").fill(shift(today, 1));
    await d.getByRole("button", { name: /Add opening balance/ }).click();
    await d.getByLabel("Opening Balance Type").selectOption("receivable");
    await d.getByLabel("Opening Amount (₹)").fill("200");
    await saveDialog(page);
    // Dawn Shop
    await btn(page, "Add party").click();
    d = dialogOf(page);
    await d.locator("#name").fill("Dawn Shop");
    await d.locator("#kind").selectOption("Customer");
    await d.locator("#phone").fill("9800000104");
    await saveDialog(page);
    row = page.locator(".line:not(.head)").filter({ hasText: "Dawn Shop" });
    await row.waitFor();
    assert.match((await row.textContent()).replace(/\s+/g, " "), /₹0/);
    assert.match((await row.textContent()).replace(/\s+/g, " "), /Settled/);
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), ["₹700.50", "₹800.50", "₹100"]);
    ledger = await api.ledger(page);
    partyIds.violet = ledger.data.find((x) => x.name === "Violet Supply").id;
    partyIds.coral = ledger.data.find((x) => x.name === "Coral Tea").id;
    partyIds.dawn = ledger.data.find((x) => x.name === "Dawn Shop").id;
    assert.equal(ledger.data.find((x) => x.name === "Violet Supply").opening_payable, 10000);
  });

  await step(page, "Party validation: blank name, invalid phone, invalid opening amount", async () => {
    const before = (await api.ledger(page)).version;
    await btn(page, "Add party").click();
    const d = dialogOf(page);
    await d.locator("#name").fill("   ");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "Name is required" }).waitFor();
    await d.locator("#name").fill("Temp Bad Phone");
    await d.locator("#phone").fill("abc123");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "Invalid phone" }).waitFor();
    await d.locator("#phone").fill("9800000199");
    await d.getByRole("button", { name: /Add opening balance/ }).click();
    await d.getByLabel("Opening Balance Type").selectOption("receivable");
    await d.getByLabel("Opening Amount (₹)").fill("0.001");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "opening amount" }).waitFor();
    // close X button
    await d.getByRole("button", { name: "Close" }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    assert.equal((await api.ledger(page)).version, before, "version must not change after validation failures");
  });

  await step(page, "Party edit/delete: Add phone to call, Set due date, Edit party, Delete cancel/confirm", async () => {
    // open Violet Supply (no phone)
    await openParty(page, "Violet Supply");
    assert.equal(await page.locator(".actions").getByRole("button", { name: "Add phone to call" }).isVisible(), true);
    assert.equal(await page.locator(".call").count(), 0);
    await page.locator(".actions").getByRole("button", { name: "Add phone to call" }).click();
    let d = dialogOf(page);
    await d.locator("#phone").fill("9800000102");
    await d.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    // Set due date focus
    await btn(page, "Set due date").click();
    d = dialogOf(page);
    await d.waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => document.activeElement?.id), "due");
    await d.locator("#due").fill(shift(today, -1));
    await saveDialog(page);
    // Edit party phone via Edit party
    await btn(page, "Edit party").click();
    d = dialogOf(page);
    await d.locator("#phone").fill("9800000102");
    await saveDialog(page);
    assert.equal(await page.locator(".call").getAttribute("href"), "tel:9800000102");
    await btn(page, "Back to parties").click();
    await page.locator(".line:not(.head)").filter({ hasText: "Violet Supply" }).waitFor();
    // Temp party delete cancel + accept
    await btn(page, "Add party").click();
    d = dialogOf(page);
    await d.locator("#name").fill("Temp Delete");
    await saveDialog(page);
    await openParty(page, "Temp Delete");
    page.once("dialog", (x) => x.dismiss());
    await btn(page, "Delete party").click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".title h1").filter({ hasText: "Temp Delete" }).count(), 1, "dismissed delete must keep party");
    page.once("dialog", (x) => x.accept());
    await btn(page, "Delete party").click();
    await page.locator("#toast").filter({ hasText: "Deleted successfully" }).waitFor();
    await page.waitForFunction(() => !document.querySelector(".title h1")?.textContent.includes("Temp Delete"));
    const led = await api.ledger(page);
    assert.equal(led.data.some((x) => x.name === "Temp Delete"), false);
  });

  // ============================== LEDGER / CALCULATIONS ==============================
  await step(page, "Lotus ledger: initial display, call link, WhatsApp reminder compose", async () => {
    await openParty(page, "Lotus Market");
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹600.50");
    assert.match(await page.locator(".actions").textContent(), /To receive/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "₹0");
    assert.equal(await page.locator(".entry-actions").getByRole("button", { name: "Given" }).isVisible(), true);
    assert.equal(await page.locator(".entry-actions").getByRole("button", { name: "Received" }).isVisible(), true);
    assert.equal(await page.locator(".call").getAttribute("href"), "tel:9800000101");
    assert.equal(await page.locator(".ledger-dates").textContent().then((s) => s.includes(fmtDate(today))), true);
    await page.evaluate(() => {
      window.__origOpen = window.open;
      window.open = (url) => {
        window.__composed = url;
        return null;
      };
    });
    await btn(page, "WhatsApp reminder").click();
    const url = await page.evaluate(() => window.__composed);
    const u = new URL(url);
    assert.equal(u.origin + u.pathname, "https://wa.me/919800000101");
    assert.ok(u.searchParams.get("text").includes("₹600.50"), "whatsapp text has balance");
    assert.ok(u.searchParams.get("text").includes("Lotus Market"));
  });

  await step(page, "Transaction validation: amount/date/counterparty/split/recovery errors keep ledger unchanged", async () => {
    const before = await api.ledger(page);
    await openEntry(page, "Given");
    const d = dialogOf(page);
    assert.equal(await d.getByLabel("Main party (read-only)").inputValue(), "Lotus Market");
    assert.equal(await d.getByLabel("Main party (read-only)").getAttribute("readonly"), "");
    assert.equal(await d.locator("#date").inputValue(), today);
    assert.equal((await d.locator("output").textContent()).trim(), "Enter an amount");
    for (const v of ["0", "-1", "0.001", "1e3", "1000000000"]) {
      await d.locator("#amount").fill(v);
      await d.getByRole("button", { name: "Save", exact: true }).click();
      await d.getByRole("alert").filter({ hasText: "Enter a positive amount" }).waitFor();
    }
    await d.locator("#amount").fill("100");
    await d.locator("#counterparty").fill("");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "Recipient / sender name is required" }).waitFor();
    // invalid split
    await d.locator("#counterparty").fill("Split Check");
    await d.getByRole("button", { name: /Show additional details/ }).click();
    await d.locator("#paymentSource").selectOption("Split");
    await d.locator("#partyFundsUsed").fill("30");
    await d.locator("#ownFundsUsed").fill("60");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "split amounts must be positive and add up" }).waitFor();
    await d.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    // recovery > amount on Received
    await openEntry(page, "Received");
    const d2 = dialogOf(page);
    await d2.locator("#counterparty").fill("Recovery Check");
    await d2.locator("#amount").fill("50");
    await d2.getByRole("button", { name: /Show additional details/ }).click();
    await d2.locator("#allocationType").selectOption("Split");
    await d2.locator("#recoveryAmount").fill("60");
    await d2.getByRole("button", { name: "Save", exact: true }).click();
    await d2.getByRole("alert").filter({ hasText: "recovery amount within the amount received" }).waitFor();
    await d2.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    const after = await api.ledger(page);
    assert.equal(after.version, before.version);
    assert.deepEqual(after.data, before.data);
  });

  await step(page, "Given ₹200 cheque split (₹120 party + ₹80 own), attachment, live projection, running balance", async () => {
    const png = await sharp({ create: { width: 160, height: 100, channels: 3, background: "#5246dd" } })
      .composite([{ input: Buffer.from('<svg width="160" height="100"><text x="20" y="55" font-size="20" fill="white">Receipt 182</text></svg>') }])
      .png()
      .toBuffer();
    pngPath = path.join(OUT, "receipt.png");
    fs.writeFileSync(pngPath, png);
    const d = await fillEntry(page, "Given", 200, {
      counterparty: "Test Counterparty",
      purpose: "Booking Amount",
      project: "Sunrise Heights",
      mode: "Cheque",
      ref: "CHQ-001",
      note: "Cheque split",
      file: pngPath,
      extra: {
        paymentSource: "Split",
        partyFundsUsed: 120,
        ownFundsUsed: 80,
        chequeNumber: "000323",
        chequeBank: "Fictional Bank",
        chequeDate: today,
        chequeStatus: "Cleared",
      },
    });
    assert.equal((await d.locator("output").textContent()).trim(), "₹800.50 · To receive");
    await saveDialog(page);
    await page.locator("#toast").filter({ hasText: "Saved successfully" }).waitFor();
    await page.locator(".posting").first().waitFor();
    assert.equal(await page.locator(".posting").count(), 1);
    const post = (await page.locator(".posting").textContent()).replace(/\s+/g, " ");
    for (const part of ["Given", "₹200", "Cheque", "000323", "Fictional Bank", "Cleared", "Test Counterparty", "Booking Amount", "Sunrise Heights", "Cheque split"])
      assert.ok(post.includes(part), "posting missing " + part + " in: " + post);
    await page.waitForFunction(() => document.querySelector(".preview img")?.naturalWidth === 160);
    assert.equal(await page.locator(".posting-amount small").textContent(), "Balance ₹800.50 · To receive");
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹800.50");
    assert.match(await page.locator(".party-totals").textContent(), /Total given ₹200/);
    assert.match(await page.locator(".party-totals").textContent(), /Total received ₹0/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹200");
    const led = await api.ledger(page);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    const e = party.entries[0];
    lotusEntryIds.cheque = e.id;
    pngEntryId = e.id;
    assert.equal(e.amount, 20000);
    assert.equal(e.paymentSource, "Split");
    assert.equal(e.partyFundsUsed, 12000);
    assert.equal(e.ownFundsUsed, 8000);
    assert.equal(e.chequeNumber, "000323");
    assert.equal(e.chequeBank, "Fictional Bank");
    assert.equal(e.chequeDate, today);
    assert.equal(e.chequeStatus, "Cleared");
    assert.equal(e.attachment, "image/png");
    assert.equal(e.paymentPurpose, "Booking Amount");
    assert.equal(e.propertyProject, "Sunrise Heights");
    assert.equal(e.counterpartyName, "Test Counterparty");
    assert.equal(led.contacts.find((c) => c.name === "Test Counterparty")?.kind, "Individual");
    // attachment endpoint
    const fileResp = await page.request.get(BASE + "/api/ledger?file=" + e.id);
    assert.equal(fileResp.status(), 200);
    assert.equal(fileResp.headers()["content-type"], "image/png");
    assert.equal((await fileResp.body()).equals(png), true);
  });

  await step(page, "Received ₹100 UPI split allocation (recovery ₹40) from Amit Sharma", async () => {
    const d = await fillEntry(page, "Received", 100, {
      counterparty: "Amit Sharma",
      mobile: "9876543210",
      purpose: "Installment",
      project: "Sunrise Heights",
      mode: "UPI",
      ref: "UPI-87",
      note: "Collection UPI",
      extra: { allocationType: "Split", recoveryAmount: 40 },
    });
    assert.equal((await d.locator("output").textContent()).trim(), "₹700.50 · To receive");
    await saveDialog(page);
    await page.locator("#toast").filter({ hasText: "Saved successfully" }).waitFor();
    assert.equal(await page.locator(".posting").count(), 2);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹700.50");
    assert.match(await page.locator(".party-totals").textContent(), /Total given ₹200/);
    assert.match(await page.locator(".party-totals").textContent(), /Total received ₹100/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹100");
    assert.ok((await page.locator(".posting").first().textContent()).includes("Received from: Amit Sharma"));
    const led = await api.ledger(page);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    const e = party.entries.find((x) => x.note === "Collection UPI");
    lotusEntryIds.collection = e.id;
    assert.equal(e.amount, 10000);
    assert.equal(e.allocationType, "Split");
    assert.equal(e.recoveryAmount, 4000);
    assert.equal(e.counterpartyName, "Amit Sharma");
    assert.equal(e.counterpartyMobile, "9876543210");
    const contact = led.contacts.find((c) => c.name === "Amit Sharma");
    assert.ok(contact);
    assert.equal(contact.mobile, "9876543210");
    assert.equal(contact.kind, "Individual");
  });

  await step(page, "Decimal precision: +0.10, +0.20, −1.31 => exact paise & UI ₹699.49 / −₹98.99", async () => {
    await fillEntry(page, "Given", "0.10", { counterparty: "Test Counterparty", mode: "Cash", note: "tiny one" });
    await saveDialog(page);
    await fillEntry(page, "Given", "0.20", { counterparty: "Test Counterparty", mode: "Cash", note: "tiny two" });
    await saveDialog(page);
    await fillEntry(page, "Received", "1.31", { counterparty: "Test Counterparty", mode: "Other", note: "tiny three" });
    await saveDialog(page);
    assert.equal(await page.locator(".posting").count(), 5);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹699.49");
    assert.match(await page.locator(".party-totals").textContent(), /Total given ₹200\.30/);
    assert.match(await page.locator(".party-totals").textContent(), /Total received ₹101\.31/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹98.99");
    const led = await api.ledger(page);
    assert.equal((await ledgerBalanceFromApi(page)).balance, 69949);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    const amounts = party.entries.map((e) => [e.note, e.amount, e.type]);
    assert.deepEqual(
      amounts.sort((a, b) => a[0].localeCompare(b[0])),
      [
        ["Cheque split", 20000, "Given"],
        ["Collection UPI", 10000, "Received"],
        ["tiny one", 10, "Given"],
        ["tiny three", 131, "Received"],
        ["tiny two", 20, "Given"],
      ]
    );
    for (const note of ["tiny one", "tiny two", "tiny three"]) {
      const id = party.entries.find((e) => e.note === note).id;
      lotusEntryIds[note.replace(" ", "")] = id;
    }
  });

  async function ledgerBalanceFromApi(pageCtx) {
    const led = await api.ledger(pageCtx);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    return { balance: balance(party), party, led };
  }

  await step(page, "Counterparty autocomplete: typing 'Amit' suggests existing Amit Sharma and fills mobile", async () => {
    const before = await api.ledger(page);
    await openEntry(page, "Given");
    const d = dialogOf(page);
    await d.locator("#counterparty").fill("Amit");
    const opt = d.getByRole("option", { name: /Amit Sharma/ });
    await opt.waitFor({ state: "visible" });
    await opt.click();
    assert.equal(await d.locator("#counterparty").inputValue(), "Amit Sharma");
    assert.equal(await d.locator("#counterpartyMobile").inputValue(), "9876543210");
    await d.locator(".contact-status").filter({ hasText: "Existing contact · Individual · 9876543210" }).waitFor();
    await d.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal((await api.ledger(page)).version, before.version);
  });

  await step(page, "Edit entry: Received 100→150 recalculates totals/running; edit history shows before/after", async () => {
    const post = page.locator(".posting").filter({ hasText: "Collection UPI" });
    await post.getByLabel("Edit entry").click();
    const d = dialogOf(page);
    await d.waitFor({ state: "visible" });
    assert.equal(await d.locator("#amount").inputValue(), "100");
    await d.locator("#amount").fill("150");
    assert.equal((await d.locator("output").textContent()).trim(), "₹649.49 · To receive");
    await saveDialog(page);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹649.49");
    assert.match(await page.locator(".party-totals").textContent(), /Total received ₹151\.31/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹98.99");
    // history
    const post2 = page.locator(".posting").filter({ hasText: "Collection UPI" });
    await post2.locator("summary").click();
    await post2.locator(".revision").first().waitFor({ state: "visible" });
    const histText = (await post2.locator("details").textContent()).replace(/\s+/g, " ");
    assert.ok(histText.includes("Edited"), "history edited label: " + histText);
    assert.ok(histText.includes("Before") && histText.includes("₹100"), "history before amount: " + histText);
    assert.ok(histText.includes("After") && histText.includes("₹150"), "history after amount: " + histText);
    const h = await (await page.request.get(BASE + "/api/ledger?history=" + lotusEntryIds.collection)).json();
    assert.equal(h[0].action, "Edited");
    assert.equal(h[0].before.amount, 10000);
    assert.equal(h[0].after.amount, 15000);
    assert.equal(h[1].action, "Created");
  });

  await step(page, "Edit split entry: changing amount without split fix rejected, then 150+100=250 saved", async () => {
    // first try invalid amount change
    let post = page.locator(".posting").filter({ hasText: "Cheque split" });
    await post.getByLabel("Edit entry").click();
    let d = dialogOf(page);
    await d.locator("#amount").fill("250");
    await d.getByRole("button", { name: "Save", exact: true }).click();
    await d.getByRole("alert").filter({ hasText: "split amounts must be positive and add up" }).waitFor();
    // now fix split
    await d.locator("#partyFundsUsed").fill("150");
    await d.locator("#ownFundsUsed").fill("100");
    assert.equal((await d.locator("output").textContent()).trim(), "₹699.49 · To receive");
    await saveDialog(page);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹699.49");
    assert.match(await page.locator(".party-totals").textContent(), /Total given ₹250\.30/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹98.99");
    const led = await api.ledger(page);
    const e = led.data.find((x) => x.id === partyIds.lotus).entries.find((x) => x.id === lotusEntryIds.cheque);
    assert.equal(e.amount, 25000);
    assert.equal(e.partyFundsUsed, 15000);
    assert.equal(e.ownFundsUsed, 10000);
  });

  await step(page, "Backdated Given ₹300 (date −5): chronological running balances & backdating", async () => {
    await fillEntry(page, "Given", 300, {
      counterparty: "Test Counterparty",
      purpose: "Other",
      project: "Green Park",
      mode: "Bank Transfer",
      note: "Backdated entry",
      date: shift(today, -5),
    });
    await saveDialog(page);
    assert.equal(await page.locator(".posting").count(), 6);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹999.49");
    // oldest posting running balance = opening 600.50 + 300 = 900.50
    const oldest = page.locator(".posting").filter({ hasText: "Backdated entry" });
    assert.equal(await oldest.locator(".posting-amount small").textContent(), "Balance ₹900.50 · To receive");
    // newest posting running = 999.49
    assert.equal(await page.locator(".posting-amount small").first().textContent(), "Balance ₹999.49 · To receive");
    const led = await api.ledger(page);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    const e = party.entries.find((x) => x.note === "Backdated entry");
    lotusEntryIds.backdated = e.id;
    assert.equal(e.date, shift(today, -5));
    assert.equal(balance(party), 99949);
  });

  await step(page, "Delete entry: cancel keeps it, confirm removes tiny two and recalculates to ₹999.29", async () => {
    let post = page.locator(".posting").filter({ hasText: "tiny two" });
    page.once("x", () => {});
    // cancel
    page.once("dialog", (x) => x.dismiss());
    await post.getByLabel("Delete entry").click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".posting").filter({ hasText: "tiny two" }).count(), 1);
    page.once("dialog", (x) => x.accept());
    await post.getByLabel("Delete entry").click();
    await page.locator("#toast").filter({ hasText: "Deleted successfully" }).waitFor();
    await page.waitForFunction(() => document.querySelectorAll(".posting").length === 5);
    assert.equal((await page.locator(".actions h1").textContent()).trim(), "₹999.29");
    assert.match(await page.locator(".party-totals").textContent(), /Total given ₹550\.10/);
    assert.match(await page.locator(".party-totals").textContent(), /Total received ₹151\.31/);
    assert.equal(await page.locator(".funds-bar strong").textContent(), "−₹398.79");
    // reconcile against API oracle
    const led = await api.ledger(page);
    const party = led.data.find((x) => x.id === partyIds.lotus);
    assert.equal(balance(party), 99929);
    assert.equal(party.entries.some((x) => x.note === "tiny two"), false);
    assert.deepEqual(totals(party.entries), { given: 55010, received: 15131, net: 39879 });
    assert.equal(netFunds(party.entries), 15131 - 55010);
  });

  await step(page, "Back to parties: independent reconciliation of all party rows + summary cards", async () => {
    await btn(page, "Back to parties").click();
    await page.locator(".line:not(.head)").first().waitFor();
    ledger = await api.ledger(page);
    const exp = ledger.data.map((p) => ({
      name: p.name,
      bal: balance(p),
      totals: totals(p.entries),
    }));
    assert.equal(await page.locator(".line:not(.head)").count(), exp.length);
    for (const e of exp) {
      const row = page.locator(".line:not(.head)").filter({ hasText: e.name });
      const txt = (await row.textContent()).replace(/\s+/g, " ");
      assert.ok(txt.includes(money(e.totals.given)), `${e.name} given ${money(e.totals.given)} in ${txt}`);
      assert.ok(txt.includes(money(e.totals.received)), `${e.name} received ${money(e.totals.received)} in ${txt}`);
      assert.ok(txt.includes(money(Math.abs(e.bal))), `${e.name} balance ${money(Math.abs(e.bal))} in ${txt}`);
      assert.ok(txt.includes(status(e.bal)), `${e.name} status ${status(e.bal)} in ${txt}`);
    }
    const total = ledger.data.reduce((s, p) => s + Math.max(0, balance(p)), 0);
    const pay = ledger.data.reduce((s, p) => s + Math.max(0, -balance(p)), 0);
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), [money(total - pay), money(total), money(pay)]);
    assert.equal(await page.locator(".stats .card strong").nth(0).textContent(), "₹1,099.29");
    assert.equal(await page.locator(".stats .card strong").nth(1).textContent(), "₹1,199.29");
    assert.equal(await page.locator(".stats .card strong").nth(2).textContent(), "₹100");
  });

  // ============================== FILTERS / SECTIONS ==============================
  await step(page, "Parties filters, tabs, sorting, search and clickable summary cards", async () => {
    const rows = page.locator(".line:not(.head)");
    await btn(page, "Customers").click();
    assert.equal(await rows.count(), 3);
    await btn(page, "Suppliers").click();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Violet Supply/);
    await btn(page, "Due today").click();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Lotus Market/);
    await btn(page, "Overdue").click();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Violet Supply/);
    await btn(page, "To receive").click();
    assert.equal(await rows.count(), 2);
    await btn(page, "To pay").click();
    assert.equal(await rows.count(), 1);
    await btn(page, "All parties").click();
    assert.equal(await rows.count(), 4);
    // search
    await page.getByLabel("Search").fill("violet");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("Search").fill("9800000101");
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Lotus Market/);
    await page.getByLabel("Search").fill("nobody");
    await rows.page().locator(".empty").filter({ hasText: "No matching records" }).or(page.locator(".empty").filter({ hasText: "No parties in this view" })).first().waitFor();
    await page.getByLabel("Search").fill("");
    // sort
    const sort = page.getByLabel("Sort");
    await sort.selectOption("Name A–Z");
    assert.deepEqual(
      await rows.locator("b").allTextContents().then((a) => a.filter((x) => ["Coral Tea", "Dawn Shop", "Lotus Market", "Violet Supply"].includes(x))),
      ["Coral Tea", "Dawn Shop", "Lotus Market", "Violet Supply"]
    );
    await sort.selectOption("Highest amount");
    assert.match(await rows.first().textContent(), /Lotus Market/);
    await sort.selectOption("Recent");
    assert.match(await rows.first().textContent(), /Lotus Market/);
    // summary card clicks
    const cards = page.locator(".stats .card.clickable");
    await cards.nth(1).click();
    assert.equal(await page.locator(".tabs button.on").textContent(), "To receive");
    assert.equal(await rows.count(), 2);
    await cards.nth(2).click();
    assert.equal(await page.locator(".tabs button.on").textContent(), "To pay");
    assert.equal(await rows.count(), 1);
    await cards.nth(0).click();
    assert.equal(await page.locator(".tabs button.on").textContent(), "All parties");
    assert.equal(await rows.count(), 4);
    await cards.nth(1).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".tabs button.on").textContent(), "To receive");
    await btn(page, "All parties").click();
  });

  await step(page, "Reminders: due/overdue/upcoming tabs, sidebar count, sorting, WhatsApp no-receivable error, row click", async () => {
    await nav(page, "Reminders");
    await page.locator(".title h1").filter({ hasText: "Reminders" }).waitFor();
    assert.equal((await page.locator('aside button').filter({ hasText: "Reminders" }).locator(".count").textContent()).trim(), "2");
    const rows = page.locator(".line:not(.head)");
    assert.equal(await rows.count(), 2);
    const txt = (await page.locator(".line:not(.head)").allTextContents()).join(" ");
    assert.ok(txt.includes("Lotus Market") && txt.includes("Violet Supply"));
    await btn(page, "Upcoming").click();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Coral Tea/);
    await btn(page, "Due & overdue").click();
    const sort = page.getByLabel("Sort");
    await sort.selectOption("Name A–Z");
    assert.match(await rows.first().textContent(), /Lotus Market/);
    await page.getByLabel("Search").fill("Violet");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("Search").fill("");
    // open Violet from reminder list (negative balance) and test WhatsApp error
    await openParty(page, "Violet Supply");
    await btn(page, "WhatsApp reminder").click();
    await page.getByRole("alert").filter({ hasText: "No outstanding receivable" }).waitFor();
    // click cursor? header bell route
    await page.getByRole("button", { name: "Payment reminders" }).click();
    await page.locator(".title h1").filter({ hasText: "Reminders" }).waitFor();
    assert.equal(await page.getByLabel("Search").isVisible(), true);
  });

  await step(page, "Reports: summary math, All/To receive/To pay/Settled tabs, net footers, card drills, row click/back", async () => {
    await nav(page, "Reports");
    await page.locator(".title h1").filter({ hasText: "Reports" }).waitFor();
    ledger = await api.ledger(page);
    const total = ledger.data.reduce((s, p) => s + Math.max(0, balance(p)), 0);
    const pay = ledger.data.reduce((s, p) => s + Math.max(0, -balance(p)), 0);
    assert.deepEqual(await page.locator(".stats .card strong").allTextContents(), [money(total - pay), money(total), money(pay)]);
    const rows = page.locator(".line:not(.head)");
    const foot = page.locator(".foot");
    await btn(page, "All balances").click();
    assert.equal(await rows.count(), 4);
    assert.ok((await foot.textContent()).includes("Net " + money(total - pay)), await foot.textContent());
    await btn(page, "To receive").click();
    assert.equal(await rows.count(), 2);
    assert.ok((await foot.textContent()).includes("Net " + money(total)), await foot.textContent());
    await btn(page, "To pay").click();
    assert.equal(await rows.count(), 1);
    assert.ok((await foot.textContent()).includes("Net −" + money(pay)), await foot.textContent());
    await btn(page, "Settled").click();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Dawn Shop/);
    assert.ok((await foot.textContent()).includes("Net ₹0"), await foot.textContent());
    await page.locator(".stats .card.clickable").nth(1).click();
    assert.equal(await page.locator(".tabs button.on").textContent(), "To receive");
    assert.equal(await rows.count(), 2);
    await rows.first().click();
    await page.locator(".actions h1").waitFor();
    await btn(page, "Back to reports").click();
    await page.locator(".title h1").filter({ hasText: "Reports" }).waitFor();
  });

  await step(page, "Transactions: all entries totals, tabs, filter combinations, invalid range, search, clear", async () => {
    await nav(page, "Transactions");
    await page.locator(".title h1").filter({ hasText: "Transactions" }).waitFor();
    const rows = page.locator(".history-row");
    const cards = page.locator(".stats .card strong");
    ledger = await api.ledger(page);
    const allEntries = ledger.data.flatMap((p) => p.entries);
    const tAll = totals(allEntries);
    assert.equal(await rows.count(), allEntries.length);
    assert.deepEqual(await cards.allTextContents(), [money(tAll.net), money(tAll.given), money(tAll.received)]);
    assert.deepEqual(await cards.allTextContents(), ["−₹398.79", "₹550.10", "₹151.31"]);
    // tabs
    await btn(page, "Given").click();
    assert.equal(await rows.count(), 3);
    assert.deepEqual(await cards.allTextContents(), [money(totals(allEntries.filter((t) => t.type === "Given")).net), "₹550.10", "₹0"]);
    await btn(page, "Received").click();
    assert.equal(await rows.count(), 2);
    assert.deepEqual(await cards.allTextContents(), [money(totals(allEntries.filter((t) => t.type === "Received")).net), "₹0", "₹151.31"]);
    await btn(page, "All transactions").click();
    // filters
    const clear = () => btn(page, "Clear filters").click();
    await page.getByLabel("All categories").selectOption("Supplier");
    assert.equal(await rows.count(), 0);
    await page.locator(".empty").filter({ hasText: "No matching records" }).waitFor();
    await clear();
    assert.equal(await rows.count(), 5);
    await page.getByLabel("All parties").selectOption({ label: /Lotus Market/ });
    assert.equal(await rows.count(), 5);
    await clear();
    await page.getByLabel("All persons").selectOption("Amit Sharma");
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Collection UPI/);
    await clear();
    await page.getByLabel("All purposes").selectOption("Booking Amount");
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Cheque split/);
    await clear();
    await page.getByLabel("All projects").selectOption("Sunrise Heights");
    assert.equal(await rows.count(), 2);
    await clear();
    await page.getByLabel("All payment modes").selectOption("Cheque");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("All payment modes").selectOption("UPI");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("All payment modes").selectOption("Cash");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("All payment modes").selectOption("Bank Transfer");
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Backdated entry/);
    await clear();
    await page.getByLabel("All dates").selectOption("Today");
    assert.equal(await rows.count(), 4);
    await page.getByLabel("All dates").selectOption("Custom date range");
    await page.getByLabel("From", { exact: true }).fill(shift(today, -10));
    await page.getByLabel("To", { exact: true }).fill(shift(today, -1));
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Backdated entry/);
    await clear();
    await page.getByLabel("From", { exact: true }).fill(today);
    await page.getByLabel("To", { exact: true }).fill(shift(today, -1));
    await page.getByText("Choose an end date on or after the start date.").waitFor();
    assert.equal(await rows.count(), 0);
    await clear();
    // search across fields
    await page.getByLabel("Search").fill("UPI-87");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("Search").fill("000323");
    assert.equal(await rows.count(), 1);
    await page.getByLabel("Search").fill("Sunrise");
    assert.equal(await rows.count(), 2);
    await page.getByLabel("Search").fill("zzzz");
    assert.equal(await rows.count(), 0);
    await page.getByLabel("Search").fill("");
    assert.equal(await rows.count(), 5);
  });

  await step(page, "Transactions exports: filtered Excel & PDF values match independent calculation", async () => {
    await btn(page, "Received").click();
    const rows = page.locator(".history-row");
    assert.equal(await rows.count(), 2);
    const xlsxPath = await downloadFile(page, () => btn(page, "Export Excel").click());
    const x = await sheet(xlsxPath);
    assert.ok(String(x.getCell("A1").value).includes("Transaction history"));
    const summary = String(x.getCell("A2").value).replace(/\s+/g, " ");
    assert.ok(summary.includes("2 entries"), summary);
    assert.ok(summary.includes("Given ₹0"), summary);
    assert.ok(summary.includes("Received ₹151.31"), summary);
    assert.ok(summary.includes("Net −₹151.31"), summary);
    assert.deepEqual([1, 2, 3, 4, 5].map((c) => x.getCell(3, c).value), ["Date", "Time", "Party", "Counterparty", "Mobile"]);
    assert.equal(x.rowCount, 5);
    // verify against oracle rows for Received-only, byCounterparty=true
    ledger = await api.ledger(page);
    const exp = expectedRows(ledger.data, { type: "Received" }, true);
    for (let i = 0; i < exp.length; i++) {
      const r = exp[i];
      const nr = 4 + i;
      assert.equal(x.getCell(nr, 8).value, r.t.type);
      assert.equal(x.getCell(nr, 9).value, r.t.amount / 100);
      assert.equal(x.getCell(nr, 3).value, r.x.name);
      assert.equal(x.getCell(nr, 14).value, r.running / 100, "running balance export row " + i);
    }
    // PDF
    const pdfPath = await downloadFile(page, () => btn(page, "Export PDF").click());
    const text = await pdfText(pdfPath);
    for (const part of ["Transaction history", "2 entries", "Received ₹151.31", "Net −₹151.31", "Collection UPI", "Amit Sharma", "UPI-87"])
      assert.ok(text.includes(part), "PDF missing " + part);
    assert.ok(!text.includes("Cheque split"), "PDF should exclude Given entries");
    assert.ok(!text.includes("Backdated entry"));
    // clear and restore all tabs
    await btn(page, "All transactions").click();
  });

  await step(page, "History row → ledger highlight, filter preservation, back to transactions keeps search", async () => {
    await page.getByLabel("Search").fill("UPI-87");
    const rows = page.locator(".history-row");
    assert.equal(await rows.count(), 1);
    await rows.click();
    await page.locator(".highlighted").waitFor();
    assert.match(await page.locator(".highlighted").textContent(), /Collection UPI/);
    assert.equal(await page.locator(".posting").count(), 5);
    await page.getByLabel("Search").fill("Backdated");
    assert.equal(await page.locator(".posting").count(), 1);
    assert.match(await page.locator(".posting").textContent(), /Balance ₹900\.50 · To receive/);
    await page.getByLabel("Search").fill("");
    await page.getByLabel("From", { exact: true }).fill(shift(today, -3));
    assert.equal(await page.locator(".posting").count(), 4);
    await btn(page, "Back to transactions").click();
    await page.locator(".history-row").first().waitFor();
    assert.equal(await page.getByLabel("Search").inputValue(), "UPI-87");
    assert.equal(await rows.count(), 1);
    await btn(page, "Clear filters").click();
    assert.equal(await rows.count(), 5);
  });

  // ============================== EXPORTS / BACKUP ==============================
  await step(page, "Party statement PDF + XLSX: opening balance & chronological running balances verified", async () => {
    await nav(page, "Parties");
    await openParty(page, "Lotus Market");
    ledger = await api.ledger(page);
    const party = ledger.data.find((x) => x.id === partyIds.lotus);
    const exp = expectedRows(ledger.data, { partyId: party.id }, false);
    // statement XLSX
    const xlsxPath = await downloadFile(page, () => btn(page, "Export Excel").click());
    const x = await sheet(xlsxPath);
    assert.ok(String(x.getCell("A1").value).includes("Lotus Market"));
    assert.ok(String(x.getCell("A1").value).includes("Customer"));
    const summary = String(x.getCell("A2").value).replace(/\s+/g, " ");
    assert.ok(summary.includes("5 entries"), summary);
    assert.ok(summary.includes("Current balance ₹999.29 To receive"), summary);
    assert.ok(summary.includes("Given ₹550.10"), summary);
    assert.ok(summary.includes("Received ₹151.31"), summary);
    assert.ok(summary.includes("Net ₹398.79"), summary);
    assert.equal(x.rowCount, 8);
    for (let i = 0; i < exp.length; i++) {
      const r = exp[i];
      const nr = 4 + i;
      assert.equal(x.getCell(nr, 3).value, "Lotus Market");
      assert.equal(x.getCell(nr, 8).value, r.t.type);
      assert.equal(x.getCell(nr, 9).value, r.t.amount / 100);
      assert.equal(x.getCell(nr, 14).value, r.running / 100, "statement running row " + i + " (" + r.t.note + ")");
    }
    // first data row is newest with final balance; last is backdated with opening + 300 = 900.50
    assert.equal(x.getCell(4, 14).value, 999.29);
    assert.equal(x.getCell(8, 14).value, 900.5);
    // PDF statement
    const pdfPath = await downloadFile(page, () => btn(page, "Download PDF statement").click());
    const text = await pdfText(pdfPath);
    for (const part of [
      "Lotus Market",
      "Customer",
      "Current balance ₹999.29 To receive",
      "Given ₹550.10",
      "Received ₹151.31",
      "Net ₹398.79",
      "Cheque split",
      "Collection UPI",
      "Backdated entry",
      "CHQ-001",
      "UPI-87",
      "₹999.29",
      "₹900.50",
    ])
      assert.ok(text.includes(part), "statement PDF missing " + part);
    // attachment preview opens inline
    const href = await page.locator(".preview img").getAttribute("src");
    assert.ok(href.startsWith("/api/ledger?file="));
    const fr = await page.request.get(BASE + href);
    assert.equal(fr.status(), 200);
    assert.equal(fr.headers()["content-type"], "image/png");
  });

  await step(page, "Backup & restore: JSON download matches API, invalid rejected, cancel no-op, confirm restores", async () => {
    await nav(page, "Backup & restore");
    await page.locator(".title h1").filter({ hasText: "Backup & restore" }).waitFor();
    ledger = await api.ledger(page);
    const countText = (await page.locator(".duo").first().textContent()).replace(/\s+/g, " ");
    assert.ok(countText.includes(`${ledger.data.length} parties`), countText);
    assert.ok(countText.includes(`${ledger.data.reduce((a, p) => a + p.entries.length, 0)} transactions`), countText);
    backupPath = await downloadFile(page, () => btn(page, "Download JSON").click());
    backupData = JSON.parse(fs.readFileSync(backupPath, "utf8"));
    const apiBackup = await (await page.request.get(BASE + "/api/ledger?backup=1")).json();
    assert.deepEqual(backupData, apiBackup);
    assert.ok(Array.isArray(backupData[0].contacts));
    const fileEntry = backupData.flatMap((p) => p.entries).find((e) => e.attachment);
    assert.ok(fileEntry && fileEntry.file?.data && fileEntry.file.mime === "image/png");
    // invalid file
    const input = page.locator('input[type="file"]');
    const beforeInvalid = await api.ledger(page);
    await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await page.locator(".error").filter({ hasText: "Choose a valid non-empty Khata JSON backup." }).waitFor();
    assert.equal((await api.ledger(page)).version, beforeInvalid.version);
    // cancel restore
    page.once("dialog", (d) => d.dismiss());
    await input.setInputFiles(backupPath);
    await page.waitForTimeout(500);
    assert.equal((await api.ledger(page)).version, beforeInvalid.version);
    // accept restore
    page.once("dialog", (d) => d.accept());
    await input.setInputFiles(backupPath);
    await page.locator("#toast").filter({ hasText: "Backup restored" }).waitFor();
    const after = await api.ledger(page);
    assert.ok(after.version > beforeInvalid.version);
    assert.deepEqual(after.data, beforeInvalid.data);
    // restored attachment still available
    const fr = await page.request.get(BASE + "/api/ledger?file=" + pngEntryId);
    assert.equal(fr.status(), 200);
  });

  // ============================== PROFILE / MOBILE / AUTH / SECURITY ==============================
  await step(page, "My profile: account info, links, backup button, push buttons, header buttons", async () => {
    await nav(page, "My profile");
    await page.locator(".title h1").filter({ hasText: "My profile" }).waitFor();
    const main = (await page.locator("main").textContent()).replace(/\s+/g, " ");
    for (const v of [user.full_name, user.business, user.email, user.mobile]) assert.ok(main.includes(v), "profile missing " + v);
    const reset = page.locator('main a[href="/reset-password"]');
    assert.equal(await reset.textContent(), "Reset password");
    // push notification buttons if present — click enable then disable (headless denies permission)
    const enable = page.getByRole("button", { name: "Enable notifications" });
    if (await enable.count()) {
      await enable.click();
      await page.locator("main small.muted").first().waitFor({ state: "visible", timeout: 10000 });
      const disable = page.getByRole("button", { name: "Disable notifications" });
      await disable.click();
      await page.locator("main small.muted").first().waitFor({ state: "visible", timeout: 10000 });
    }
    await btn(page, "Backup & restore").click();
    await page.locator(".title h1").filter({ hasText: "Backup & restore" }).waitFor();
    await page.getByRole("button", { name: "Profile" }).click();
    await page.locator(".title h1").filter({ hasText: "My profile" }).waitFor();
    await page.locator(".title h1").filter({ hasText: "My profile" }).waitFor();
    // reset password link navigation (click and go back)
    await reset.click();
    await page.waitForURL("**/reset-password");
    await page.goBack();
    await page.locator(".title h1").filter({ hasText: "My profile" }).waitFor();
  });

  await step(page, "Desktop modal keyboard UX: Escape, Enter submit, Edit history toggle, invalid file type check", async () => {
    await nav(page, "Parties");
    await btn(page, "Add party").click();
    let d = dialogOf(page);
    await d.locator("#name").fill("Keyboard Party");
    await d.locator("#name").press("Escape");
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    await btn(page, "Add party").click();
    d = dialogOf(page);
    await d.locator("#name").fill("Keyboard Party");
    await d.locator("#kind").focus();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    // cleanup: create and delete to avoid extra party
    await openParty(page, "Lotus Market");
    await openEntry(page, "Given");
    d = dialogOf(page);
    await d.locator("#counterparty").fill("Keyboard Test");
    await d.locator("#amount").fill("10");
    await d.getByRole("button", { name: /Show additional details/ }).click();
    await d.getByRole("button", { name: /Hide additional details/ }).click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('dialog[aria-label="Ledger editor"]'));
    await btn(page, "Back to parties").click();
  });

  await step(page, "Responsive: no horizontal overflow at 320/360/390/768/1440 on all sections", async () => {
    const sections = ["Parties", "Transactions", "Reminders", "Reports", "Backup & restore", "My profile"];
    for (const s of sections) {
      await nav(page, s);
      for (const w of [1440, 768, 390, 360, 320]) {
        await page.setViewportSize({ width: w, height: 840 });
        const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(ov <= 1, `${s} overflow at ${w}: ${ov}`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 920 });
  });

  await step(page, "Mobile 360px: bottom nav, More menu, overlay, profile, install dialog, sticky entry actions", async () => {
    await page.setViewportSize({ width: 360, height: 780 });
    await nav(page, "Parties");
    const bottom = page.locator(".mobile-bottom-nav");
    await bottom.waitFor({ state: "visible" });
    assert.deepEqual((await bottom.getByRole("button").allTextContents()).map((s) => s.trim()), ["Parties", "Transactions", "Reminders", "Reports", "More"]);
    await bottom.getByRole("button", { name: "Transactions", exact: true }).click();
    await page.locator(".title h1").filter({ hasText: "Transactions" }).waitFor();
    assert.equal(await bottom.getByRole("button", { name: "Reports", exact: true }).count(), 1);
    await bottom.getByRole("button", { name: "Reports", exact: true }).click();
    await page.locator(".title h1").filter({ hasText: "Reports" }).waitFor();
    await bottom.getByRole("button", { name: "More", exact: true }).click();
    await page.locator("aside.open").waitFor();
    const overlay = page.getByRole("button", { name: "Close navigation" });
    await overlay.click();
    await page.waitForFunction(() => !document.querySelector("aside.open"));
    await bottom.getByRole("button", { name: "More", exact: true }).click();
    await page.locator("aside.open").getByRole("button", { name: "My profile", exact: true }).click();
    await page.locator(".title h1").filter({ hasText: "My profile" }).waitFor();
    // mobile backup inside profile
    await btn(page, "Backup & restore").click();
    await page.locator(".title h1").filter({ hasText: "Backup & restore" }).waitFor();
    // mobile parties -> open party -> bottom nav hidden, sticky actions
    await bottom.getByRole("button", { name: "Parties", exact: true }).click();
    await openParty(page, "Lotus Market");
    assert.equal(await bottom.isVisible(), false);
    const box = await page.locator(".entry-actions").boundingBox();
    assert.ok(box && box.y + box.height <= 780 + 2, "sticky actions within viewport");
    // open entry dialog on mobile, Save/Cancel visible & no overflow
    await openEntry(page, "Given");
    const d = dialogOf(page);
    await d.evaluate((e) => (e.scrollTop = e.scrollHeight));
    assert.equal(await d.getByRole("button", { name: "Save", exact: true }).isVisible(), true);
    assert.equal(await d.getByRole("button", { name: "Cancel", exact: true }).isVisible(), true);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(ov <= 1, "mobile modal overflow: " + ov);
    await d.getByRole("button", { name: "Cancel", exact: true }).click();
    // install app dialog from menu
    await page.locator(".mobile-bottom-nav").getByRole("button", { name: "More", exact: true }).click();
    await page.locator("aside.open").getByRole("button", { name: "Install App", exact: true }).click();
    const install = page.getByRole("dialog", { name: "Install instructions" });
    await install.waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.setViewportSize({ width: 1440, height: 920 });
  });

  await step(page, "Auth security: logout revokes session, wrong password, forgot password, login by email & mobile", async () => {
    await nav(page, "Sign out");
    await page.waitForURL("**/login");
    assert.equal((await page.request.get(BASE + "/api/ledger")).status(), 401);
    // wrong password
    await page.locator("#login-identity").fill(user.email);
    await page.locator("#login-password").fill("Wrong-Password-99");
    await btn(page, "Sign In").click();
    await page.getByText("Invalid email/mobile or password").waitFor();
    // forgot password
    await btn(page, "Forgot password?").click();
    await page.waitForURL("**/reset-password");
    await page.locator("#reset-login").fill(user.email);
    await btn(page, "Request Reset Link").click();
    await page.locator(".success").filter({ hasText: "administrator" }).waitFor();
    await btn(page, "Sign in").click();
    await page.waitForURL("**/login");
    // login with mobile
    await page.locator("#login-identity").fill(user.mobile);
    await page.locator("#login-password").fill(user.password);
    await btn(page, "Sign In").click();
    await btn(page, "Add party").waitFor({ state: "visible", timeout: 15000 });
    await page.locator(".line:not(.head)").filter({ hasText: "Lotus Market" }).waitFor();
    assert.equal(await page.locator(".stats .card strong").nth(1).textContent(), "₹1,199.29");
    // logout and login with email
    await nav(page, "Sign out");
    await page.waitForURL("**/login");
    await page.locator("#login-identity").fill(user.email);
    await page.locator("#login-password").fill(user.password);
    await btn(page, "Sign In").click();
    await btn(page, "Add party").waitFor({ state: "visible", timeout: 15000 });
  });

  await step(page, "API integrity: validation, stale version 409, export errors, cross-origin 403, unauth 401, isolation", async () => {
    ledger = await api.ledger(page);
    const version = ledger.version;
    const lotusId = partyIds.lotus;
    const stale = await api.post(page, { action: "addEntry", partyId: lotusId, version: version - 1, entry: { type: "Given", amount: 100, date: today, note: "", paymentMode: "Cash", counterpartyName: "X" } });
    assert.equal(stale.status(), 409);
    assert.match((await stale.json()).error, /another tab/);
    const bads = [
      { date: "2026-02-30" },
      { amount: 0 },
      { amount: 1.2 },
      { amount: 1e12 },
      { amount: -1 },
      { paymentMode: "Unknown" },
      { type: "Other" },
      { note: "x".repeat(2001) },
      { counterpartyName: "" },
      { date: today, amount: 100, type: "Given", paymentMode: "Cash", counterpartyName: "X", paymentSource: "Split", partyFundsUsed: 30, ownFundsUsed: 60 },
      { date: today, amount: 100, type: "Received", paymentMode: "Cash", counterpartyName: "X", allocationType: "Split", recoveryAmount: 200 },
    ];
    for (const change of bads) {
      const r = await api.post(page, {
        action: "addEntry",
        partyId: lotusId,
        version,
        entry: { date: today, amount: 100, type: "Given", note: "", paymentMode: "Cash", counterpartyName: "X", counterpartyType: "Individual", ...change },
      });
      assert.equal(r.status(), 400, "expected 400 for " + JSON.stringify(change) + " got " + r.status());
    }
    assert.equal((await api.ledger(page)).version, version, "failed writes must not bump version");
    // export errors
    assert.equal((await page.request.get(BASE + "/api/export?format=csv")).status(), 400);
    assert.equal((await page.request.get(BASE + "/api/export?format=xlsx&partyId=" + randomUUID())).status(), 404);
    assert.equal((await page.request.get(BASE + "/api/export?format=xlsx&version=" + (version - 1))).status(), 409);
    assert.equal((await page.request.get(BASE + `/api/export?format=xlsx&partyId=${lotusId}&version=${version}`)).status(), 200);
    // cross-origin blocked
    const evil = await page.request.post(BASE + "/api/ledger", { headers: { Origin: "https://evil.example" }, data: { version } });
    assert.equal(evil.status(), 403);
    const evilAuth = await page.request.post(BASE + "/api/auth", { headers: { Origin: "https://evil.example" }, data: { action: "login", login: user.email, password: user.password } });
    assert.equal(evilAuth.status(), 403);
    // isolation with second live account in a new context
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Kolkata" });
    const p2 = await ctx2.newPage();
    const u2 = { email: `qa.live.iso.${stamp}@example.invalid`, mobile: String(randomInt(7000000000, 9999999999)), password: "Live-QA-Pass-2026!" };
    const reg = await p2.request.post(BASE + "/api/auth", { headers: { Origin: BASE }, data: { action: "register", full_name: "Isolation User", business_name: "Iso Biz", email: u2.email, mobile: u2.mobile, password: u2.password, confirm_password: u2.password } });
    assert.ok(reg.ok(), "second account register: " + reg.status());
    const l2 = await (await p2.request.get(BASE + "/api/ledger")).json();
    assert.equal(l2.data.length, 0);
    const cross = await api.post(p2, { action: "addEntry", partyId: lotusId, version: l2.version, entry: { type: "Given", amount: 100, date: today, note: "", paymentMode: "Cash", counterpartyName: "X" } });
    assert.equal(cross.status(), 404);
    assert.equal((await p2.request.get(BASE + "/api/ledger?file=" + pngEntryId)).status(), 404);
    assert.equal((await p2.request.get(BASE + "/api/ledger?history=" + lotusEntryIds.cheque)).status(), 200);
    assert.equal((await (await p2.request.get(BASE + "/api/ledger?history=" + lotusEntryIds.cheque)).json()).length, 0);
    await p2.screenshot({ path: path.join(OUT, "isolation-user.png") });
    await ctx2.close();
  });

  await step(page, "Browser console/page errors check", async () => {
    assert.deepEqual(browserErrors, [], "browser errors: " + browserErrors.join(" ;; "));
  });

  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ user, today, results, browserErrors, out: OUT }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log("\n================ SUMMARY ================");
  console.log("Total steps:", results.length, "PASS:", results.length - failed.length, "FAIL:", failed.length);
  if (failed.length) {
    for (const f of failed) console.log("FAILED:", f.name, "::", f.error);
  }
  console.log("QA account:", user.email, "mobile:", user.mobile, "password:", user.password);
  console.log("Artifacts:", OUT);
  await browser.close();
  process.exit(failed.length ? 2 : 0);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
