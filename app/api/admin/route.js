import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { db } from "../../../lib/db";
import { ledger } from "../../../lib/ledger";
import {
  getUserBySession,
  hashPassword,
  sameOrigin,
  validateEmail,
  validateMobile,
} from "../../../lib/auth";

export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (value, status = 200) => NextResponse.json(value, { status, headers });
const fail = (error, status) => json({ error }, status);
const idPattern = /^[a-f0-9]{32}$/i;
const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const num = (value) => Number(value || 0);

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function requireSuperadmin(req) {
  const user = await getUserBySession(req);
  if (!user) return { error: fail("Login required", 401) };
  if (user.role !== "superadmin")
    return { error: fail("Superadmin access required", 403) };
  return { user };
}

function checkId(value) {
  if (typeof value !== "string" || !idPattern.test(value))
    throw new InputError("Invalid user");
  return value;
}

function checkUuid(value) {
  if (typeof value !== "string" || !uuidPattern.test(value))
    throw new InputError("Invalid transaction");
  return value;
}

function passwordValue(value, label = "Password") {
  if (typeof value !== "string" || value.length < 8)
    throw new InputError(label + " must be at least 8 characters");
  if (value.length > 200)
    throw new InputError(label + " is too long");
  return value;
}

function userFields(body) {
  const full_name = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const business_name =
    typeof body.business_name === "string" ? body.business_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const mobile = typeof body.mobile === "string" ? body.mobile.trim() : "";
  if (!full_name || full_name.length > 100)
    throw new InputError("Full name is required");
  if (business_name.length > 100)
    throw new InputError("Business name is too long");
  if (!email || email.length > 255 || !validateEmail(email))
    throw new InputError("Valid email is required");
  if (!mobile || mobile.length > 40 || !validateMobile(mobile))
    throw new InputError("Valid mobile number is required");
  return {
    full_name,
    business_name: business_name || null,
    email,
    mobile,
  };
}

