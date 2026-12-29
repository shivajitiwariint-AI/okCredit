import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  fillEntry,
  button,
  save,
  nav,
  shot,
  png,
  date,
} from "./helpers/auth";
test("Recorded local ledger walkthrough", async ({ page: p }) => {
  const pause = async (ms = 1400) => p.waitForTimeout(ms);
  await register(p);
  await addParty(p, "Lotus Market", "Customer", date());
  await open(p);
  await fillEntry(p, "Given", "10000", {
    note: "Wholesale order",
    mode: "Bank Transfer",
    date: date(-3),
    ref: "INV-820",
    file: await png(),
  });
  await pause();
  await save(p);
  await pause();
  await add(p, "Given", "2000", {
    note: "Additional order",
    date: date(-1),
    mode: "Cheque",
    ref: "CH-82",
  });
  await fillEntry(p, "Received", "5000", {
    note: "First payment",
    mode: "UPI",
    ref: "UPI-182",
  });
  await pause();
  await save(p);
  await pause();
  await fillEntry(p, "Received", "9000", {
    note: "Advance for next order",
    mode: "UPI",
    ref: "UPI-189",
  });
  await pause();
  await save(p);
  await expect(p.locator(".actions")).toContainText("To pay₹2,000");
  await pause();
  await p.mouse.wheel(0, 540);
  await pause(2000);
  await p.locator(".posting").first().getByLabel("Edit entry").click();
  await p.locator("#note").fill("Advance payment for January");
  await pause();
  await save(p);
  await p.locator("summary").first().click();
  await pause(2000);
  await nav(p, "Parties");
  await pause();
  await addParty(p, "Indigo Mill", "Supplier");
  await open(p, "Indigo Mill");
  await add(p, "Given", "7500.50", { note: "Cotton stock", mode: "Cash" });
  await nav(p, "Parties");
  await pause(2000);
  await nav(p, "Transactions");
  await pause(2000);
  await button(p, "Received").click();
  await p.getByLabel("All payment modes").selectOption("UPI");
  await pause(1800);
  await p.getByLabel("Search").fill("189");
  await expect(p.locator(".history-row")).toHaveCount(1);
  await pause();
  await p.locator(".history-row").click();
  await expect(p.locator(".highlighted")).toContainText("January");
  await pause(2000);
  await nav(p, "Reports");
  await pause(2300);
});
