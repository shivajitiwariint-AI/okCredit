"use client";
import { Fragment, useEffect, useState } from "react";
import { AppIcon as I } from "../components/AppIcons";
import { Wave } from "../components/KhataDesign";
import {
  money,
  balance,
  totals,
  status,
  transactionRows,
  time,
} from "../../lib/finance";

const partyFilters = [
  "All parties",
  "Customers",
  "Suppliers",
  "Due today",
  "Overdue",
  "To receive",
  "To pay",
];
const entryFilters = ["All entries", "Given", "Received"];

const today = () => {
  const d = new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = String(value).slice(0, 10);
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) return value;
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short", year: "numeric" },
  );
};

const partyCount = (n) => (n === 1 ? "1 party" : n + " parties");
const tone = (n) => (n > 0 ? "green" : n < 0 ? "red" : "");
const avatar = (name, index = 0) => (
  <span className={"av a" + (index % 5)}>
    {name
      ?.trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "DK"}
  </span>
);

export default function AccountDashboard({ account, onBack, initialPartyId }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [section, setSection] = useState("Parties");
  const [tab, setTab] = useState("All parties");
  const [txType, setTxType] = useState("All entries");
  const [sort, setSort] = useState("Recent");
  const [query, setQuery] = useState("");
  const [selectedPartyId, setSelectedPartyId] = useState(
    initialPartyId || null,
  );
  const [highlight, setHighlight] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setDashboard(null);
    setSection("Parties");
    setTab("All parties");
    setTxType("All entries");
    setSort("Recent");
    setQuery("");
    setSelectedPartyId(initialPartyId || null);
    setHighlight("");
    (async () => {
      try {
        const response = await fetch(
          "/api/admin?userId=" +
            encodeURIComponent(account.id) +
            "&view=dashboard",
          { cache: "no-store" },
        );
        const result = await response.json().catch(() => ({}));
        if (!response.ok)
          throw Error(result.error || "Could not load account dashboard");
        if (active) setDashboard(result);
      } catch (e) {
        if (active) setError(e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [account.id, initialPartyId, reloadKey]);

  useEffect(() => {
    if (!selectedPartyId || !highlight) return;
    const timer = setTimeout(() => {
      const node = document.querySelector(
        '[data-entry="' + highlight + '"]',
      );
      if (node) node.scrollIntoView({ block: "center" });
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedPartyId, highlight, dashboard]);

  const owner = dashboard?.user || account;
  const data = dashboard?.data || [];
  const selectedParty = selectedPartyId
    ? data.find((x) => x.id === selectedPartyId)
    : null;

  function back() {
    if (selectedPartyId) {
      setSelectedPartyId(null);
      setHighlight("");
      window.scrollTo(0, 0);
    } else {
      onBack();
    }
  }

  function changeSection(next) {
    setSection(next);
    setSelectedPartyId(null);
    setHighlight("");
    setQuery("");
    setTab("All parties");
    setTxType("All entries");
    setSort("Recent");
    window.scrollTo(0, 0);
  }

  function openParty(party, entry) {
    setQuery("");
    setSelectedPartyId(party.id);
    setHighlight(entry?.id || "");
    window.scrollTo(0, 0);
  }

  const searchLabel = selectedParty
    ? "Search entries"
    : section === "Transactions"
      ? "Search entries"
      : "Search name or phone";

  let content = null;
  if (loading) {
    content = (
      <div className="empty">Loading {account.full_name}&apos;s dashboard…</div>
    );
  } else if (error) {
    content = (
      <div role="alert" className="error row spread">
        {error}
        <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
          Retry
        </button>
      </div>
    );
  } else if (!dashboard) {
    content = <div className="empty">Dashboard unavailable</div>;
  } else if (selectedParty) {
    const p = selectedParty;
    const pBalance = balance(p);
    const pTotals = totals(p.entries);
    const ledgerRows = transactionRows([p], { partyId: p.id, query });
    content = (
      <>
        <div className="row spread title account-title">
          <div>
            <h1 className="row">
              {avatar(p.name)}
              {p.name}
            </h1>
            <p>
              {p.kind}
              {p.phone ? " · " + p.phone : ""} · read-only ledger
            </p>
          </div>
        </div>
        <section className="box pad actions">
          <div className="row spread wrap">
            <div>
              {status(pBalance)}
              <h1>{money(Math.abs(pBalance))}</h1>
              <small className="party-totals">
                <span className="given">
                  Total given {money(pTotals.given)}
                </span>{" "}
                ·{" "}
                <span className="received">
                  Total received {money(pTotals.received)}
                </span>
              </small>
            </div>
            <div className="ledger-dates">
              <small>Last transaction</small>
              <b>{formatDate(p.entries.at(-1)?.date)}</b>
              <small>Due date</small>
              <b>{formatDate(p.due)}</b>
            </div>
          </div>
        </section>
        <section className="box account-ledger">
          <div className="account-ledger-head row spread">
            <b>Transactions</b>
            <small>
              {ledgerRows.length}{" "}
              {ledgerRows.length === 1 ? "entry" : "entries"}
              {query ? " matching your search" : ""}
            </small>
          </div>
          {ledgerRows.length ? (
            ledgerRows.map(({ t, running }, i) => {
              const fileHref =
                "/api/admin?file=" +
                encodeURIComponent(t.id) +
                "&userId=" +
                encodeURIComponent(account.id);
              return (
                <Fragment key={t.id}>
                  {ledgerRows[i - 1]?.t.date !== t.date && (
                    <h3 className="day-heading">{formatDate(t.date)}</h3>
                  )}
                  <article
                    className={
                      "posting readonly" +
                      (t.id === highlight ? " highlighted" : "")
                    }
                    data-entry={t.id}
                  >
                    <div className="posting-meta">
                      <span
                        className={
                          "badge " + (t.type === "Given" ? "red" : "green")
                        }
                      >
                        {t.type}
                      </span>
                      <small>{time(t) || "Time unavailable"}</small>
                    </div>
                    <div className="posting-info">
                      <b>{t.paymentMode || "Unspecified"}</b>
                      {t.reference && (
                        <span className="muted"> · Ref {t.reference}</span>
                      )}
                      {t.note && <p>{t.note}</p>}
                      {t.attachment && (
                        <a
                          className="preview"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={fileHref}
                        >
                          {t.attachment === "application/pdf" ? (
                            <>
                              <I name="receipt" />
                              Preview PDF
                            </>
                          ) : (
                            <img
                              loading="lazy"
                              src={fileHref}
                              alt="Attachment preview"
                            />
                          )}
                        </a>
                      )}
                    </div>
                    <div className="posting-amount right">
                      <strong>{money(t.amount)}</strong>
                      <small>
                        Balance {money(Math.abs(running))} · {status(running)}
                      </small>
                    </div>
                  </article>
                </Fragment>
              );
            })
          ) : (
            <div className="empty">
              <I name="book" />
              <h3>{query ? "No matching entries" : "No transactions yet"}</h3>
              <p>
                {query
                  ? "Try a different search."
                  : "This party has no recorded entries."}
              </p>
            </div>
          )}
        </section>
      </>
    );
  } else if (section === "Transactions") {
    const txRows = transactionRows(data, {
      type: txType === "All entries" ? "" : txType,
      query,
    });
    const flow = totals(txRows.map((row) => row.t));
    content = (
      <>
        <div className="row spread title account-title">
          <div>
            <h1>Transactions</h1>
            <p>Entries across this account&apos;s parties · read-only</p>
          </div>
        </div>
        <div className="stats">
          {[
            ["Net transaction amount", flow.net, "layers", ""],
            ["Total given", flow.given, "arrowUpRight", "red"],
            ["Total received", flow.received, "arrowDownLeft", "green"],
          ].map(([label, value, icon, symbolTone]) => (
            <div className="card box" key={label}>
              <div className="row">
                <span className={"symbol " + symbolTone}>
                  <I name={icon} />
                </span>
                {label}
              </div>
              <strong>{money(value)}</strong>
            </div>
          ))}
        </div>
        <section className="box">
          <div className="tabs flex">
            {entryFilters.map((filter) => (
              <button
                type="button"
                key={filter}
                className={txType === filter ? "on" : ""}
                onClick={() => setTxType(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
          {txRows.length ? (
            <>
              <div className="history-grid history-head">
                {[
                  "Date",
                  "Party",
                  "Category",
                  "Type",
                  "Amount",
                  "Mode",
                  "Reference",
                  "Note",
                  "",
                ].map((label, i) => (
                  <span key={label || i}>{label}</span>
                ))}
              </div>
              {txRows.map(({ x, t }) => (
                <button
                  type="button"
                  className="history-grid history-row"
                  key={t.id}
                  onClick={() => openParty(x, t)}
                >
                  <span>{formatDate(t.date)}</span>
                  <b>{x.name}</b>
                  <span>{x.kind}</span>
                  <span
                    className={
                      "badge " + (t.type === "Given" ? "red" : "green")
                    }
                  >
                    {t.type}
                  </span>
                  <b>{money(t.amount)}</b>
                  <span>{t.paymentMode || "Unspecified"}</span>
                  <span data-label="Ref">{t.reference || "—"}</span>
                  <span data-label="Note">{t.note || "—"}</span>
                  <span className="link">View ledger ›</span>
                </button>
              ))}
            </>
          ) : (
            <div className="empty">
              <I name="receipt" />
              <h3>
                {query || txType !== "All entries"
                  ? "No matching transactions"
                  : "No transactions yet"}
              </h3>
              <p>
                {query || txType !== "All entries"
                  ? "Try clearing filters or changing your search."
                  : "This account has no recorded transactions."}
              </p>
            </div>
          )}
          {!!txRows.length && (
            <div className="foot muted">
              {txRows.length} {txRows.length === 1 ? "entry" : "entries"}
            </div>
          )}
        </section>
      </>
    );
  } else {
    const now = today();
    const totalReceive = data.reduce(
      (sum, x) => sum + Math.max(0, balance(x)),
      0,
    );
    const totalPay = data.reduce((sum, x) => sum + Math.max(0, -balance(x)), 0);
    const net = totalReceive - totalPay;
    const activeTab = partyFilters.includes(tab) ? tab : partyFilters[0];
    const needle = query.trim().toLowerCase();
    const rows = [];
    data.forEach((x, i) => {
      if (
        needle &&
        ![x.name, x.phone].join(" ").toLowerCase().includes(needle)
      )
        return;
      const n = balance(x);
      const match =
        activeTab === "All parties" ||
        activeTab === status(n) ||
        activeTab === x.kind + "s" ||
        (activeTab === "Due today" && x.due === now && n) ||
        (activeTab === "Overdue" && x.due && x.due < now && n);
      if (match)
        rows.push({
          x,
          i,
          n,
          d: x.entries.at(-1)?.date || "",
          ...totals(x.entries),
        });
    });
    rows.sort((a, b) =>
      sort === "Name A–Z"
        ? a.x.name.localeCompare(b.x.name)
        : sort === "Highest amount"
          ? Math.abs(b.n) - Math.abs(a.n)
          : sort === "Due date"
            ? (a.x.due || "").localeCompare(b.x.due || "")
            : b.d.localeCompare(a.d),
    );
    const summary = [
      ["Net balance", money(Math.abs(net)), "layers", status(net)],
      [
        "You will receive",
        money(totalReceive),
        "arrowDownLeft",
        partyCount(data.filter((x) => balance(x) > 0).length),
      ],
      [
        "You will pay",
        money(totalPay),
        "arrowUpRight",
        partyCount(data.filter((x) => balance(x) < 0).length),
      ],
    ];
    content = (
      <>
        <div className="row spread title account-title">
          <div>
            <h1>Parties</h1>
            <p>
              Customers and suppliers of {owner.full_name} · read-only
            </p>
          </div>
        </div>
        <div className="stats">
          {summary.map(([title, value, icon, sub], i) => (
            <div
              className="card box clickable"
              key={title}
              role="button"
              tabIndex={0}
              aria-label={
                (i === 0
                  ? "Show all parties"
                  : i === 1
                    ? "Show parties to receive from"
                    : "Show parties to pay") +
                " (" +
                title +
                ")"
              }
              title={
                i === 0
                  ? "Show all parties"
                  : i === 1
                    ? "Show parties you will receive from"
                    : "Show parties you will pay"
              }
              onClick={() =>
                setTab(["All parties", "To receive", "To pay"][i])
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setTab(["All parties", "To receive", "To pay"][i]);
                }
              }}
            >
              <div className="row">
                <span className={"symbol " + ["", "green", "red"][i]}>
                  <I name={icon} />
                </span>
                {title}
              </div>
              <strong>{value}</strong>
              <small>{sub}</small>
              {!i && <Wave />}
            </div>
          ))}
        </div>
        <section className="box">
          <div className="tabs flex">
            {partyFilters.map((filter) => (
              <button
                type="button"
                key={filter}
                className={activeTab === filter ? "on" : ""}
                onClick={() => setTab(filter)}
              >
                {filter}
              </button>
            ))}
            <span className="push" />
            <select
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {["Recent", "Name A–Z", "Highest amount", "Due date"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="line head party">
            <div>Party name</div>
            <div className="right">Given (you gave)</div>
            <div className="right">Received (you took)</div>
            <div className="right">Balance</div>
            <div className="status">Status</div>
          </div>
          {rows.map(({ x, i, n, d, given, received }) => (
            <button
              type="button"
              key={x.id}
              className="line party"
              onClick={() => openParty(x)}
            >
              <div className="row">
                {avatar(x.name, i)}
                <div>
                  <b>{x.name}</b>
                  <small>
                    {x.kind} · {x.phone || "No phone"}
                  </small>
                  <small>
                    {d
                      ? "Last transaction " + formatDate(d)
                      : "No transactions yet"}
                  </small>
                </div>
              </div>
              <div className="flows">
                <div className="right given">
                  <small>Given</small>
                  <b>{money(given)}</b>
                </div>
                <div className="right received">
                  <small>Received</small>
                  <b>{money(received)}</b>
                </div>
              </div>
              <div className="right">
                <b>{money(Math.abs(n))}</b>
              </div>
              <div className="status">
                <span className={"badge " + tone(n)}>{status(n)}</span>
              </div>
              <I name="chevronRight" />
            </button>
          ))}
          {!rows.length && (
            <div className="empty">
              <I name="book" />
              <h3>
                {query || activeTab !== "All parties"
                  ? "No parties in this view"
                  : "No parties yet"}
              </h3>
              <p>
                {query || activeTab !== "All parties"
                  ? "Try clearing filters or changing your search."
                  : "This account has not added any customers or suppliers."}
              </p>
            </div>
          )}
          {!!rows.length && (
            <div className="foot muted">{partyCount(rows.length)}</div>
          )}
        </section>
      </>
    );
  }

  return (
    <div className="account-dashboard">
      <div className="account-topbar">
        <button type="button" className="bare link account-back" onClick={back}>
          <I name="arrowLeft" />
          {selectedPartyId ? "Back to " + section.toLowerCase() : "Back to all accounts"}
        </button>
        <span className="badge account-readonly">Read-only view</span>
      </div>
      <div className="account-banner box">
        {avatar(owner.full_name)}
        <div className="account-banner-info">
          <b className="clip">{owner.full_name}</b>
          <small className="clip">
            {[owner.business_name, owner.email, owner.mobile]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <span className="admin-role">
          {owner.role === "superadmin" ? "Superadmin" : "User"}
        </span>
      </div>
      {!loading && dashboard && (
        <div className="account-toolbar">
          <div
            className="account-nav"
            role="tablist"
            aria-label="Account dashboard sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === "Parties"}
              className={section === "Parties" ? "on" : ""}
              onClick={() => changeSection("Parties")}
            >
              <I name="users" />
              Parties
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "Transactions"}
              className={section === "Transactions" ? "on" : ""}
              onClick={() => changeSection("Transactions")}
            >
              <I name="receipt" />
              Transactions
            </button>
          </div>
          <label className="admin-search account-search">
            <I name="search" />
            <input
              aria-label={searchLabel}
              type="search"
              value={query}
              placeholder={searchLabel}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
      )}
      {content}
    </div>
  );
}
