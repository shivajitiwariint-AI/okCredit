import { db } from "../../../lib/db";
import { getUserBySession, sameOrigin } from "../../../lib/auth";
import { ledger, LedgerError, check, uuid } from "../../../lib/ledger";
export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (value, status = 200) => Response.json(value, { status, headers });
function failure(e) {
  if (e instanceof LedgerError) return json({ error: e.message }, e.status);
  console.error("Ledger failure", e.code || e.name, e.stack);
  return json({ error: "Could not access your ledger" }, 500);
}
export async function GET(req) {
  const user = await getUserBySession(req);
  if (!user) return json({ error: "Login required" }, 401);
  if (user.role === "superadmin")
    return json({ error: "Superadmin can use the admin dashboard only" }, 403);
  try {
    const params = req.nextUrl.searchParams;
    const file = params.get("file"),
      history = params.get("history");
    if (file !== null) {
      check(uuid(file));
      const [[row]] = await db().execute(
        "SELECT f.mime,f.content FROM transaction_files f JOIN transactions t ON t.id=f.transaction_id JOIN parties p ON p.id=t.party_id AND p.user_id=t.user_id WHERE t.id=? AND t.user_id=?",
        [file, user.id],
      );
      check(row, "Attachment unavailable", 404);
      return new Response(row.content, {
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
    if (history !== null) {
      check(uuid(history));
      const [rows] = await db().execute(
        "SELECT a.action,a.changed_at,a.before_json,a.after_json FROM transaction_audit a JOIN transactions t ON t.id=a.transaction_id AND t.user_id=a.user_id AND t.party_id=a.party_id JOIN parties p ON p.id=t.party_id AND p.user_id=t.user_id WHERE a.user_id=? AND a.transaction_id=? ORDER BY a.id DESC",
        [user.id, history],
      );
      return json(
        rows.map((r) => ({
          action: r.action,
          at: r.changed_at,
          before: JSON.parse(r.before_json),
          after: JSON.parse(r.after_json),
        })),
      );
    }
    const backup = params.has("backup");
    const result = await ledger(user.id, undefined, backup);
    return json(
      backup
        ? result.data.map((p) => ({ ...p, contacts: result.contacts }))
        : result,
    );
  } catch (e) {
    return failure(e);
  }
}
async function parse(req, limit) {
  check(
    req.headers.get("content-type")?.split(";")[0] === "application/json" &&
      req.body,
    "Expected JSON",
  );
  const chunks = [];
  let size = 0;
  for await (const chunk of req.body) {
    size += chunk.byteLength;
    check(size <= limit, "File too large", 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new LedgerError("Malformed JSON");
  }
}
export async function POST(req) {
  if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const user = await getUserBySession(req);
  if (!user) return json({ error: "Login required" }, 401);
  if (user.role === "superadmin")
    return json({ error: "Superadmin can use the admin dashboard only" }, 403);
  try {
    const restore = req.nextUrl.searchParams.has("restore");
    const body = await parse(req, (restore ? 96 : 2) * 1024 * 1024);
    check(restore === (body?.action === "restore") && body !== null);
    return json(await ledger(user.id, body));
  } catch (e) {
    return failure(e);
  }
}
