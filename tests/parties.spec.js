import {
  test,
  expect,
  register,
  addParty,
  open,
  button,
  save,
  nav,
  shot,
} from "./helpers/auth";
test("C01 C02 Add and edit both party types, search and persist", async ({
  page: p,
}) => {
  await register(p);
  for (const [name, kind] of [
    ["Orchid Market", "Customer"],
    ["Blue Mill", "Supplier"],
  ]) {
    await addParty(p, name, kind);
    await button(p, kind + "s").click();
    await expect(p.locator(".line:not(.head)")).toHaveCount(1);
    await open(p, name);
    await button(p, "Edit party").click();
    await p.locator("#phone").fill("9900000901");
    await p.locator("#name").fill(name + " West");
    await save(p);
    await nav(p, "Parties");
  }
  await p.reload();
  await p.getByLabel("Search").fill("mill");
  await expect(p.locator(".line:not(.head)")).toHaveText([
    /Blue Mill WestSupplier · 9900000901/,
  ]);
  await p.getByLabel("Search").fill("9900000901");
  await expect(p.locator(".line:not(.head)")).toHaveCount(2);
});
test("C03 Blank names, length limits and invalid phones", async ({
  page: p,
}) => {
  await register(p);
  await button(p, "Add party").click();
  await p.locator("#name").fill("  ");
  await button(p, "Save").click();
  await expect(p.locator(".error")).toContainText("Name");
  await p.locator("#name").fill("x".repeat(120));
  await expect(p.locator("#name")).toHaveValue("x".repeat(100));
  await p.locator("#phone").fill("invalid");
  await button(p, "Save").click();
  await expect(p.locator(".error")).toContainText("phone");
  await button(p, "Cancel").click();
  await expect(p.locator(".line:not(.head)")).toHaveCount(0);
});