export async function GET(req) {
  const auth = await requireSuperadmin(req);
  if (auth.error) return auth.error;
  const params = req.nextUrl.searchParams;
  const userId = params.get("userId");
  try {
    const pool = db();
    const file = params.get("file");
    if (file !== null) {
      checkUuid(file);
      checkId(userId);
      const [[row]] = await pool.execute(
        "SELECT f.mime,f.content FROM transaction_files f JOIN transactions t ON t.id=f.transaction_id JOIN parties p ON p.id=t.party_id AND p.user_id=t.user_id WHERE t.id=? AND t.user_id=?",
        [file, userId],
      );
      if (!row) return fail("Attachment unavailable", 404);
      return new Response(row.content, {
        status: 200,
        headers: {
          ...headers,
          "Content-Type": row.mime,
          "Content-Disposition": "inline",
          "Cross-Origin-Resource-Policy": "same-origin",
          "Content-Security-Policy":
            "default-src 'none'; frame-ancestors 'self'",
        },
      });
    }
    if (userId !== null) {
      checkId(userId);
      const [[owner]] = await pool.execute(
        "SELECT id,full_name,business_name,email,mobile,role,created_at FROM users WHERE id=?",
        [userId],
      );
      if (!owner) return fail("User not found", 404);
      if (params.get("view") === "dashboard") {
        const result = await ledger(userId);
        return json({
          user: owner,
          data: result.data,
          version: result.version,
        });
      }
      const [rows] = await pool.execute(
        `SELECT p.id,p.name,p.kind,p.phone,p.due,
           COUNT(t.id) AS tx_count,
           COALESCE(SUM(CASE WHEN t.type='Given' THEN CAST(t.amount AS SIGNED) ELSE -CAST(t.amount AS SIGNED) END),0) AS balance,
           MAX(t.date) AS last_date
         FROM parties p LEFT JOIN transactions t ON t.party_id=p.id
         WHERE p.user_id=?
         GROUP BY p.id
         ORDER BY p.name,p.id`,
        [userId],
      );
      return json({
        user: owner,
        parties: rows.map((row) => ({
          ...row,
          tx_count: num(row.tx_count),
          balance: num(row.balance),
        })),
      });
    }

    const [[counts]] = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM users WHERE role='user') AS users,
         (SELECT COUNT(*) FROM parties) AS parties,
         (SELECT COUNT(*) FROM transactions) AS transactions`,
    );
    const [[totals]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN b.bal > 0 THEN b.bal ELSE 0 END),0) AS receivable,
         COALESCE(SUM(CASE WHEN b.bal < 0 THEN -b.bal ELSE 0 END),0) AS payable,
         COALESCE(SUM(b.bal > 0),0) AS receivable_parties,
         COALESCE(SUM(b.bal < 0),0) AS payable_parties
       FROM (
         SELECT p.id,
           COALESCE(SUM(CASE WHEN t.type='Given' THEN CAST(t.amount AS SIGNED) ELSE -CAST(t.amount AS SIGNED) END),0) AS bal
         FROM parties p LEFT JOIN transactions t ON t.party_id=p.id
         GROUP BY p.id
       ) b`,
    );
    const [rows] = await pool.query(
      `SELECT u.id,u.full_name,u.business_name,u.email,u.mobile,u.role,u.created_at,
         COALESCE(p.party_count,0) AS party_count,
         COALESCE(p.tx_count,0) AS transaction_count,
         COALESCE(p.receivable,0) AS receivable,
         COALESCE(p.payable,0) AS payable
       FROM users u
       LEFT JOIN (
         SELECT p.user_id,
           COUNT(*) AS party_count,
           SUM(p.tx_count) AS tx_count,
           SUM(CASE WHEN p.bal > 0 THEN p.bal ELSE 0 END) AS receivable,
           SUM(CASE WHEN p.bal < 0 THEN -p.bal ELSE 0 END) AS payable
         FROM (
           SELECT p.user_id,p.id,
             COUNT(t.id) AS tx_count,
             COALESCE(SUM(CASE WHEN t.type='Given' THEN CAST(t.amount AS SIGNED) ELSE -CAST(t.amount AS SIGNED) END),0) AS bal
           FROM parties p LEFT JOIN transactions t ON t.party_id=p.id
           GROUP BY p.user_id,p.id
         ) p
         GROUP BY p.user_id
       ) p ON p.user_id=u.id
       ORDER BY (u.role='superadmin') DESC, u.created_at DESC, u.email`,
    );

    return json({
      stats: {
        users: num(counts.users),
        parties: num(counts.parties),
        transactions: num(counts.transactions),
        receivable: num(totals.receivable),
        payable: num(totals.payable),
        receivable_parties: num(totals.receivable_parties),
        payable_parties: num(totals.payable_parties),
      },
      users: rows.map((row) => ({
        ...row,
        party_count: num(row.party_count),
        transaction_count: num(row.transaction_count),
        receivable: num(row.receivable),
        payable: num(row.payable),
      })),
    });
  } catch (e) {
    if (e instanceof InputError) return fail(e.message, e.status);
    console.error("Admin load failed", e.code || e.name);
    return fail("Could not load dashboard", 500);
  }
}

