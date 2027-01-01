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
  shot,
  date,
  nav,
  ledger,
  png,
  post,
} from "./helpers/auth";
import { balances, sql } from "./helpers/db-reset";
test("T01 T02 T07 Customer, live preview, double save, backdate, edit, delete and audit", async ({
  page: p,
}) => {
  const user = await register(p);
  await addParty(p);
  await open(p);
  await fillEntry(p, "Given", 1000, {
    mode: "UPI",
    ref: "UPI-182",
    note: "Tea delivery",
    file: await png(),
  });
  await expect(dialog(p).getByLabel("Main party (read-only)")).toHaveValue("Lotus Market");
  await expect(dialog(p).getByLabel("Main party (read-only)")).toHaveJSProperty(
    "readOnly",
    true,
  );
  await expect(p.locator("#date")).toHaveValue(date());
  await expect(p.locator("output")).toHaveText("₹1,000 · To receive");
  await shot(p, "entry-modal");
  await dialog(p)
    .locator("form")
    .evaluate((f) => {
      f.requestSubmit();
      f.requestSubmit();
    });
  await expect(dialog(p)).toHaveCount(0);
  await expect(p.locator(".posting")).toHaveCount(1);
  await expect
    .poll(() => p.locator(".preview img").evaluate((i) => i.naturalWidth))
    .toBe(160);
  await add(p, "Received", 400, { note: "Collection", mode: "Bank Transfer" });
  await expect(p.locator(".actions h1")).toHaveText("₹600");
  await expect(p.locator(".day-heading")).toHaveCount(1);
  await p.locator(".posting").first().getByLabel("Edit entry").click();
  await p.locator("#amount").fill("500");
  await p.locator("#date").fill(date(-3));
  await expect(p.locator("output")).toHaveText("₹500 · To receive");
  await save(p);
  await expect(p.locator(".posting").last()).toContainText(
    "Balance ₹500 · To pay",
  );
  await expect(p.locator(".posting").first()).toContainText(
    "Balance ₹500 · To receive",
  );
  await p.locator(".posting").last().locator("summary").click();
  await expect(p.locator(".revision").first()).toContainText("Received · ₹400");
  await expect(p.locator(".revision").first()).toContainText("Received · ₹500");
  await add(p, "Given", 200, {
    date: date(-6),
    mode: "Cheque",
    note: "Opening stock",
  });
  await expect(p.locator(".day-heading")).toHaveCount(3);
  await expect(p.locator(".posting-amount small")).toHaveText([
    "Balance ₹700 · To receive",
    "Balance ₹300 · To pay",
    "Balance ₹200 · To receive",
  ]);
  await shot(p, "ledger");
  await button(p.locator(".tabs"), "Received").click();
  await expect(p.locator(".posting")).toHaveCount(1);
  await expect(p.locator(".posting")).toContainText("Balance ₹300 · To pay");
  p.once("dialog", (d) => d.dismiss());
  await button(p, "Delete entry").click();
  await expect(p.locator(".posting")).toHaveCount(1);
  p.once("dialog", (d) => d.accept());
  await button(p, "Delete entry").click();
  await expect(p.locator(".actions h1")).toHaveText("₹1,200");
  await button(p, "Clear filters").click();
  await expect(p.locator(".posting-amount small")).toHaveText([
    "Balance ₹1,200 · To receive",
    "Balance ₹200 · To receive",
  ]);
  expect((await balances(user.id))[0].balance).toBe("120000");
  expect(
    (
      await sql(
        "SELECT action FROM transaction_audit WHERE user_id=? ORDER BY id",
        [user.id],
      )
    ).map((r) => r.action),
  ).toEqual(["Created", "Created", "Edited", "Created", "Deleted"]);
  await nav(p, "Parties");
  await expect(p.locator(".card strong").first()).toHaveText("₹1,200");
});
test("T03 T04 T06 Supplier sign, decimal precision, overpayment and settlement", async ({
  page: p,
}) => {
  const u = await register(p);
  await addParty(p, "Violet Supply", "Supplier");
  await open(p, "Violet Supply");
  await add(p, "Received", 500);
  await add(p, "Given", 200);
  await expect(p.locator(".actions")).toContainText("To pay₹300");
  await add(p, "Given", 300);
  await expect(p.locator(".actions")).toContainText("Settled₹0");
  await add(p, "Given", "0.10");
  await add(p, "Given", "0.20");
  await expect(p.locator(".actions h1")).toHaveText("₹0.30");
  expect((await balances(u.id))[0].balance).toBe("30");
  await fillEntry(p, "Received", "1.31", { mode: "Other" });
  await expect(p.locator("output")).toHaveText("₹1.01 · To pay");
  await save(p);
  expect((await balances(u.id))[0].balance).toBe("-101");
  await add(p, "Given", "1.01");
  await expect(p.locator(".actions")).toContainText("Settled₹0");
});
test("T05 invalid amounts, dates, attachment bytes and payment mode leave version unchanged", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p);
  await open(p);
  await fillEntry(p, "Given", "0");
  for (const v of ["0", "-1", "0.001", "1e3", "1000000000"]) {
    await p.locator("#amount").fill(v);
    await button(dialog(p), "Save").click();
    await expect(dialog(p).getByRole("alert")).toBeVisible();
  }
  await button(p, "Cancel").click();
  const { version, data } = await ledger(p);
  for (const change of [
    { date: "2026-02-30" },
    { amount: 0 },
    { amount: 1.2 },
    { amount: 1e12 },
    { amount: -1 },
    { paymentMode: "Unknown" },
    { file: { mime: "image/png", data: "AAAA" } },
    { file: { mime: "application/pdf", data: "AAAA" } },
    { file: { mime: "image/png", data: "AAAA".repeat(270000) } },
  ]) {
    const r = await post(p, {
      action: "addEntry",
      partyId: data[0].id,
      version,
      entry: {
        date: date(),
        amount: 100,
        type: "Given",
        note: "",
        paymentMode: "Cash",
        counterpartyName: "Test Counterparty",
        counterpartyType: "Individual",
        ...change,
      },
    });
    expect(r.status()).toBe(400);
  }
  expect(await ledger(p)).toEqual({ version, data, contacts: [] });
});
test("T08 Duplicate party names are blocked; parties and accounts stay separate", async ({
  page: p,
}) => {
  const u = await register(p);
  await addParty(p);
  await nav(p, "Parties");

  // UI pre-check: case, spacing and a different party type must not create a duplicate.
  await button(p, "Add party").click();
  await p.locator("#name").fill("  lotus   market  ");
  await p.locator("#kind").selectOption("Supplier");
  await button(dialog(p), "Save").click();
  await expect(dialog(p).getByRole("alert")).toContainText("already exists");
  await expect(dialog(p)).toHaveCount(1);
  await dialog(p).getByRole("button", { name: "Close" }).click();
  await expect(dialog(p)).toHaveCount(0);

  // Server-side check: direct API calls are rejected too.
  const beforeDup = await ledger(p);
  const dupRes = await post(p, {
    action: "addParty",
    version: beforeDup.version,
    party: { name: "LOTUS MARKET", kind: "Supplier" },
  });
  expect(dupRes.status()).toBe(409);
  expect((await dupRes.json()).error).toContain("already exists");
  expect((await ledger(p)).version).toBe(beforeDup.version);

  await addParty(p, "Lotus Supplier", "Supplier");
  await button(p, "Suppliers").click();
  await open(p, "Lotus Supplier");
  for (const [kind, n, expected] of [
    ["Given", 10000, "₹10,000"],
    ["Given", 2000, "₹12,000"],
    ["Received", 5000, "₹7,000"],
    ["Received", 9000, "₹2,000"],
  ]) {
    await add(p, kind, n);
    await expect(p.locator(".actions h1")).toHaveText(expected);
  }
  await expect(p.locator(".actions")).toContainText("To pay");
  const rows = await balances(u.id);
  expect(rows.map((r) => Number(r.balance)).sort()).toEqual([-200000, 0]);

  // Renaming another party onto an existing name is blocked as well.
  const beforeEdit = await ledger(p);
  const supplier = beforeEdit.data.find((x) => x.name === "Lotus Supplier");
  const editDup = await post(p, {
    action: "editParty",
    version: beforeEdit.version,
    partyId: supplier.id,
    party: { ...supplier, name: " lotus market " },
  });
  expect(editDup.status()).toBe(409);
  expect((await editDup.json()).error).toContain("already exists");

  await nav(p, "Parties");
  await button(p, "Customers").click();
  await open(p, "Lotus Market");
  await expect(p.locator(".posting")).toHaveCount(0);

  // The same party name remains valid in a different account.
  await nav(p, "Sign out");
  await register(p, "Second Owner");
  await addParty(p, "Lotus Market");
  await expect(
    p.locator(".line:not(.head)").filter({ hasText: "Lotus Market" }),
  ).toHaveCount(1);
});
test("T09 Edit metadata and remove receipt without altering other entries", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", "28.05", { file: await png(), mode: "UPI" });
  const old = (await ledger(p)).data[0].entries[0];
  await add(p, "Given", 300);
  const untouched = (await ledger(p)).data[0].entries[1];
  await p.locator(".posting").last().getByLabel("Edit entry").click();
  await p.locator("#paymentMode").selectOption("Other");
  await p.locator("#reference").fill("REF22");
  await p.getByLabel("Remove existing attachment").check();
  await save(p);
  const now = (await ledger(p)).data[0].entries;
  expect(now[0]).toEqual({
    ...old,
    reference: "REF22",
    paymentMode: "Other",
    attachment: null,
  });
  expect(now[1]).toEqual(untouched);
  expect((await p.request.get("/api/ledger?file=" + old.id)).status()).toBe(
    404,
  );
});
