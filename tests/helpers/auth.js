import { test, expect } from "@playwright/test";
import { randomUUID, randomInt } from "node:crypto";
import { sql } from "./db-reset";
export { test, expect, randomUUID };
export const origin = "http://127.0.0.1:3001";
export const button = (p, name) => p.getByRole("button", { name, exact: true });
export const nav = (p, name) =>
  p.locator("aside").getByRole("button", { name, exact: true }).click();
export const shot = (p, name) =>
  p.screenshot({
    path: "qa-artifacts/access/" + name + ".png",
    fullPage: !name.startsWith("modal-") && !name.startsWith("ledger-"),
    animations: "disabled",
  });
export const ledger = async (p) => (await p.request.get("/api/ledger")).json();
export const post = (p, data, url = "/api/ledger") =>
  p.request.post(url, { headers: { Origin: origin }, data });
export const date = (offset = 0) => {
  const d = new Date(Date.now() + 19800000 + offset * 86400000);
  return d.toISOString().slice(0, 10);
};
export async function register(page, name = "Mira Kapoor") {
  const email = "qa-" + randomUUID() + "@example.invalid",
    mobile = String(randomInt(7000000000, 9999999999)),
    password = "Demo-Khata27!";
  await page.goto("/register");
  for (const [id, val] of Object.entries({
    "full-name": name,
    business: "Indigo Trading",
    email,
    mobile,
    password,
    confirm: password,
  }))
    await page.locator("#reg-" + id).fill(val);
  await button(page, "Create Account").click();
  await expect(button(page, "Add party")).toBeVisible();
  const [user] = await sql("SELECT id FROM users WHERE email=?", [email]);
  expect(user).toBeTruthy();
  return { ...user, email, mobile, password };
}
export async function login(p, u) {
  await p.goto("/login");
  await p.locator("#login-identity").fill(u.email);
  await p.locator("#login-password").fill(u.password);
  await button(p, "Sign In").click();
  await expect(button(p, "Add party")).toBeVisible();
}
export const dialog = (p) => p.getByRole("dialog");
export async function save(p) {
  await button(dialog(p), "Save").click();
  await expect(dialog(p)).toHaveCount(0);
}
export async function addParty(
  p,
  name = "Lotus Market",
  kind = "Customer",
  due = "",
) {
  await button(p, "Add party").click();
  await p.locator("#name").fill(name);
  await p.locator("#kind").selectOption(kind);
  await p.locator("#phone").fill("9800000101");
  if (due) await p.locator("#due").fill(due);
  await save(p);
}
export const open = (p, name = "Lotus Market") =>
  p.locator(".line").filter({ hasText: name }).click();
export async function fillEntry(p, type, amount, opts = {}) {
  await p.locator(".entry-actions").getByText(type, { exact: true }).click();
  if (opts.counterparty !== undefined) {
    await p.locator("#counterparty").fill(opts.counterparty);
    if (opts.counterpartyType) {
      const type = p.locator("#counterpartyType");
      if (await type.count()) await type.selectOption(opts.counterpartyType);
    }
    if (opts.mobile !== undefined)
      await p.locator("#counterpartyMobile").fill(opts.mobile);
  } else {
    await p.locator("#counterparty").fill("Test Counterparty");
  }
  if (opts.purpose) {
    await p.locator("#purpose").selectOption({ label: opts.purpose });
    if (opts.customPurpose) {
      const custom = p.locator("#customPurpose");
      if (await custom.count()) await custom.fill(opts.customPurpose);
    }
  }
  if (opts.project) await p.locator("#propertyProject").fill(opts.project);
  await p.locator("#amount").fill(String(amount));
  if (opts.date) await p.locator("#date").fill(opts.date);
  if (opts.mode) await p.locator("#paymentMode").selectOption(opts.mode);
  if (opts.ref) await p.locator("#reference").fill(opts.ref);
  if (opts.note) await p.locator("#note").fill(opts.note);
  if (opts.file)
    await dialog(p).locator("input[type=file]").setInputFiles(opts.file);
}
export async function add(p, ...args) {
  await fillEntry(p, ...args);
  await save(p);
}
export const action = (p, text) =>
  p.locator(".actions").getByText(text, { exact: true });
export async function download(p, name, filename) {
  const event = p.waitForEvent("download", { timeout: 15000 });
  await button(p, name).click();
  const file = await event;
  const path = "qa-artifacts/access/" + filename;
  await file.saveAs(path);
  return path;
}
export const png = async () => ({
  name: "receipt.png",
  mimeType: "image/png",
  buffer: await require("sharp")({
    create: { width: 160, height: 100, channels: 3, background: "#5246dd" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="160" height="100"><text x="20" y="55" font-size="20" fill="white">Receipt 182</text></svg>',
        ),
      },
    ])
    .png()
    .toBuffer(),
});
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
});
