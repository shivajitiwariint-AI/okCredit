import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import {
  dateOk,
  maxPaise,
  modes,
  fileLimit,
  parsePaise,
  partyKinds,
  normalizePartyName,
} from "./finance";

export class LedgerError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(test, message = "Invalid ledger data", status = 400) {
  if (!test) throw new LedgerError(message, status);
}
export const uuid = (v) =>
  typeof v === "string" &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
const str = (v, n) => typeof v === "string" && v.length <= n;
const purposeOk = (v) =>
  v == null ||
  (typeof v === "string" &&
    v.length <= 100 &&
    !/[\r\n]/.test(v) &&
    v.trim().length > 0);
function partyFields(p) {
  check(
    p &&
      str(p.name, 100) &&
      p.name.trim() &&
      partyKinds.includes(p.kind || "Customer") &&
      str(p.phone || "", 40) &&
      /^[+0-9 ()-]*$/.test(p.phone || "") &&
      (!p.due || dateOk(p.due)),
  );
  // Backups hold paise, while the editor submits a decimal amount and direction.
  const openingPartyFunds = p.opening_party_funds ?? 0;
  let openingReceivable = p.opening_receivable ?? 0;
  let openingPayable = p.opening_payable ?? 0;
  if (p.openingType != null) {
    check(["none", "receivable", "payable"].includes(p.openingType));
    const amount = p.openingType === "none" ? 0 : parsePaise(p.openingAmount);
    openingReceivable = p.openingType === "receivable" ? amount : 0;
    openingPayable = p.openingType === "payable" ? amount : 0;
  }
  check([openingPartyFunds, openingReceivable, openingPayable].every(validPaise),
    "Invalid opening balance");
  return [
    p.name.trim(),
    p.kind || "Customer",
    p.phone || "",
    p.due || null,
    p.party_type || p.kind || "Customer",
    p.alternate_mobile || null,
    p.email || null,
    p.company_name || null,
    p.address || null,
    p.city || null,
    p.state || null,
    p.pin_code || null,
    p.gst_number || null,
    p.notes || null,
    openingPartyFunds,
    openingReceivable,
    openingPayable,
  ];
}
function validPaise(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= maxPaise;
}
function ensureUniquePartyName(parties, name, excludeId = null) {
  const target = normalizePartyName(name);
  const duplicate = parties.find(
    (p) => p.id !== excludeId && normalizePartyName(p.name) === target,
  );
  if (duplicate)
    throw new LedgerError(
      `A party named "${duplicate.name}" already exists. Open the existing party or use a different name.`,
      409,
    );
}
function entryFields(t, restore = false) {
  check(
    t &&
      ["Given", "Received"].includes(t.type) &&
      Number.isSafeInteger(t.amount) &&
      t.amount > 0 &&
      t.amount <= maxPaise &&
      dateOk(t.date) &&
      str(t.note ?? "", 2000) &&
      str(t.reference ?? "", 100) &&
      (modes.includes(t.paymentMode) || (restore && t.paymentMode == null)) &&
      (t.counterpartyId == null || uuid(t.counterpartyId)) &&
      (t.counterpartyName == null || str(t.counterpartyName, 100)) &&
      (t.counterpartyMobile == null ||
        (str(t.counterpartyMobile, 40) &&
          /^[+0-9 ()-]*$/.test(t.counterpartyMobile))) &&
      (t.counterpartyMobile == null || str(t.counterpartyMobile, 40)) &&
      purposeOk(t.paymentPurpose) &&
      (t.propertyProject == null || str(t.propertyProject, 150)),
    "Check amount, payment mode, counterparty and date",
  );
  const source = t.paymentSource ?? t.payment_source ?? null;
  const partyFunds = t.partyFundsUsed ?? t.party_funds_used ?? 0;
  const ownFunds = t.ownFundsUsed ?? t.own_funds_used ?? 0;
  const recovery = t.recoveryAmount ?? t.recovery_amount ?? 0;
  const allocation = t.allocationType ?? t.allocation_type ?? null;
  const chequeNumber = t.chequeNumber ?? t.cheque_number ?? null;
  const chequeBank = t.chequeBank ?? t.cheque_bank ?? null;
  const chequeDate = t.chequeDate ?? t.cheque_date ?? null;
  const chequeStatus = t.chequeStatus ?? t.cheque_status ?? null;
  check(
    [partyFunds, ownFunds, recovery].every(validPaise) &&
    [null, "Party Funds", "Own Funds", "Split"].includes(source) &&
    [null, "Party Funds", "Recover Own Funds", "Settle Other Receivable", "Split"].includes(allocation) &&
    (source !== "Split" || (partyFunds > 0 && ownFunds > 0 && partyFunds + ownFunds === t.amount)) &&
    (allocation !== "Split" || (recovery > 0 && recovery <= t.amount)) &&
    str(chequeNumber ?? "", 30) && str(chequeBank ?? "", 100) &&
    (chequeDate == null || dateOk(chequeDate)) &&
    [null, "Pending", "Cleared", "Bounced", "Cancelled"].includes(chequeStatus),
    "Check the funding, allocation and cheque details",
  );
  return [
    t.type,
    t.amount,
    t.date,
    t.note ?? "",
    t.paymentMode ?? null,
    t.reference ?? "",
    t.counterpartyId ?? null,
    t.counterpartyName ?? null,
    t.counterpartyMobile ?? null,
    t.paymentPurpose ?? null,
    t.propertyProject ?? null,
    source,
    partyFunds,
    ownFunds,
    recovery,
    allocation,
    t.isOpening ?? t.is_opening ?? 0,
    t.isReversal ?? t.is_reversal ?? 0,
    t.reversed_transaction_id ?? null,
    t.correction_reason ?? null,
    t.idempotency_key ?? null,
    chequeNumber,
    chequeBank,
    chequeDate,
    chequeStatus,
  ];
}
const kinds = new Set(["Individual", "Company"]);
async function resolveContact(c, uid, t, old) {
  const name =
    typeof t.counterpartyName === "string" ? t.counterpartyName.trim() : "";
  if (!name) {
    if (old?.counterparty_id)
      return {
        id: old.counterparty_id,
        name: old.counterparty_name,
        mobile: old.counterparty_mobile,
        kind: "Individual",
      };
    return { id: null, name: null, mobile: null, kind: "Individual" };
  }
  let id = uuid(t.counterpartyId) ? t.counterpartyId : null;
  if (id) {
    const [rows] = await c.execute(
      "SELECT id,name,kind,mobile FROM contacts WHERE id=? AND user_id=?",
      [id, uid],
    );
    check(rows.length, "Contact unavailable", 404);
    const contact = rows[0];
    const mobile =
      typeof t.counterpartyMobile === "string" ? t.counterpartyMobile.trim() : "";
    if (mobile && mobile !== contact.mobile) {
      await c.execute("UPDATE contacts SET mobile=? WHERE id=? AND user_id=?", [
        mobile,
        id,
        uid,
      ]);
      contact.mobile = mobile;
    }
    return {
      id: contact.id,
      name: contact.name,
      mobile: contact.mobile,
      kind: contact.kind,
    };
  }
  const kind = kinds.has(t.counterpartyType) ? t.counterpartyType : "Individual";
  const mobile =
    typeof t.counterpartyMobile === "string" ? t.counterpartyMobile.trim() : "";
  const [existing] = await c.execute(
    "SELECT id,name,kind,mobile FROM contacts WHERE user_id=? AND name=? AND kind=?",
    [uid, name, kind],
  );
  if (existing.length) {
    const contact = existing[0];
    if (mobile && mobile !== contact.mobile) {
      await c.execute("UPDATE contacts SET mobile=? WHERE id=?", [
        mobile,
        contact.id,
      ]);
      contact.mobile = mobile;
    }
    return {
      id: contact.id,
      name: contact.name,
      mobile: contact.mobile,
      kind: contact.kind,
    };
  }
  const [sameName] = await c.execute(
    "SELECT id,name,kind,mobile FROM contacts WHERE user_id=? AND name=? ORDER BY kind,id",
    [uid, name],
  );
  if (sameName.length === 1) {
    const contact = sameName[0];
    return {
      id: contact.id,
      name: contact.name,
      mobile: contact.mobile,
      kind: contact.kind,
    };
  }
  id = randomUUID();
  try {
    await c.execute(
      "INSERT INTO contacts(id,user_id,name,kind,mobile) VALUES(?,?,?,?,?)",
      [id, uid, name, kind, mobile],
    );
  } catch (e) {
    if (e.code !== "ER_DUP_ENTRY") throw e;
    const [again] = await c.execute(
      "SELECT id,name,kind,mobile FROM contacts WHERE user_id=? AND name=? AND kind=?",
      [uid, name, kind],
    );
    check(again.length, "Contact unavailable", 409);
    const contact = again[0];
    if (mobile && mobile !== contact.mobile) {
      await c.execute("UPDATE contacts SET mobile=? WHERE id=?", [
        mobile,
        contact.id,
      ]);
      contact.mobile = mobile;
    }
    return {
      id: contact.id,
      name: contact.name,
      mobile: contact.mobile,
      kind: contact.kind,
    };
  }
  return { id, name, mobile, kind };
}
async function attachment(file) {
  check(
    file &&
      str(file.data, Math.ceil(fileLimit / 3) * 4) &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(file.data),
    "Invalid attachment or larger than 768 KB",
  );
  const bytes = Buffer.from(file.data, "base64");
  check(
    bytes.length > 0 &&
      bytes.length <= fileLimit &&
      bytes.toString("base64") === file.data,
    "Invalid attachment size",
  );
  if (file.mime === "application/pdf") {
    check(
      /^%PDF-\d\.\d/.test(bytes.subarray(0, 9).toString()) &&
        bytes.subarray(-1024).includes("%%EOF") &&
        bytes.includes("startxref") &&
        bytes.includes("/Root"),
      "Invalid PDF",
    );
  } else {
    try {
      const image = sharp(bytes, {
        limitInputPixels: 20_000_000,
        failOn: "warning",
      });
      const meta = await image.metadata();
      check(
        ["png", "jpeg", "webp"].includes(meta.format) &&
          file.mime === "image/" + meta.format,
      );
      await image.resize(1, 1).toBuffer();
    } catch {
      throw new LedgerError("Choose a valid PNG, JPEG, WebP or PDF");
    }
  }
  return { mime: file.mime, bytes };
}
const entrySQL = `SELECT t.id,t.party_id,t.type,t.amount,t.date,t.note,t.payment_mode AS paymentMode,t.reference_no AS reference,t.recorded_at AS recordedAt,t.counterparty_id AS counterpartyId,t.counterparty_name AS counterpartyName,t.counterparty_mobile AS counterpartyMobile,t.payment_purpose AS paymentPurpose,t.property_project AS propertyProject,t.payment_source AS paymentSource,t.party_funds_used AS partyFundsUsed,t.own_funds_used AS ownFundsUsed,t.recovery_amount AS recoveryAmount,t.allocation_type AS allocationType,t.is_opening AS isOpening,t.is_reversal AS isReversal,t.cheque_number AS chequeNumber,t.cheque_bank AS chequeBank,t.cheque_date AS chequeDate,t.cheque_status AS chequeStatus,f.mime AS attachment
 FROM transactions t JOIN parties p ON p.id=t.party_id AND p.user_id=t.user_id LEFT JOIN transaction_files f ON f.transaction_id=t.id WHERE t.user_id=?`;
