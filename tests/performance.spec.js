import {
  test,
  expect,
  register,
  post,
  randomUUID,
  date,
  nav,
  ledger,
} from "./helpers/auth";
test("F01 100 parties and 1000 transactions load and save", async ({
  page: p,
}) => {
  await register(p);
  const data = Array.from({ length: 100 }, (_, i) => ({
    id: randomUUID(),
    name: "Sample " + i,
    phone: "",
    kind: i % 2 ? "Customer" : "Supplier",
    entries: Array.from({ length: 10 }, (_, j) => ({
      id: randomUUID(),
      date: date(-j),
      type: j % 2 ? "Received" : "Given",
      amount: 101 + j,
      note: "Example " + j,
      paymentMode: "Cash",
    })),
  }));
  const start = Date.now();
  const res = await post(
    p,
    { version: 0, action: "restore", data },
    "/api/ledger?restore=1",
  );
  expect(res.ok()).toBeTruthy();
  const saved = Date.now();
  await p.reload();
  await expect(p.locator(".line:not(.head)")).toHaveCount(100);
  const loaded = Date.now();
  await nav(p, "Transactions");
  await expect(p.locator(".history-row")).toHaveCount(1000);
  console.log(
    "Restore ms",
    saved - start,
    "parties load ms",
    loaded - saved,
    "history ms",
    Date.now() - loaded,
  );
  expect(saved - start).toBeLessThan(10000);
  expect(loaded - saved).toBeLessThan(5000);
});
