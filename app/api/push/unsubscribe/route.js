import {protectedRoute,requireActiveAccess} from "../../../../lib/access";
import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (value, status = 200) => NextResponse.json(value, { status, headers });

export const POST=protectedRoute(requireActiveAccess,async(req,user)=>{
  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid input" }, 400); }
  const { endpoint } = body || {};
  if (typeof endpoint !== "string" || !endpoint) return json({ error: "Invalid endpoint" }, 400);
  const c = await db().getConnection();
  try {
    await c.execute("DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?", [user.id, endpoint]);
    return json({ ok: true });
  } finally {
    c.release();
  }
});