async function read(c, uid, backup = false) {
  const [[{ ledger_version: version }]] = await c.execute(
    "SELECT ledger_version FROM users WHERE id=?",
    [uid],
  );
  const [parties] = await c.execute(
    "SELECT id,name,kind,phone,alternate_mobile,email,company_name,address,city,state,pin_code,gst_number,notes,party_type,due,is_archived,opening_party_funds,opening_receivable,opening_payable FROM parties WHERE user_id=? ORDER BY name,id",
    [uid],
  );
  const map = new Map(
    parties.map((p) => [p.id, { ...p, due: p.due || "", entries: [] }]),
  );
  const [entries] = await c.execute(
    entrySQL + " ORDER BY t.date,t.recorded_at,t.id",
    [uid],
  );
  for (const { party_id, ...t } of entries) {
    if (backup && t.attachment) {
      const [[file]] = await c.execute(
        "SELECT content FROM transaction_files WHERE transaction_id=?",
        [t.id],
      );
      t.file = { mime: t.attachment, data: file.content.toString("base64") };
    }
    map.get(party_id).entries.push(t);
  }
  const [contacts] = await c.execute(
    "SELECT id,name,kind,mobile FROM contacts WHERE user_id=? ORDER BY name,id",
    [uid],
  );
  return { data: [...map.values()], contacts, version };
}
export async function ledger(uid, body, backup = false) {
  const c = await db().getConnection();
  try {
    await c.beginTransaction();
    if (body !== undefined) {
      check(body && Number.isSafeInteger(body.version));
      const [[user]] = await c.execute(
        "SELECT ledger_version FROM users WHERE id=? FOR UPDATE",
        [uid],
      );
      check(
        user.ledger_version === body.version,
        "Ledger changed in another tab. Refresh before editing.",
        409,
      );
      await mutate(c, uid, body);
      if (body.action === "restore" || body.entry?.file) {
        const [[{ size }]] = await c.execute(
          "SELECT SUM(OCTET_LENGTH(content)) size FROM transaction_files f JOIN transactions t ON t.id=f.transaction_id WHERE t.user_id=?",
          [uid],
        );
        check(
          size <= 16 * 1024 * 1024,
          "Attachment storage limit reached (16 MB per account)",
        );
      }
      await c.execute(
        "UPDATE users SET ledger_version=ledger_version+1 WHERE id=?",
        [uid],
      );
    }
    const result = await read(c, uid, backup);
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    if (e.code === "ER_DUP_ENTRY")
      throw new LedgerError("Duplicate record or unavailable ID", 409);
    throw e;
  } finally {
    c.release();
  }
}
async function audit(c, uid, pid, id, action, old, next) {
  await c.execute(
    "INSERT INTO transaction_audit(user_id,party_id,transaction_id,action,before_json,after_json) VALUES(?,?,?,?,?,?)",
    [
      uid,
      pid,
      id,
      action,
      old ? JSON.stringify(old) : null,
      next ? JSON.stringify(next) : null,
    ],
  );
}
async function insertParty(c, uid, id, p) {
  await c.execute(
    "INSERT INTO parties(id,user_id,name,kind,phone,due,party_type,alternate_mobile,email,company_name,address,city,state,pin_code,gst_number,notes,opening_party_funds,opening_receivable,opening_payable) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [id, uid, ...partyFields(p)],
  );
}
async function writeEntry(c, uid, pid, id, t, old, restore = false) {
  const contact = await resolveContact(c, uid, t, old);
  const entry = {
    ...t,
    counterpartyId: contact.id,
    counterpartyName: contact.name,
    counterpartyMobile: contact.mobile,
    counterpartyType: contact.kind,
  };
  const fields = entryFields(entry, restore);
  if (old) {
    await c.execute(
      "UPDATE transactions SET type=?,amount=?,date=?,note=?,payment_mode=?,reference_no=?,counterparty_id=?,counterparty_name=?,counterparty_mobile=?,payment_purpose=?,property_project=?,payment_source=?,party_funds_used=?,own_funds_used=?,recovery_amount=?,allocation_type=?,is_opening=?,is_reversal=?,reversed_transaction_id=?,correction_reason=?,idempotency_key=?,cheque_number=?,cheque_bank=?,cheque_date=?,cheque_status=? WHERE id=? AND party_id=? AND user_id=?",
      [...fields, id, pid, uid],
    );
  } else {
    const ts = restore ? (t.recordedAt ?? t.created_at ?? null) : null;
    if (restore) {
      check(
        ts === null ||
          (str(ts, 26) &&
            dateOk(ts.slice(0, 10)) &&
            /^.{10} ([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?$/.test(ts)),
      );
    }
    const columns =
      "id,party_id,user_id,type,amount,date,note,payment_mode,reference_no,counterparty_id,counterparty_name,counterparty_mobile,payment_purpose,property_project,payment_source,party_funds_used,own_funds_used,recovery_amount,allocation_type,is_opening,is_reversal,reversed_transaction_id,correction_reason,idempotency_key,cheque_number,cheque_bank,cheque_date,cheque_status,recorded_at";
    const values = [id, pid, uid, ...fields];
    const head = columns.split(",").slice(0, -1).map(() => "?").join(",");
    const sql = `INSERT INTO transactions(${columns}) VALUES(${head},${restore ? "?" : "NOW(6)"})`;
    await c.execute(sql, [...values, ...(restore ? [ts] : [])]);
  }
  if (t.file !== undefined) {
    if (old)
      await c.execute("DELETE FROM transaction_files WHERE transaction_id=?", [
        id,
      ]);
    if (t.file !== null) {
      const { mime, bytes } = await attachment(t.file);
      await c.execute(
        "INSERT INTO transaction_files(transaction_id,mime,content) VALUES(?,?,?)",
        [id, mime, bytes],
      );
    }
  }
  const [[next]] = await c.execute(entrySQL + " AND t.id=?", [uid, id]);
  await audit(
    c,
    uid,
    pid,
    id,
    restore ? "Restored" : old ? "Edited" : "Created",
    old,
    next,
  );
}
async function restoreBackup(c, uid, data) {
  check(
    Array.isArray(data) && data.length > 0 && data.length <= 500,
    "Invalid backup",
  );
  let count = 0;
  const ids = new Set();
  const partyNames = new Set();
  function unique(id) {
    check(uuid(id) && !ids.has(id.toLowerCase()));
    ids.add(id.toLowerCase());
  }
  for (const p of data) {
    partyFields(p);
    const normalizedName = normalizePartyName(p.name);
    check(
      !partyNames.has(normalizedName),
      `Backup contains duplicate party name "${p.name.trim()}"`,
    );
    partyNames.add(normalizedName);
    unique(p.id);
    check(
      Array.isArray(p.entries) &&
        p.entries.length <= 500 &&
        (count += p.entries.length) <= 5000,
    );
    for (const t of p.entries) {
      entryFields(t, true);
      unique(t.id);
      check(!t.attachment || t.file, "Attachment missing from backup");
    }
  }
  const embedded =
    data.find((p) => Array.isArray(p.contacts))?.contacts || [];
  const contacts = new Map();
  for (const c of embedded) {
    check(
      uuid(c.id) &&
        str(c.name, 100) &&
        c.name.trim() &&
        kinds.has(c.kind) &&
        str(c.mobile || "", 40),
      "Invalid contact in backup",
    );
    unique(c.id);
    contacts.set(c.id, {
      id: c.id,
      name: c.name.trim(),
      kind: c.kind,
      mobile: c.mobile || "",
    });
  }
  for (const p of data)
    for (const t of p.entries) {
      if (t.counterpartyId && contacts.has(t.counterpartyId)) continue;
      if (t.counterpartyName) {
        let c = [...contacts.values()].find(
          (x) =>
            x.name === t.counterpartyName &&
            x.kind === (t.counterpartyType || "Individual"),
        );
        if (!c) {
          c = {
            id: randomUUID(),
            name: t.counterpartyName,
            kind: t.counterpartyType || "Individual",
            mobile: t.counterpartyMobile || "",
          };
          contacts.set(c.id, c);
        }
        t.counterpartyId = c.id;
        t.counterpartyName = c.name;
        t.counterpartyMobile = c.mobile;
      } else if (t.counterpartyId) {
        t.counterpartyId = null;
        t.counterpartyName = null;
        t.counterpartyMobile = null;
      }
    }
  const [previous] = await c.execute(entrySQL, [uid]);
  for (const t of previous)
    await audit(c, uid, t.party_id, t.id, "Replaced by restore", t, null);
  // Only explicitly confirmed full restores replace the user's snapshot.
  await c.execute("DELETE FROM contacts WHERE user_id=?", [uid]);
  for (const contact of contacts.values())
    await c.execute(
      "INSERT INTO contacts(id,user_id,name,kind,mobile) VALUES(?,?,?,?,?)",
      [contact.id, uid, contact.name, contact.kind, contact.mobile],
    );
  await c.execute("DELETE FROM parties WHERE user_id=?", [uid]);
  for (const p of data) {
    await insertParty(c, uid, p.id, p);
    for (const t of p.entries)
      await writeEntry(c, uid, p.id, t.id, t, null, true);
  }
}
async function mutate(
  c,
  uid,
  { action, partyId: pid, party, entry, id, data },
) {
  if (action === "restore") return restoreBackup(c, uid, data);
  if (action === "addParty") {
    const fields = partyFields(party);
    const [[{ n }]] = await c.execute(
      "SELECT COUNT(*) AS n FROM parties WHERE user_id=?",
      [uid],
    );
    check(n < 500, "Party limit reached");
    const [existingParties] = await c.execute(
      "SELECT id,name FROM parties WHERE user_id=?",
      [uid],
    );
    ensureUniquePartyName(existingParties, fields[0]);
    return insertParty(c, uid, randomUUID(), party);
  }
  check(uuid(pid));
  const [[owned]] = await c.execute(
    "SELECT id FROM parties WHERE id=? AND user_id=? FOR UPDATE",
    [pid, uid],
  );
  check(owned, "Party unavailable", 404);
  if (action === "editParty") {
    const fields = partyFields(party);
    const [existingParties] = await c.execute(
      "SELECT id,name FROM parties WHERE user_id=? AND id<>?",
      [uid, pid],
    );
    ensureUniquePartyName(existingParties, fields[0], pid);
    return c.execute(
      "UPDATE parties SET name=?,kind=?,phone=?,due=?,party_type=?,alternate_mobile=?,email=?,company_name=?,address=?,city=?,state=?,pin_code=?,gst_number=?,notes=?,opening_party_funds=?,opening_receivable=?,opening_payable=? WHERE id=? AND user_id=?",
      [...fields, pid, uid],
    );
  }
  if (action === "deleteParty") {
    const [entries] = await c.execute(entrySQL + " AND t.party_id=?", [
      uid,
      pid,
    ]);
    for (const t of entries)
      await audit(c, uid, pid, t.id, "Party deleted", t, null);
    return c.execute("DELETE FROM parties WHERE id=? AND user_id=?", [
      pid,
      uid,
    ]);
  }
  if (action === "addEntry") {
    const [[{ n, partyCount }]] = await c.execute(
      "SELECT COUNT(*) n,COALESCE(SUM(party_id=?),0) partyCount FROM transactions WHERE user_id=?",
      [pid, uid],
    );
    check(n < 5000 && partyCount < 500, "Transaction limit reached");
    check(
      typeof entry.counterpartyName === "string" && entry.counterpartyName.trim(),
      "Recipient / sender name is required",
    );
    await writeEntry(c, uid, pid, randomUUID(), entry);
  } else {
    check(uuid(id) && ["editEntry", "deleteEntry"].includes(action));
    const [[old]] = await c.execute(entrySQL + " AND t.party_id=? AND t.id=?", [
      uid,
      pid,
      id,
    ]);
    check(old, "Transaction unavailable", 404);
    if (action === "deleteEntry") {
      await audit(c, uid, pid, id, "Deleted", old, null);
      return c.execute(
        "DELETE FROM transactions WHERE id=? AND user_id=? AND party_id=?",
        [id, uid, pid],
      );
    }
    await writeEntry(c, uid, pid, id, entry, old);
  }
}
