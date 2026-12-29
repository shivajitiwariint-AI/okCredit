import {
  test,
  expect,
  register,
  addParty,
  open,
  add,
  ledger,
} from "./helpers/auth";
import { sql } from "./helpers/db-reset";
test("P01 Reload session and check pre-migration row", async ({ page: p }) => {
  await register(p);
  await addParty(p);
  await open(p);
  await add(p, "Given", 750);
  const before = await ledger(p);
  await p.reload();
  await open(p);
  await expect(p.locator(".actions h1")).toHaveText("₹750");
  expect(await ledger(p)).toEqual(before);
  const old = await sql(
    "SELECT t.amount,t.date,t.payment_mode,t.recorded_at FROM transactions t JOIN users u ON u.id=t.user_id WHERE u.full_name='Pre-migration fixture' AND t.note='Synthetic preservation check'",
  );
  expect(old).toContainEqual({
    amount: 12005,
    date: "2026-01-02",
    payment_mode: null,
    recorded_at: null,
  });
});