export async function POST(req) {
  if (!sameOrigin(req)) return fail("Forbidden", 403);
  const auth = await requireSuperadmin(req);
  if (auth.error) return auth.error;

  try {
    let body;
    try {
      body = await req.json();
    } catch {
      throw new InputError("Invalid input");
    }
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.values(body).some((value) => typeof value !== "string" && value !== null)
    )
      throw new InputError("Invalid input");
    const { action } = body;

    if (action === "createUser") {
      const fields = userFields(body);
      const password = passwordValue(body.password);
      const c = await db().getConnection();
      try {
        const [[existing]] = await c.execute(
          "SELECT id FROM users WHERE email=? OR mobile=? LIMIT 1",
          [fields.email, fields.mobile],
        );
        if (existing) throw new InputError("Email or mobile already registered", 409);
        const id = randomBytes(16).toString("hex");
        const hash = await hashPassword(password);
        await c.execute(
          "INSERT INTO users(id,full_name,business_name,email,mobile,password_hash,is_legacy,role) VALUES(?,?,?,?,?,?,0,'user')",
          [id, fields.full_name, fields.business_name, fields.email, fields.mobile, hash],
        );
        return json({ ok: true, user: { id, ...fields, role: "user" } });
      } finally {
        c.release();
      }
    }

    if (action === "updateUser") {
      const userId = checkId(body.userId);
      const fields = userFields(body);
      const c = await db().getConnection();
      try {
        const [[target]] = await c.execute(
          "SELECT id,role FROM users WHERE id=?",
          [userId],
        );
        if (!target) throw new InputError("User not found", 404);
        const [[existing]] = await c.execute(
          "SELECT id FROM users WHERE (email=? OR mobile=?) AND id<>? LIMIT 1",
          [fields.email, fields.mobile, userId],
        );
        if (existing) throw new InputError("Email or mobile already registered", 409);
        await c.execute(
          "UPDATE users SET full_name=?,business_name=?,email=?,mobile=? WHERE id=?",
          [fields.full_name, fields.business_name, fields.email, fields.mobile, userId],
        );
        return json({ ok: true, user: { id: userId, ...fields, role: target.role } });
      } finally {
        c.release();
      }
    }

    if (action === "resetPassword") {
      const userId = checkId(body.userId);
      const password = passwordValue(body.newPassword, "New password");
      const c = await db().getConnection();
      try {
        await c.beginTransaction();
        try {
          const [[target]] = await c.execute(
            "SELECT id,role FROM users WHERE id=? FOR UPDATE",
            [userId],
          );
          if (!target) throw new InputError("User not found", 404);
          if (target.role === "superadmin")
            throw new InputError("Use Change password for this account");
          const hash = await hashPassword(password);
          await c.execute(
            "UPDATE users SET password_hash=?,password_reset_token=NULL,password_reset_expires=NULL WHERE id=?",
            [hash, userId],
          );
          await c.execute("DELETE FROM sessions WHERE user_id=?", [userId]);
          await c.commit();
          return json({ ok: true });
        } catch (e) {
          await c.rollback();
          throw e;
        }
      } finally {
        c.release();
      }
    }

    if (action === "deleteUser") {
      const userId = checkId(body.userId);
      if (userId === auth.user.id)
        throw new InputError("You cannot delete your own account");
      const c = await db().getConnection();
      try {
        await c.beginTransaction();
        try {
          const [[target]] = await c.execute(
            "SELECT id,role FROM users WHERE id=? FOR UPDATE",
            [userId],
          );
          if (!target) throw new InputError("User not found", 404);
          if (target.role === "superadmin")
            throw new InputError("Superadmin accounts cannot be deleted");
          await c.execute("DELETE FROM transaction_audit WHERE user_id=?", [userId]);
          await c.execute("DELETE FROM transaction_files WHERE transaction_id IN (SELECT id FROM transactions WHERE user_id=?)", [userId]);
          await c.execute("DELETE FROM transactions WHERE user_id=?", [userId]);
          await c.execute("DELETE FROM contacts WHERE user_id=?", [userId]);
          await c.execute("DELETE FROM parties WHERE user_id=?", [userId]);
          await c.execute("DELETE FROM sessions WHERE user_id=?", [userId]);
          await c.execute("DELETE FROM users WHERE id=? AND role='user'", [userId]);
          await c.commit();
          return json({ ok: true });
        } catch (e) {
          await c.rollback();
          throw e;
        }
      } finally {
        c.release();
      }
    }

    throw new InputError("Invalid action");
  } catch (e) {
    if (e instanceof InputError) return fail(e.message, e.status);
    if (e.code === "ER_DUP_ENTRY")
      return fail("Email or mobile already registered", 409);
    console.error("Admin update failed", e.code || e.name);
    return fail("Could not update account", 500);
  }
}
