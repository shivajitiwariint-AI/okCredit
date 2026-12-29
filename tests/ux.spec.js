import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  nav,
  button,
  dialog,
  fillEntry,
  shot,
  save,
} from "./helpers/auth";
async function fits(p) {
  const issues = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        "main,header,dialog,.posting,.history-row,.filter-bar,.entry-actions,.line:not(.head),.stats,.entry-fields,.projection",
      ),
    ]
      .filter(
        (e) =>
          e.clientWidth &&
          (e.scrollWidth > e.clientWidth + 1 ||
            e.getBoundingClientRect().right > innerWidth + 1 ||
            e.getBoundingClientRect().left < 0),
      )
      .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
  );
  expect(issues).toEqual([]);
}
test("U01 Desktop, tablet, mobile and sticky actions", async ({ page: p }) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", "123456.75", {
    note: "Wholesale invoice for groceries",
    ref: "INV-311",
  });
  await add(p, "Received", 2000);
  for (const width of [1440, 768, 390, 360]) {
    await p.setViewportSize({ width, height: 844 });
    await fits(p);
    if (width <= 390) {
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const box = await p.locator(".entry-actions").boundingBox();
      expect(box.y + box.height).toBeCloseTo(844, 0);
      await p.evaluate(() => window.scrollTo(0, 0));
    }
    await shot(p, "ledger-" + width);
    await fillEntry(p, "Received", "10.50");
    await fits(p);
    await p.locator(".entry-dialog").evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await expect(button(p, "Save")).toBeInViewport({ ratio: 1 });
    await expect(button(p, "Cancel")).toBeInViewport({ ratio: 1 });
    await shot(p, "modal-" + width);
    await button(p, "Cancel").click();
  }
  await fillEntry(p, "Given", "15.25");
  await save(p);
  await expect(p.locator(".actions h1")).toHaveText("₹1,21,472");
  await button(p, "Menu").click();
  await nav(p, "Transactions");
  for (const width of [360, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    await fits(p);
    await shot(p, "history-" + width);
  }
  await nav(p, "Parties");
  for (const width of [1440, 768, 390, 360]) {
    await p.setViewportSize({ width, height: 844 });
    await fits(p);
    await shot(p, "parties-" + width);
  }
});
test("U02 Keyboard dialog open, labels, tabbing, escape and submit", async ({
  page: p,
}) => {
  await register(p);
  await button(p, "Add party").focus();
  await p.keyboard.press("Enter");
  await expect(dialog(p)).toBeVisible();
  await p.getByLabel("Name", { exact: true }).fill("Riverbank");
  await p.keyboard.press("Tab");
  await expect(p.locator("#kind")).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(dialog(p)).toHaveCount(0);
  await addParty(p);
  await open(p);
  await fillEntry(p, "Given", "10");
  await p.keyboard.press("Enter");
  await expect(p.locator(".posting")).toHaveCount(1);
});
