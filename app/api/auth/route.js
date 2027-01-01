import {registerAccess,getUserAccessStatus} from "../../../lib/access";
import { NextResponse } from "next/server";
import { db } from "../../../lib/db";
import {
  sameOrigin,
  checkLoginThrottle,
  recordLoginFailure,
  resetLoginThrottle,
  getClientIp,
  getUserBySession,
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
  validateEmail,
  validateMobile,
  cleanupExpiredSessions,
} from "../../../lib/auth";
import { randomBytes } from "node:crypto";
export const runtime = "nodejs";
const fail = (error, status) => NextResponse.json({ error }, { status });
const id = (v) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);

export async function GET(req) {
  const user = await getUserBySession(req);
  return NextResponse.json({
    authenticated: !!user,
    user: user
      ? {
          id: user.id,
          full_name: user.full_name,
          business_name: user.business_name,
          email: user.email,
          mobile: user.mobile,
          is_legacy: user.is_legacy,
          role: user.role,
        }
      : null,
  });
}

export async function POST(req) {
  if (!sameOrigin(req)) return fail("Forbidden", 403);
  const ip = getClientIp(req);
  try {
    const body = await req.json();
    if (
      !body ||
      Object.values(body).some((v) => typeof v !== "string" && v !== null)
    )
      return fail("Invalid input", 400);
    const { action } = body;

    // REGISTRATION
    if (action === "register") {
      const {
        full_name,
        business_name,
        email,
        mobile,
        password,
        confirm_password,
      } = body;
      if (
        !full_name ||
        !full_name.trim() ||
        full_name.length > 100 ||
        business_name?.length > 100
      )
        return fail("Full name is required", 400);
      if (!email || email.length > 255 || !validateEmail(email))
        return fail("Valid email is required", 400);
      if (!mobile || !validateMobile(mobile))
        return fail("Valid mobile number is required", 400);
      if (!password || password.length < 8)
        return fail("Password must be at least 8 characters", 400);
      if (password !== confirm_password)
        return fail("Passwords do not match", 400);

      const c = await db().getConnection();
      try {
        const [existing] = await c.execute(
          "SELECT id FROM users WHERE email=? OR mobile=?",
          [email, mobile],
        );
        if (existing.length > 0)
          return fail("Email or mobile already registered", 409);
        const passwordHash = await hashPassword(password);
        const userId = randomBytes(16).toString("hex");
        await c.beginTransaction();
        await c.execute(
          "INSERT INTO users(id,full_name,business_name,email,mobile,password_hash,is_legacy) VALUES(?,?,?,?,?,?,0)",
          [
            userId,
            full_name.trim(),
            business_name ? business_name.trim() : null,
            email.toLowerCase(),
            mobile,
            passwordHash,
          ],
        );
        const enabled=await registerAccess(c,userId);
        const res = NextResponse.json({
          ok: true,restricted:!enabled,
          user: {
            id: userId,
            full_name,
            business_name,
            email,
            mobile,
            role: "user",
          },
        });
        await createSession(userId, res, c);await c.commit();
        return res;
      }catch(e){await c.rollback();if(e.code==="ER_DUP_ENTRY")return fail("Email or mobile already registered",409);throw e} finally {
        c.release();
      }
    }

    // LOGIN
    if (action === "login") {
      const throttle = checkLoginThrottle(ip);
      if (!throttle.allowed) {
        return fail("Too many login attempts. Try again later.", 429);
      }
      const { login, password } = body;
      if (!login || !password)
        return fail("Login and password are required", 400);
      const c = await db().getConnection();
      try {
        const [users] = await c.execute(
          "SELECT id,full_name,business_name,email,mobile,password_hash,is_legacy,role FROM users WHERE email=? OR mobile=?",
          [login, login],
        );
        if (users.length === 0) {
          recordLoginFailure(ip);
          return fail("Invalid email/mobile or password", 401);
        }
        const user = users[0];
        const valid = await verifyPassword(password, user.password_hash);
        if (!valid) {
          recordLoginFailure(ip);
          return fail("Invalid email/mobile or password", 401);
        }
        resetLoginThrottle(ip);
        if(user.role==="user")try{await c.execute("UPDATE user_access SET last_login_at=UTC_TIMESTAMP(3) WHERE user_id=?",[user.id])}catch(e){if(e.code!=="ER_NO_SUCH_TABLE")throw e}
        const res = NextResponse.json({
          ok: true,
          user: {
            id: user.id,
            full_name: user.full_name,
            business_name: user.business_name,
            email: user.email,
            mobile: user.mobile,
            is_legacy: user.is_legacy,
            role: user.role,
          },
        });
        await createSession(user.id, res, c);
        return res;
      } finally {
        c.release();
      }
    }

    return fail("Invalid action", 400);
  } catch (e) {
    recordLoginFailure(ip);
    return fail("Authentication error", 500);
  }
}

