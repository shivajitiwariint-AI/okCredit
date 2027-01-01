export const modes = ["Cash", "UPI", "Bank Transfer", "Cheque", "Other"];
export const partyKinds = [
  "Customer", "Supplier", "Buyer", "Seller", "Builder", "Broker",
  "Agent", "Investor", "Contractor", "Individual", "Company", "Other",
];
export const purposes = [
  "Booking Amount",
  "Property Payment",
  "Land Owner Payment",
  "Broker Commission",
  "Contractor Payment",
  "Advance Payment",
  "Installment",
  "Refund",
  "Office Expense",
  "Other",
];
export const maxPaise = 99999999900;
export const fileLimit = 768 * 1024;
export const normalizePartyName = (name) =>
  String(name || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
export function parsePaise(input) {
  const match = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(input);
  if (!match) return null;
  const n = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  return n > 0 && n <= maxPaise ? n : null;
}
export const money = (n) =>
  (n < 0 ? "−" : "") +
  "₹" +
  (Math.abs(n) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: n % 100 ? 2 : 0,
  });
export const signed = (t) => (t.type === "Given" ? t.amount : -t.amount);
export const openingBalance = (p) =>
  (p.opening_receivable || 0) - (p.opening_payable || 0);
export const balance = (p) =>
  p.entries.reduce((sum, t) => sum + signed(t), openingBalance(p));
export function totals(entries) {
  let given = 0,
    received = 0;
  for (const t of entries)
    if (t.type === "Given") given += t.amount;
    else received += t.amount;
  return { given, received, net: given - received };
}
export const netFunds = (entries) =>
  entries.reduce(
    (sum, t) => sum + (t.type === "Received" ? t.amount : -t.amount),
    0,
  );
export const fundsHeld = (data) =>
  data.reduce((sum, p) => sum + netFunds(p.entries), 0);
export const counterparty = (t, party) => t.counterpartyName || party.name;
export const status = (n) =>
  n > 0 ? "To receive" : n < 0 ? "To pay" : "Settled";
export const time = (t) => t.recordedAt?.slice(11, 19) || "";
export const dateOk = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  v >= "1000-01-01" &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;

// SQL returns each party in (date, recorded_at, id) order. Always accumulate before filtering.
export function transactionRows(data, filters = {}, byCounterparty = false) {
  const {
    partyId,
    kind,
    mode,
    type,
    from,
    to,
    query = "",
    person,
    purpose,
    project,
  } = filters;
  const rows = [];
  const search = query.trim().toLowerCase();
  for (const x of data) {
    if ((partyId && x.id !== partyId) || (kind && kind !== x.kind)) continue;
    const runningBy = new Map();
    if (!byCounterparty) runningBy.set(x.id, openingBalance(x));
    for (const t of x.entries) {
      const key = byCounterparty
        ? t.counterpartyId || t.counterpartyName || x.id
        : x.id;
      const running = (runningBy.get(key) || 0) + signed(t);
      runningBy.set(key, running);
      if (
        (from && t.date < from) ||
        (to && t.date > to) ||
        (type && t.type !== type) ||
        (mode && (t.paymentMode || "Unspecified") !== mode) ||
        (person && (t.counterpartyName || x.name) !== person) ||
        (purpose && (t.paymentPurpose || "") !== purpose) ||
        (project && (t.propertyProject || "") !== project)
      )
        continue;
      if (
        search &&
        ![
          x.name,
          x.phone,
          t.counterpartyName,
          t.counterpartyMobile,
          t.paymentPurpose,
          t.propertyProject,
          t.chequeNumber,
          t.note,
          t.reference,
          t.paymentMode,
          t.type,
          t.date,
          money(t.amount),
          String(t.amount / 100),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search)
      )
        continue;
      rows.push({ x, t, running });
    }
  }
  return rows.sort(
    (a, b) =>
      b.t.date.localeCompare(a.t.date) ||
      (b.t.recordedAt || "").localeCompare(a.t.recordedAt || "") ||
      b.t.id.localeCompare(a.t.id),
  );
}
