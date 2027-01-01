import {protectedRoute,requireActiveAccess} from "../../../../lib/access";
import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (value, status = 200) => NextResponse.json(value, { status, headers });

export const POST=protectedRoute(requireActiveAccess,async(req,user)=>{
  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid input" }, 400); }
  const { endpoint, keys } = body || {};
  if (typeof endpoint !== "string" || !endpoint || !keys || typeof keys.p256dh !== "string" || typeof keys.auth !== "string") {
    return json({ error: "Invalid subscription" }, 400);
  }
  const ua = req.headers.get("user-agent") || null;
  const c = await db().getConnection();
  try {
    await c.execute(
      "INSERT INTO push_subscriptions(user_id,endpoint,p256dh,auth,user_agent) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id), p256dh=VALUES(p256dh), auth=VALUES(auth), user_agent=VALUES(user_agent), updated_at=NOW()",
      [user.id, endpoint, keys.p256dh, keys.auth, ua],
    );
    return json({ ok: true });
  } finally {
    c.release();
  }
});
