import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  nav,
  button,
  ledger,
  post,
  png,
  date,
  save,
} from "./helpers/auth";
import { sql } from "./helpers/db-reset";
test("S01 Two simultaneous saves from the same revision commit once", async ({
  page: p,
  context,
}) => {
  await register(p);
  await addParty(p);
  const other = await context.newPage();
  await other.goto("/");
  await open(other);
  await open(p);
  const { data, version } = await ledger(p);
  const change = {
    version,
    action: "addEntry",
    partyId: data[0].id,
    entry: {
      date: date(),
      paymentMode: "UPI",
      note: "",
      amount: 100,
      type: "Given",
      counterpartyName: "Test Counterparty",
      counterpartyType: "Individual",
    },
  };
  const res = await Promise.all([post(p, change), post(other, change)]);
  expect(res.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect((await ledger(p)).data[0].entries).toHaveLength(1);
});
test("S02 Independent owners, party/entry/attachment/history/export/backup isolation", async ({
  page: a,
  browser,
}) => {
  const owner = await register(a);
  await addParty(a);
  await open(a);
  await add(a, "Given", 45, { file: await png() });
  const first = await ledger(a);
  const party = first.data[0],
    entry = party.entries[0];
  const b = await browser.newPage({ baseURL: "http://127.0.0.1:3001" });
  const other = await register(b, "Isha Patel");
  expect(other.id).not.toBe(owner.id);
  expect((await ledger(b)).data).toEqual([]);
  await addParty(b, "Sunrise");
  const second = await ledger(b);
  const { version } = second;
  for (const action of [
    "editParty",
    "deleteParty",
    "addEntry",
    "editEntry",
    "deleteEntry",
  ]) {
    const r = await post(b, {
      version,
      user_id: owner.id,
      action,
      partyId: party.id,
      id: entry.id,
      entry,
      party,
    });
    expect(r.status()).toBe(404);
  }
  for (const action of ["editEntry", "deleteEntry"]) {
    const r = await post(b, {
      version,
      action,
      partyId: second.data[0].id,
      id: entry.id,
      entry,
    });
    expect(r.status()).toBe(404);
  }
  for (const path of [
    "/api/export?format=xlsx&partyId=" + party.id,
    "/api/export?format=pdf&partyId=" + party.id,
    "/api/ledger?file=" + entry.id,
  ]) {
    expect((await b.request.get(path)).status()).toBe(404);
  }
  expect(
    await (await b.request.get("/api/ledger?history=" + entry.id)).json(),
  ).toEqual([]);
  const copy = await (await a.request.get("/api/ledger?backup=1")).json();
  expect(
    (
      await post(
        b,
        { action: "restore", version, data: copy },
        "/api/ledger?restore=1",
      )
    ).status(),
  ).toBe(409);
  const backupB = await (await b.request.get("/api/ledger?backup=1")).json();
  expect(
    backupB.map(({ contacts, ...party }) => party),
  ).toEqual(second.data);
  expect(await ledger(a)).toEqual(first);
  expect(await ledger(b)).toEqual(second);
  await add(a, "Received", 5);
  expect(await ledger(b)).toEqual(second);
  await b.close();
});
test("S03 Literal special characters round-trip as text", async ({
  page: p,
}) => {
  await register(p);
  await addParty(p, "O'Brien & Co.");
  await open(p, "O'Brien");
  const note = "<b>Sample & 'quoted'</b>";
  await add(p, "Given", 75, { note });
  await expect(p.locator(".posting-info p").first()).toHaveText(note);
  await expect(p.locator(".posting-info p").first().locator("b")).toHaveCount(0);
});
test("S04 Confirm party deletion, retain audit, remove attachments", async ({
  page: p,
}) => {
  const u = await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Received", 12, { file: await png() });
  const id = (await ledger(p)).data[0].entries[0].id;
  p.once("dialog", (d) => d.dismiss());
  await button(p, "Delete party").click();
  await expect(p.locator(".posting")).toHaveCount(1);
  p.once("dialog", (d) => d.accept());
  await button(p, "Delete party").click();
  await expect(button(p, "Add party")).toBeVisible();
  expect((await ledger(p)).data).toEqual([]);
  expect(
    await sql(
      "SELECT transaction_id FROM transaction_files WHERE transaction_id=?",
      [id],
    ),
  ).toHaveLength(0);
  expect(
    await sql(
      "SELECT action FROM transaction_audit WHERE user_id=? ORDER BY id",
      [u.id],
    ),
  ).toEqual([{ action: "Created" }, { action: "Party deleted" }]);
});
