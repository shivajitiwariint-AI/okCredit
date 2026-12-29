import {
  test,
  expect,
  register,
  login,
  nav,
  post,
  button,
  origin,
} from "./helpers/auth";
import { sql } from "./helpers/db-reset";
test("A01 Registration, logout, incorrect password, login and session revocation", async ({
  page: p,
}) => {
  const u = await register(p);
  const cookie = (await p.context().cookies())[0];
  expect(cookie.httpOnly).toBe(true);
  await nav(p, "Sign out");
  await expect(p.locator("#login-identity")).toBeVisible();
  expect((await p.request.get("/api/ledger")).status()).toBe(401);
  await p.locator("#login-identity").fill(u.email);
  await p.locator("#login-password").fill("wrong-password");
  await button(p, "Sign In").click();
  await expect(p.getByText("Invalid email/mobile or password")).toBeVisible();
  await login(p, u);
  expect((await p.context().cookies())[0].value).not.toBe(cookie.value);
  const r = await p.request.put("/api/auth", {
    headers: { Origin: origin },
    data: { action: "forgot_password", login: u.email },
  });
  expect(r.ok()).toBeTruthy();
  expect((await r.json()).resetUrl).toBeUndefined();
  const [{ token }] = await sql(
    "SELECT password_reset_token token FROM users WHERE id=?",
    [u.id],
  );
  const reset = () =>
    p.request.put("/api/auth", {
      headers: { Origin: origin },
      data: {
        action: "reset_password",
        token,
        new_password: "New-Synthetic-27",
      },
    });
  expect((await reset()).ok()).toBeTruthy();
  expect((await reset()).status()).toBe(400);
  expect((await p.request.get("/api/ledger")).status()).toBe(401);
  await login(p, { ...u, password: "New-Synthetic-27" });
});
test("A02 A03 Missing, expired and tampered cookie, cross-origin and malformed origin", async ({
  page: p,
}) => {
  for (const route of [
    "/api/ledger",
    "/api/export?format=xlsx",
    "/api/ledger?backup=1",
    "/api/ledger?file=bad",
  ])
    expect((await p.request.get(route)).status()).toBe(401);
  const u = await register(p);
  const cookie = (await p.context().cookies()).find(
    (c) => c.name === "khata_session",
  );
  for (const value of ["1.invalid", cookie.value + "a"]) {
    await p.context().addCookies([{ ...cookie, value }]);
    expect((await p.request.get("/api/ledger")).status()).toBe(401);
  }
  await p.context().addCookies([cookie]);
  for (const Origin of ["https://invalid.example", "not-a-url"])
    for (const path of ["/api/auth", "/api/ledger"])
      expect(
        (
          await p.request.post(path, { headers: { Origin }, data: {} })
        ).status(),
      ).toBe(403);
  await sql(
    "UPDATE sessions SET expires_at=DATE_SUB(NOW(),INTERVAL 1 MINUTE) WHERE user_id=?",
    [u.id],
  );
  expect((await p.request.get("/api/ledger")).status()).toBe(401);
});
