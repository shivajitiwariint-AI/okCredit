import { randomInt } from "node:crypto";
import {
  test,
  expect,
  register,
  login,
  button,
  addParty,
  open,
  add,
  nav,
  fillEntry,
  save,
  ledger,
  shot,
} from "./helpers/auth";
import { sql } from "./helpers/db-reset";

test("Opening balances, split funding and cheque details survive edits and restore", async ({
  page: p,
}) => {
  await register(p);
  await button(p, "Add party").click();
  await p.locator("#name").fill("Lotus Market");
  await p.locator("#kind").selectOption("Builder");
  await p.getByText("Add opening balance", { exact: false }).click();
  await p.getByLabel("Opening Balance Type").selectOption("receivable");
  await p.getByLabel("Opening Amount").fill("600.50");
  await save(p);
  await open(p);
  await expect(p.locator(".actions h1")).toHaveText("₹600.50");
  await expect(p.locator(".party-totals")).toContainText(
    "Opening balance ₹600.50 to receive",
  );
  await expect(p.locator(".party-totals")).toContainText("Total given ₹0");
  await expect(p.locator(".funds-bar")).toContainText(
    "Net cash movement · this party",
  );
  await expect(p.locator(".funds-bar strong")).toHaveText("₹0");
  await fillEntry(p, "Given", 200, { mode: "Cheque" });
  await p.locator(".expand-btn").click();
  await p.locator("#paymentSource").selectOption("Split");
  await p.locator("#partyFundsUsed").fill("120");
  await p.locator("#ownFundsUsed").fill("80");
  await p.locator("#chequeNumber").fill("000323");
  await p.locator("#chequeBank").fill("Fictional Bank");
  await p.locator("#chequeDate").fill("2026-10-02");
  await p.locator("#chequeStatus").selectOption("Cleared");
  await save(p);
  await expect(p.locator(".party-totals")).toContainText("Total given ₹200");
  await expect(p.locator(".funds-bar strong")).toHaveText("−₹200");
  await expect
    .soft(p.locator(".posting-amount small"))
    .toContainText("₹800.50");
  await button(p, "Edit party").click();
  await p.locator("#phone").fill("9800000111");
  await save(p);
  await expect.soft(p.locator(".actions h1")).toHaveText("₹800.50");
  const { data } = await ledger(p);
  expect.soft(data[0].entries[0]).toMatchObject({
    paymentSource: "Split",
    partyFundsUsed: 12000,
    ownFundsUsed: 8000,
    chequeNumber: "000323",
    chequeBank: "Fictional Bank",
    chequeDate: "2026-10-02",
    chequeStatus: "Cleared",
  });
  const backup = await (await p.request.get("/api/ledger?backup=1")).json();
  await nav(p, "Backup & restore");
  p.once("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "builder.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(p.locator("#toast")).toContainText("Backup restored");
  expect((await ledger(p)).data).toEqual(data);
  await p.reload();
  await open(p);
  await button(p, "Edit entry").click();
  await p.locator(".expand-btn").click();
  await expect(p.locator("#chequeNumber")).toHaveValue("000323");
});

test("Mobile navigation, history layout, profile and backup", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 780 });
  await register(p);
  await addParty(p);
  await open(p);
  await expect(p.locator(".mobile-bottom-nav")).toBeHidden();
  await add(p, "Received", "321.50", { note: "December collection" });
  await button(p, "Back to parties").click();
  const menu = p.locator(".mobile-bottom-nav");
  await button(menu, "Transactions").click();
  const row = p.locator(".history-row");
  await expect(row).toContainText("December collection");
  await button(p, "Show filters").click();
  await p.getByLabel("All payment modes").selectOption("UPI");
  await expect(row).toHaveCount(0);
  await button(p, "Clear filters").click();
  await expect(row).toHaveCount(1);
  await button(p, "Hide filters").click();
  for (const width of [320, 360, 390, 768, 1280, 1440]) {
    await p.setViewportSize({ width, height: 780 });
    const layout = await row.evaluate((el) => {
      const cells = Array.from(el.children, (c) =>
        c.getBoundingClientRect(),
      ).filter((r) => r.width);
      return {
        overlap: cells.some((a, i) =>
          cells
            .slice(i + 1)
            .some(
              (b) =>
                a.left < b.right &&
                a.right > b.left &&
                a.top < b.bottom &&
                a.bottom > b.top,
            ),
        ),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(layout).toEqual({ overlap: false, overflow: 0 });
  }
  await p.setViewportSize({ width: 360, height: 780 });
  await button(menu, "More").click();
  await nav(p, "My profile");
  await expect(p.locator("main")).toContainText("Indigo Trading");
  await button(p.locator("main"), "Backup & restore").click();
  await expect(button(p, "Download JSON")).toBeVisible();
  await button(menu, "Reminders").click();
  await expect(p.locator(".title h1")).toHaveText("Reminders");
  await button(menu, "Reports").click();
  await expect(p.locator(".title h1")).toHaveText("Reports");
});

test("Mobile password recovery with administrator-provided link", async ({
  page: p,
}) => {
  const u = await register(p);
  await nav(p, "Sign out");
  await p.setViewportSize({ width: 360, height: 750 });
  await button(p, "Forgot password?").click();
  await p.locator("#reset-login").fill(u.mobile);
  await p.locator(".auth-submit").click();
  await expect(p.locator(".success")).toContainText("administrator");
  const [row] = await sql(
    "SELECT password_reset_token token FROM users WHERE id=?",
    [u.id],
  );
  await p.goto("/reset-password?token=" + row.token);
  await p.locator("#reset-password").fill("Changed-QA-771!");
  await p.locator("#reset-confirm").fill("Changed-QA-771!");
  await button(p, "Reset Password").click();
  await expect(p.getByText("Password reset successfully")).toBeVisible();
  await login(p, { ...u, password: "Changed-QA-771!" });
});

test("Admin review, create, edit, reset password and delete a test user", async ({
  page: p,
}) => {
  const u = await register(p, "QA Ledger Review");
  await addParty(p);
  await open(p);
  await add(p, "Given", 550);
  await nav(p, "Sign out");
  const admin = await register(p, "QA Admin");
  await nav(p, "Sign out");
  await sql("UPDATE users SET role='superadmin' WHERE id=? AND email=?", [
    admin.id,
    admin.email,
  ]);
  await p.goto("/login");
  await p.locator("#login-identity").fill(admin.email);
  await p.locator("#login-password").fill(admin.password);
  await button(p, "Sign In").click();
  const search = p.getByLabel("Search users");
  await search.fill(u.email);
  const account = p.locator(".admin-user").filter({ hasText: u.email });
  await button(account, "Dashboard").click();
  await expect(p.locator(".account-dashboard")).toBeVisible();
  await expect(p.locator(".account-banner")).toContainText("QA Ledger Review");
  await button(p, "Back to all accounts").click();
  await button(account, "Parties").click();
  await button(p.locator(".admin-party"), "Dashboard").click();
  await expect(p.locator(".account-title p")).toContainText(
    "separate party dashboard",
  );
  await expect(p.locator(".posting")).toContainText("₹550");
  await expect(button(p, "Edit entry")).toHaveCount(0);
  await p.setViewportSize({ width: 360, height: 800 });
  await p.getByRole("tab", { name: "Transactions" }).click();
  await expect(p.locator(".history-row")).toContainText("Lotus Market");
  await shot(p, "admin-review");
  await expect(p.locator(".history-row .badge")).toBeVisible();
  await button(p, "Back to all accounts").click();
  await button(p, "Add user").click();
  const mobile = String(randomInt(7000000000, 9999999999));
  for (const [field, value] of Object.entries({
    "full-name": "QA New User",
    email: mobile + "@example.invalid",
    mobile,
    password: "QA-Pass-2026",
    confirm: "QA-Pass-2026",
  }))
    await p.locator("#admin-" + field).fill(value);
  await button(p, "Create user").click();
  await expect(p.locator("dialog")).toHaveCount(0);
  await search.fill(mobile);
  const user = p.locator(".admin-user").filter({ hasText: mobile });
  await button(user, "Edit").click();
  await p.locator("#admin-business").fill("Acorn Demo");
  await button(p, "Save changes").click();
  await expect(user).toContainText("Acorn Demo");
  await button(user, "Reset password").click();
  await p.locator("#admin-new-password").fill("New-Pass-2026");
  await p.locator("#admin-confirm").fill("New-Pass-2026");
  await button(p, "Update password").click();
  await expect(p.locator("dialog")).toHaveCount(0);
  p.once("dialog", (d) => d.accept());
  await button(user, "Delete").click();
  await expect(user).toHaveCount(0);
  await expect(p.getByText("No matching accounts")).toBeVisible();
});

test("Install help, service worker and offline recovery", async ({
  page: p,
  context,
}) => {
  await p.setViewportSize({ width: 360, height: 780 });
  await p.goto("/login");
  await button(p, "Install App").click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  const swState = await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return {
      active: reg.active?.scriptURL || "",
      caches: await caches.keys(),
    };
  });
  expect(swState.active).toContain("/sw.js");
  expect(swState.caches).toContain("dk-v3-static");
  expect(
    swState.caches.some(
      (k) => k.startsWith("dk-") && !k.startsWith("dk-v3"),
    ),
  ).toBe(false);
  const swRes = await p.request.get("/sw.js");
  expect(swRes.headers()["cache-control"]).toContain("no-store");
  await p.reload();
  await context.setOffline(true);
  await p.goto("/register");
  await expect(
    p.getByRole("heading", { name: "You are offline" }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(p.locator("#reg-full-name")).toBeVisible();
});
test("Medhavya attribution, favicon and installed app shortcuts", async ({
  page: p,
}) => {
  for (const width of [320, 768, 1440]) {
    await p.setViewportSize({ width, height: 820 });
    for (const route of ["login", "register", "reset-password"]) {
      await p.goto("/" + route);
      await expect(p.locator(".product-badge")).toHaveText(
        "Product of Medhavya",
      );
      await expect(p.locator(".product-badge")).toBeVisible();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBe(0);
      if (route === "login") await shot(p, "branding-" + width);
    }
  }
  const link = p.locator('link[rel="icon"][href^="/favicon.ico"]').first();
  const icon = await p.request.get(await link.getAttribute("href"));
  expect(icon.status()).toBe(200);
  expect((await icon.body()).subarray(0, 6).toString("hex")).toBe(
    "000001000300",
  );
  await register(p);
  await expect(p.locator(".product-badge")).toHaveCount(0);
  await expect(p.getByText("Product of Medhavya")).toHaveCount(0);
  const manifest = await (await p.request.get("/manifest.json")).json();
  for (const item of manifest.shortcuts) {
    await p.goto(item.url);
    const target = new URL(item.url, p.url()).searchParams.get("section");
    await expect(p.locator(".title h1")).toHaveText(
      new RegExp("^" + target + "$", "i"),
    );
    await expect(p.locator(".product-badge")).toHaveCount(0);
  }
});
