import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  nav,
  ledger,
  png,
  download,
  post,
} from "./helpers/auth";
import { balances } from "./helpers/db-reset";
import fs from "node:fs";
test("B01 B02 Backup, cancellation, rollback, attachment round trip and legacy JSON", async ({
  page: p,
}) => {
  const u = await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", "12.34", {
    file: await png(),
    note: "Back up",
    mode: "Cheque",
    ref: "REF-9",
  });
  const { data } = await ledger(p);
  await nav(p, "Backup & restore");
  const file = await download(p, "Download JSON", "roundtrip.json");
  const copy = JSON.parse(fs.readFileSync(file));
  expect(copy[0].entries[0].file.mime).toBe("image/png");
  await nav(p, "Parties");
  await addParty(p, "Extra");
  await nav(p, "Backup & restore");
  const current = await ledger(p);
  const input = p.locator("input[type=file]");
  await input.setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(p.locator(".error")).toBeVisible();
  p.once("dialog", (d) => d.dismiss());
  await input.setInputFiles(file);
  expect(await ledger(p)).toEqual(current);
  const broken = structuredClone(copy);
  broken[0].entries[0].file.data = "AAAA";
  expect(
    (
      await post(
        p,
        { action: "restore", data: broken, version: current.version },
        "/api/ledger?restore=1",
      )
    ).status(),
  ).toBe(400);
  expect(await ledger(p)).toEqual(current);
  p.once("dialog", (d) => d.accept());
  await input.setInputFiles(file);
  await expect(p.locator("#toast")).toContainText("Backup restored");
  expect((await ledger(p)).data).toEqual(data);
  expect((await balances(u.id))[0].balance).toBe("1234");
  await nav(p, "Parties");
  await open(p);
  await expect
    .poll(() => p.locator("img").evaluate((i) => i.naturalWidth))
    .toBe(160);
  const t = copy[0].entries[0];
  for (const key of [
    "paymentMode",
    "reference",
    "recordedAt",
    "file",
    "attachment",
  ])
    delete t[key];
  expect(
    (
      await post(
        p,
        { action: "restore", data: copy, version: (await ledger(p)).version },
        "/api/ledger?restore=1",
      )
    ).ok(),
  ).toBeTruthy();
  expect((await ledger(p)).data[0].entries[0].paymentMode).toBeNull();
});
