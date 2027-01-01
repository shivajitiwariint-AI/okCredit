import { Fragment, useEffect, useRef, useState } from "react";
import { AppIcon as I } from "./AppIcons";
import {
  money,
  balance,
  parsePaise,
  status,
  signed,
  time,
  modes,
  partyKinds,
  purposes,
  totals,
  fileLimit,
} from "../../lib/finance";
export function TransactionFields({ party, modal, setModal, contacts = [] }) {
  const original = party.entries.find((t) => t.id === modal.id);
  const current = balance(party);
  const amount = parsePaise(modal.amount);
  const projected =
    current -
    (original ? signed(original) : 0) +
    signed({ type: modal.type, amount: amount || 0 });
  const bind = (k) => ({
    id: k,
    value: modal[k],
    onChange: (e) => setModal({ ...modal, [k]: e.target.value }),
  });
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const query = modal.counterpartyName.trim().toLowerCase();
  const suggestions = contacts
    .filter((c) => c.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);
  const selected = contacts.find((c) => c.id === modal.counterpartyId);
  const matched =
    (selected &&
      selected.name.toLowerCase() ===
        modal.counterpartyName.trim().toLowerCase() &&
      selected) ||
    contacts.find(
      (c) =>
        c.name.toLowerCase() === query &&
        c.kind === modal.counterpartyType,
    ) ||
    null;
  function select(c) {
    setModal({
      ...modal,
      counterpartyId: c.id,
      counterpartyName: c.name,
      counterpartyMobile: c.mobile,
      counterpartyType: c.kind,
    });
    setOpen(false);
  }
  function choose(c) {
    if (c) select(c);
    else setOpen(false);
  }
  const isOther = modal.paymentPurpose === "Other";
  return (
    <>
      <div className="entry-context">
        <label>
          Main party (read-only)
          <input readOnly value={party.name} />
        </label>
        <div>
          Current balance
          <strong>
            {money(Math.abs(current))} · {status(current)}
          </strong>
        </div>
      </div>
      <div className="entry-fields">
        <div className="contact-field">
          <label htmlFor="counterparty">Recipient / Sender Name *</label>
          <input
            id="counterparty"
            role="combobox"
            aria-expanded={open}
            aria-controls="contact-listbox"
            autoComplete="off"
            value={modal.counterpartyName}
            onChange={(e) => {
              const name = e.target.value;
              const found = contacts.find(
                (c) =>
                  c.name.toLowerCase() === name.trim().toLowerCase() &&
                  c.kind === modal.counterpartyType,
              );
              setModal({
                ...modal,
                counterpartyName: name,
                counterpartyId: found?.id || "",
                counterpartyMobile: found ? found.mobile : "",
                counterpartyType: found?.kind || modal.counterpartyType,
              });
              setIndex(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && !open) {
                setOpen(true);
                return;
              }
              if (!open) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(suggestions.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                if (!suggestions[index]) {
                  setOpen(false);
                  return;
                }
                e.preventDefault();
                choose(suggestions[index]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {open && suggestions.length > 0 && (
            <div className="contact-list" id="contact-listbox" role="listbox">
              {suggestions.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  className={i === index ? "on" : ""}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => select(c)}
                >
                  <b>{c.name}</b>
                  <span>
                    {c.kind}
                    {c.mobile ? ` · ${c.mobile}` : " · no mobile"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <label>
          Mobile Number (optional)
          <input
            {...bind("counterpartyMobile")}
            inputMode="tel"
            maxLength={40}
            placeholder="Optional"
          />
        </label>
        <label>
          Amount (₹)
          <input
            {...bind("amount")}
            autoFocus
            required
            inputMode="decimal"
            placeholder="0.00"
            maxLength={12}
          />
        </label>
        <label>
          Transaction Date
          <input
            {...bind("date")}
            type="date"
            min="1000-01-01"
            max="9999-12-31"
            required
          />
        </label>
        <label>
          Payment Mode
          <select {...bind("paymentMode")}>
            {!modal.paymentMode && <option value="">Select mode</option>}
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          Reference Number
          <input
            {...bind("reference")}
            maxLength={100}
            placeholder="Optional"
          />
        </label>
      </div>
      {matched ? (
        <div className="contact-status">
          Existing contact · {matched.kind}
          {matched.mobile ? ` · ${matched.mobile}` : " · no mobile"}
        </div>
      ) : (
        <div className="entry-fields">
          <label>
            Contact Type
            <select {...bind("counterpartyType")}>
              <option>Individual</option>
              <option>Company</option>
            </select>
          </label>
          <div className="contact-status">
            New contact saved with this transaction.
          </div>
        </div>
      )}
      <div className="entry-fields">
        <label>
          Payment Purpose
          <select {...bind("paymentPurpose")} id="purpose">
            {purposes.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Property / Project Name (optional)
          <input
            {...bind("propertyProject")}
            maxLength={150}
            placeholder="Optional"
          />
        </label>
        {isOther && (
          <label className="full">
            Custom purpose
            <input
              {...bind("customPurpose")}
              maxLength={100}
              placeholder="Enter a custom purpose"
            />
          </label>
        )}
      </div>
      <label>
        Note
        <textarea
          {...bind("note")}
          maxLength={2000}
          rows={2}
          placeholder="What was this payment for?"
        />
      </label>
      <label>
        Attachment · PNG, JPG, WebP or PDF (up to {fileLimit / 1024} KB)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={(e) => setModal({ ...modal, upload: e.target.files[0] })}
        />
      </label>
      {original?.attachment && !modal.upload && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!modal.removeFile}
            onChange={(e) =>
              setModal({ ...modal, removeFile: e.target.checked })
            }
          />
          Remove existing attachment
        </label>
      )}
      <button
        type="button"
        className="expand-btn"
        onClick={() => setModal({ ...modal, _showExtra: !modal._showExtra })}
        style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer", padding: "4px 0", color: "#5143b2", fontSize: "13px" }}
      >
        {modal._showExtra ? "Hide additional details" : "Show additional details (payment source, allocation, cheque)"}
      </button>
      {modal._showExtra && (
        <>
      <div className="entry-fields">
        <label>
          Payment Source
          <select {...bind("paymentSource")} id="paymentSource">
            <option value="">Select source</option>
            <option value="Party Funds">Party Funds</option>
            <option value="Own Funds">Own Funds</option>
            <option value="Split">Split Payment</option>
          </select>
        </label>
        {modal.paymentSource === "Split" && (
          <>
            <label>
              Party Funds Used (₹)
              <input
                {...bind("partyFundsUsed")}
                inputMode="decimal"
                placeholder="0.00"
                maxLength={12}
              />
            </label>
            <label>
              Own Funds Used (₹)
              <input
                {...bind("ownFundsUsed")}
                inputMode="decimal"
                placeholder="0.00"
                maxLength={12}
              />
            </label>
          </>
        )}
        {modal.paymentSource === "Own Funds" && (
          <div className="warning-box">
            You are paying from your own funds. This amount will be
            recoverable from the selected party.
          </div>
        )}
      </div>
      {modal.type === "Received" && <div className="entry-fields">
        <label>
          Receipt Allocation
          <select {...bind("allocationType")} id="allocationType">
            <option value="">Select allocation</option>
                <option value="Party Funds">Add to Party Funds</option>
                <option value="Recover Own Funds">Recover Own Funds</option>
                <option value="Settle Other Receivable">Settle Other Receivable</option>
                <option value="Split">Split Allocation</option>
          </select>
        </label>
        {modal.allocationType === "Split" && (
          <>
            <label>
              Recovery Amount (₹)
              <input
                {...bind("recoveryAmount")}
                inputMode="decimal"
                placeholder="0.00"
                maxLength={12}
              />
            </label>
          </>
        )}
      </div>}
      {modal.paymentMode === "Cheque" && (
        <div className="entry-fields">
          <label>
            Cheque Number
            <input
              {...bind("chequeNumber")}
              maxLength={30}
              placeholder="Cheque number"
            />
          </label>
          <label>
            Bank Name
            <input
              {...bind("chequeBank")}
              maxLength={100}
              placeholder="Bank name"
            />
          </label>
          <label>
            Cheque Date
            <input
              {...bind("chequeDate")}
              type="date"
              min="1000-01-01"
              max="9999-12-31"
            />
          </label>
          <label>
            Cheque Status
            <select {...bind("chequeStatus")}>
              <option value="">Select status</option>
              <option value="Pending">Pending</option>
              <option value="Cleared">Cleared</option>
              <option value="Bounced">Bounced</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>
        </div>
      )}
        </>
      )}
      <div className="projection row spread wrap">
        Balance after transaction
        <output aria-live="polite">
          {amount
            ? money(Math.abs(projected)) + " · " + status(projected)
            : "Enter an amount"}
        </output>
      </div>
    </>
  );
}

function period(value) {
  if (!value || value === "Custom date range") return { from: "", to: "" };
  const start = new Date(),
    end = new Date();
  if (value === "This week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  }
  if (value === "This month") {
    start.setDate(1);
    end.setMonth(end.getMonth() + 1, 0);
  }
  const iso = (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  return { from: iso(start), to: iso(end) };
}
function Filter({ label, name, options, value, change }) {
  return (
    <select
      aria-label={label}
      value={value || ""}
      onChange={(e) => change(name, e.target.value)}
    >
      <option value="">{label}</option>
      {options.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  );
}
export function TransactionFilters({
  party,
  data,
  contacts = [],
  filters,
  setFilters,
  reset,
}) {
  const [expanded, setExpanded] = useState(false);
  const filtered = Object.values(filters).some(Boolean);
  function change(name, value) {
    setFilters({
      ...filters,
      [name]: value,
      ...(name === "period"
        ? period(value)
        : ["from", "to"].includes(name)
          ? { period: "Custom date range" }
          : {}),
    });
  }
  const select = (name, label, values) => (
    <Filter
      name={name}
      label={label}
      options={values.map((v) => [v, v])}
      value={filters[name]}
      change={change}
    />
  );
  const people = new Map();
  for (const c of contacts)
    people.set(
      c.name,
      `${c.name} · ${c.kind}${c.mobile ? ` · ${c.mobile}` : ""}`,
    );
  for (const x of data)
    for (const t of x.entries) {
      const name = t.counterpartyName || x.name;
      if (!people.has(name))
        people.set(name, `${name} (main party)`);
    }
  const personOptions = [...people.entries()]
    .map(([value, text]) => [value, text])
    .sort((a, b) => a[0].localeCompare(b[0]));
  const purposeSet = new Set(purposes);
  for (const x of data)
    for (const t of x.entries)
      if (t.paymentPurpose) purposeSet.add(t.paymentPurpose);
  const purposeOptions = [...purposeSet]
    .sort((a, b) => a.localeCompare(b))
    .map((v) => [v, v]);
  const projectSet = new Set();
  for (const x of data)
    for (const t of x.entries)
      if (t.propertyProject) projectSet.add(t.propertyProject);
  const projectOptions = [...projectSet]
    .sort((a, b) => a.localeCompare(b))
    .map((v) => [v, v]);
  return (
    <>
    <button
      type="button"
      className="filter-toggle"
      aria-expanded={expanded}
      aria-controls="transaction-filters"
      onClick={() => setExpanded(!expanded)}
    >
      {expanded ? "Hide filters" : filtered ? "Show filters (active)" : "Show filters"}
      <I name="chevronDown" />
    </button>
    <div id="transaction-filters" className="filter-bar">
      {!party && (
          <>
            {select("kind", "All categories", partyKinds)}
            <Filter
              name="partyId"
              label="All parties"
              options={data.map((p) => [
                p.id,
                p.name + (p.phone ? " · " + p.phone : ""),
              ])}
              value={filters.partyId}
              change={change}
            />
          </>
        )}
        <Filter
          name="person"
          label="All persons"
          options={personOptions}
          value={filters.person}
          change={change}
        />
        <Filter
          name="purpose"
          label="All purposes"
          options={purposeOptions}
          value={filters.purpose}
          change={change}
        />
        <Filter
          name="project"
          label="All projects"
          options={projectOptions}
          value={filters.project}
          change={change}
        />
        {select("mode", "All payment modes", [...modes, "Unspecified"])}
      {select("period", "All dates", [
        "Today",
        "This week",
        "This month",
        "Custom date range",
      ])}
      <label>
        From
        <input
          type="date"
          value={filters.from || ""}
          onChange={(e) => change("from", e.target.value)}
        />
      </label>
      <label>
        To
        <input
          type="date"
          value={filters.to || ""}
          onChange={(e) => change("to", e.target.value)}
        />
      </label>
      <button className="bare link" onClick={reset}>
        Clear filters
      </button>
      {filters.to && filters.from > filters.to && (
        <span role="alert" className="danger">
          Choose an end date on or after the start date.
        </span>
      )}
    </div>
    </>
  );
}
export function FlowCards({ rows }) {
  const { given, received, net } = totals(rows.map((r) => r.t));
  return (
    <div className="stats">
      {[
        ["Net transaction amount", net, "layers", ""],
        ["Total given", given, "arrowUpRight", "red"],
        ["Total received", received, "arrowDownLeft", "green"],
      ].map(([label, value, icon, tone]) => (
        <div className="card box" key={label}>
          <div className="row">
            <span className={"symbol " + tone}>
              <I name={icon} />
            </span>
            {label}
          </div>
          <strong>{money(value)}</strong>
        </div>
      ))}
    </div>
  );
}
function History({ entry }) {
  const [history, setHistory] = useState(null);
  const [failed, setFailed] = useState(false);
  async function show(e) {
    if (!e.currentTarget.open || history) return;
    setFailed(false);
    try {
      const r = await fetch("/api/ledger?history=" + entry.id, {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      setHistory(await r.json());
    } catch {
      setFailed(true);
    }
  }
  const describe = (t) =>
    [
      t.date,
      t.type,
      money(t.amount),
      t.counterpartyName
        ? `${t.counterpartyName}${
            t.counterpartyMobile ? ` · ${t.counterpartyMobile}` : ""
          }`
        : null,
      t.paymentPurpose,
      t.propertyProject,
      t.paymentMode || "Unspecified",
      t.reference,
      t.note,
      t.attachment,
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <details onToggle={show}>
      <summary>Edit history</summary>
      {failed
        ? "Could not load history. Reopen to retry."
        : !history
          ? "Loading…"
          : !history.length
            ? "No changes recorded."
            : history.map((h, i) => (
                <div className="revision" key={i}>
                  <b>
                    {h.action} · {h.at.slice(0, 19)}
                  </b>
                  {h.before && <p>Before · {describe(h.before)}</p>}
                  {h.after && (
                    <p>
                      {h.before ? "After · " : ""}
                      {describe(h.after)}
                    </p>
                  )}
                </div>
              ))}
    </details>
  );
}
export function TransactionList({
  rows,
  party,
  open,
  highlight,
  edit,
  remove,
  busy,
  format,
  version,
}) {
  const target = useRef(null);
  useEffect(() => {
    if (highlight) target.current?.scrollIntoView({ block: "center" });
  }, [highlight]);
  if (!party)
    return (
      <>
        <div className="history-grid history-head">
          {[
            "Date",
            "Party",
            "Counterparty",
            "Category",
            "Type",
            "Amount",
            "Mode",
            "Purpose",
            "Property",
            "Reference",
            "Note",
            "",
          ].map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        {rows.map(({ x, t }) => (
          <button
            className="history-grid history-row"
            key={t.id}
            onClick={() => open(x, t)}
          >
            <span>{format(t.date)}</span>
            <b>{x.name}</b>
            <span data-label="Counterparty">
              {t.counterpartyName || x.name}
            </span>
            <span data-label="Category">{x.kind}</span>
            <span className={"badge " + (t.type === "Given" ? "red" : "green")}>
              {t.type}
            </span>
            <b>{money(t.amount)}</b>
            <span data-label="Mode">{t.paymentMode || "Unspecified"}</span>
            <span data-label="Purpose">{t.paymentPurpose || "—"}</span>
            <span data-label="Property">{t.propertyProject || "—"}</span>
            <span data-label="Ref">{t.reference || "—"}</span>
            <span data-label="Note">{t.note || "—"}</span>
            <span className="link">View ledger ›</span>
          </button>
        ))}
      </>
    );
  return rows.map(({ t, running }, i) => {
    const src = "/api/ledger?file=" + t.id + "&v=" + version;
    return (
      <Fragment key={t.id}>
        {rows[i - 1]?.t.date !== t.date && (
          <h3 className="day-heading">{format(t.date)}</h3>
        )}
        <article
          ref={t.id === highlight ? target : null}
          className={"posting" + (t.id === highlight ? " highlighted" : "")}
          data-entry={t.id}
        >
          <div className="posting-meta">
            <span className={"badge " + (t.type === "Given" ? "red" : "green")}>
              {t.type}
            </span>
            <small>{time(t) || "Time unavailable"}</small>
          </div>
          <div className="posting-info">
            <b>{t.paymentMode || "Unspecified"}</b>{" "}
            {t.paymentMode === "Cheque" && (
              <span className="muted">
                {[t.chequeNumber, t.chequeBank, t.chequeDate, t.chequeStatus].filter(Boolean).join(" · ")}
              </span>
            )}
            {t.reference && <span className="muted"> · Ref {t.reference}</span>}
            {t.note && <p>{t.note}</p>}
            {t.counterpartyName && (
              <p>
                <b>
                  {t.type === "Given" ? "Given to" : "Received from"}:{" "}
                  {t.counterpartyName}
                </b>
                {t.counterpartyMobile ? ` · ${t.counterpartyMobile}` : ""}
              </p>
            )}
            {t.paymentPurpose && (
              <p>
                <b>Purpose:</b> {t.paymentPurpose}
              </p>
            )}
            {t.propertyProject && (
              <p>
                <b>Property / project:</b> {t.propertyProject}
              </p>
            )}
            {t.attachment && (
              <a
                className="preview"
                target="_blank"
                rel="noopener noreferrer"
                href={src}
              >
                {t.attachment === "application/pdf" ? (
                  <>
                    <I name="receipt" />
                    Preview PDF
                  </>
                ) : (
                  <img loading="lazy" src={src} alt="Attachment preview" />
                )}
              </a>
            )}
            <History key={version} entry={t} />
          </div>
          <div className="posting-amount right">
            <strong>{money(t.amount)}</strong>
            <small>
              Balance {money(Math.abs(running))} · {status(running)}
            </small>
          </div>
          <div className="tools row">
            <button
              aria-label="Edit entry"
              title="Edit entry"
              disabled={busy}
              onClick={() => edit(t.type, t)}
            >
              <I name="edit" />
            </button>
            <button
              className="danger"
              aria-label="Delete entry"
              title="Delete entry"
              disabled={busy}
              onClick={() => remove(t)}
            >
              <I name="trash" />
            </button>
          </div>
        </article>
      </Fragment>
    );
  });
}
