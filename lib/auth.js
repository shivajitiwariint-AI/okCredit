import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { db } from "./db.js";

const SALT_ROUNDS = 10;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LOGIN_ATTEMPTS = new Map(); // ip -> { count, firstAttempt, blockedUntil }
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const WINDOW_MS = 15 * 60 * 1000; // 15 minute window

export function equal(a, b) {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function sign(v) {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32 || s.startsWith("replace-with"))
    throw Error("Configure SESSION_SECRET");
  return createHmac("sha256", s).update(v).digest("hex");
}

export function token() {
  const v = String(Date.now() + SESSION_TTL_MS);
  const nonce = randomBytes(24).toString("hex");
  return v + "." + sign(v + "." + nonce) + "." + nonce;
}

export async function hashPassword(password) {
  return await bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  return await bcrypt.compare(password, hash);
}

export async function getUserBySession(req, strict=false) {
  try {
    const cookie = req.cookies.get("khata_session")?.value || "";
    const [v, s, nonce] = cookie.split(".");
    if (!v || !s || Number(v) <= Date.now()) return null;
    if (!equal(s, sign(nonce ? v + "." + nonce : v))) return null;
    const tokenHash = createHmac("sha256", process.env.SESSION_SECRET)
      .update(cookie)
      .digest("hex");
    const c = await db().getConnection();
    try {
      const [rows] = await c.query(
        "SELECT u.id,u.full_name,u.business_name,u.email,u.mobile,u.is_legacy,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>NOW() AND u.id IS NOT NULL",
        [tokenHash],
      );
      if (rows.length === 0) return null;
      return rows[0];
    } finally {
      c.release();
    }
  } catch (e) {
    if(strict)throw e;
    return null;
  }
}

export async function getUserById(userId) {
  const c = await db().getConnection();
  try {
    const [rows] = await c.query(
      "SELECT id,full_name,business_name,email,mobile,is_legacy,role,email_verified FROM users WHERE id=?",
      [userId],
    );
    return rows.length > 0 ? rows[0] : null;
  } finally {
    c.release();
  }
}

export async function createSession(userId, res, connection) {
  const sessionToken = token();

  const tokenHash = createHmac("sha256", process.env.SESSION_SECRET)
    .update(sessionToken)
    .digest("hex");
  const sessionId = randomBytes(16).toString("hex");
  const c = connection || (await db().getConnection());
  try {
    await c.execute(
      "INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,DATE_ADD(NOW(), INTERVAL 7 DAY))",
      [sessionId, userId, tokenHash],
    );
    res.cookies.set("khata_session", sessionToken, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
      secure: process.env.NODE_ENV === "production",
    });
  } finally {
    if (!connection) c.release();
  }
  return { userId, token: sessionToken };
}

export async function destroySession(req) {
  try {
    const cookie = req.cookies.get("khata_session")?.value || "";
    const tokenHash = createHmac("sha256", process.env.SESSION_SECRET)
      .update(cookie)
      .digest("hex");
    const c = await db().getConnection();
    try {
      await c.execute("DELETE FROM sessions WHERE token_hash=?", [tokenHash]);
    } finally {
      c.release();
    }
  } catch {}
}

export async function cleanupExpiredSessions() {
  const c = await db().getConnection();
  try {
    await c.execute("DELETE FROM sessions WHERE expires_at<=NOW()");
  } finally {
    c.release();
  }
}

export function sameOrigin(req) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const h = req.headers.get("host");
    const [host, port] = h.split(":");
    const expectedPort = port || (o.protocol === "https:" ? "443" : "80");
    const originPort = o.port || (o.protocol === "https:" ? "443" : "80");
    return (
      o.protocol === req.nextUrl.protocol &&
      o.hostname === host &&
      String(originPort) === String(expectedPort)
    );
  } catch {
    return false;
  }
}

export function checkLoginThrottle(ip) {
  const now = Date.now();
  const rec = LOGIN_ATTEMPTS.get(ip);
  if (!rec) {
    LOGIN_ATTEMPTS.set(ip, { count: 0, firstAttempt: now, blockedUntil: 0 });
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }
  if (rec.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.ceil((rec.blockedUntil - now) / 1000),
    };
  }
  if (now - rec.firstAttempt > WINDOW_MS) {
    LOGIN_ATTEMPTS.set(ip, { count: 0, firstAttempt: now, blockedUntil: 0 });
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }
  return {
    allowed: rec.count < MAX_FAILED_ATTEMPTS,
    remaining: Math.max(0, MAX_FAILED_ATTEMPTS - rec.count),
  };
}

export function recordLoginFailure(ip) {
  const now = Date.now();
  const rec = LOGIN_ATTEMPTS.get(ip) || {
    count: 0,
    firstAttempt: now,
    blockedUntil: 0,
  };
  rec.count++;
  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.blockedUntil = now + LOCKOUT_MS;
  }
  rec.firstAttempt = rec.firstAttempt || now;
  LOGIN_ATTEMPTS.set(ip, rec);
}

export function resetLoginThrottle(ip) {
  LOGIN_ATTEMPTS.delete(ip);
}

export function getClientIp(req) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateMobile(mobile) {
  return /^\+?[\d\s\-\(\)]{7,20}$/.test(mobile);
}

export { SESSION_TTL_MS };
