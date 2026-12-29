import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  nav,
  button,
  date,
  save,
  shot,
} from "./helpers/auth";
import { balances } from "./helpers/db-reset";
test("D01 D02 Due, overdue, upcoming, settled, dashboard, report and SQL reconciliation", async ({
  page: p,
}) => {
  const u = await register(p);
  for (const [name, d, amount] of [
    ["Amber Florist", 0, 10000],
    ["Bay Traders", -1, -4000],
    ["Coral Tea", 1, 700],
    ["Dawn Shop", -2, 0],
  ]) {
    await addParty(p, name, amount < 0 ? "Supplier" : "Customer", date(d));
    await open(p, name);
    await add(p, amount < 0 ? "Received" : "Given", Math.abs(amount) || 500);
    if (!amount) await add(p, "Received", 500);
    await nav(p, "Parties");
  }
  const rows = await balances(u.id);
  expect(rows.map((r) => Number(r.balance))).toEqual([
    1000000, -400000, 70000, 0,
  ]);
  await expect(p.locator(".card strong")).toHaveText([
    "₹6,700",
    "₹10,700",
    "₹4,000",
  ]);
  await shot(p, "dashboard");
  const list = p.locator(".line:not(.head)");
  for (const [tab, name] of [
    ["Due today", "Amber"],
    ["Overdue", "Bay"],
  ]) {
    await button(p, tab).click();
    await expect(list).toHaveCount(1);
    await expect(list).toContainText(name);
  }
  await button(p, "Payment reminders").click();
  await expect(list).toHaveCount(2);
  await button(p, "Upcoming").click();
  await expect(list).toContainText("Coral");
  await open(p, "Coral");
  await button(p, "Set due date").click();
  await p.locator("#due").fill(date(-1));
  await save(p);
  await nav(p, "Parties");
  await button(p, "Overdue").click();
  await expect(list).toHaveCount(2);
  await nav(p, "Reports");
  await expect(p.locator(".foot")).toContainText("Net ₹6,700");
  await p.locator(".card").last().click();
  await expect(list).toHaveCount(1);
  await expect(list).toContainText("Bay Traders");
  await button(p, "Settled").click();
  await expect(list).toContainText("Dawn");
});