export async function PUT(req) {
  if (!sameOrigin(req)) return fail("Forbidden", 403);
  try {
    const user = await getUserBySession(req);

    const body = await req.json();
    if (
      !body ||
      Object.values(body).some((v) => typeof v !== "string" && v !== null)
    )
      return fail("Invalid input", 400);
    const { action } = body;

    if (action === "change_password") {
      if (!user) return fail("Login required", 401);
      const { current_password, new_password } = body;
      if (!current_password || !new_password)
        return fail("Both passwords required", 400);
      if (new_password.length < 8)
        return fail("Password must be at least 8 characters", 400);
      const c = await db().getConnection();
      try {
        const [users] = await c.execute(
          "SELECT password_hash FROM users WHERE id=?",
          [user.id],
        );
        if (users.length === 0) return fail("User not found", 404);
        const valid = await verifyPassword(
          current_password,
          users[0].password_hash,
        );
        if (!valid) return fail("Current password is incorrect", 401);
        const hash = await hashPassword(new_password);
        await c.execute(
          "UPDATE users SET password_hash=?,password_reset_token=NULL,password_reset_expires=NULL WHERE id=?",
          [hash, user.id],
        );
        return NextResponse.json({ ok: true });
      } finally {
        c.release();
      }
    }

    if (action === "forgot_password") {
      const { login } = body;
      if (!login) return fail("Email or mobile required", 400);
      const c = await db().getConnection();
      try {
        const [users] = await c.execute(
          "SELECT id,email,mobile FROM users WHERE email=? OR mobile=?",
          [login, login],
        );
        const message =
          "If registered, the reset link is available to the local server administrator.";
        if (users.length === 0) return NextResponse.json({ ok: true, message });
        const user = users[0];
        const resetToken = randomBytes(32).toString("hex");
        await c.execute(
          "UPDATE users SET password_reset_token=?,password_reset_expires=DATE_ADD(NOW(),INTERVAL 1 HOUR) WHERE id=?",
          [resetToken, user.id],
        );
        const resetUrl = `${req.headers.get("origin")}/reset-password?token=${resetToken}`;
        console.log(`Password reset for ${user.email}: ${resetUrl}`);
        return NextResponse.json({ ok: true, message });
      } finally {
        c.release();
      }
    }

    if (action === "reset_password") {
      const { token, new_password } = body;
      if (!/^[0-9a-f]{64}$/.test(token) || !new_password)
        return fail("Token and password required", 400);
      if (new_password.length < 8)
        return fail("Password must be at least 8 characters", 400);
      const c = await db().getConnection();
      try {
        const [users] = await c.execute(
          "SELECT id FROM users WHERE password_reset_token=? AND password_reset_expires>NOW()",
          [token],
        );
        if (users.length === 0)
          return fail("Invalid or expired reset token", 400);
        const hash = await hashPassword(new_password);
        const [result] = await c.execute(
          "UPDATE users SET password_hash=?,password_reset_token=NULL,password_reset_expires=NULL WHERE id=? AND password_reset_token=? AND password_reset_expires>NOW()",
          [hash, users[0].id, token],
        );
        if (!result.affectedRows)
          return fail("Invalid or expired reset token", 400);
        await c.execute("DELETE FROM sessions WHERE user_id=?", [users[0].id]);
        return NextResponse.json({ ok: true });
      } finally {
        c.release();
      }
    }

    return fail("Invalid action", 400);
  } catch (e) {
    console.error(e.code || e.name);
    return fail("Error", 500);
  }
}

export async function DELETE(req) {
  if (!sameOrigin(req)) return fail("Forbidden", 403);
  await destroySession(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("khata_session");
  return res;
}

// Periodic cleanup
setInterval(()=>cleanupExpiredSessions().catch(()=>{}),60*60*1000).unref();
