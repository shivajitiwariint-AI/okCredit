"use client";
import {AccessGate,AccessInfo} from "./components/Access";
import { useEffect, useState } from "react";
import { AppIcon as I } from "./components/AppIcons";
import { Brand, Wave } from "./components/KhataDesign";
import { useRef } from "react";
import { useRouter } from "next/navigation";

import {
  money,
  balance,
  openingBalance,
  totals,
  parsePaise,
  dateOk,
  status,
  transactionRows,
  fileLimit,
  fundsHeld,
  partyKinds,
  purposes,
  normalizePartyName,
} from "../lib/finance";
import {
  TransactionFields,
  TransactionFilters,
  TransactionList,
  FlowCards,
} from "./components/Transactions";
import InstallAppButton from "./components/InstallAppButton";
import PushNotifications from "./components/PushNotifications";
const flowTotals = (p) => totals(p.entries);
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
async function readUpload(file) {
  if (!file.size || file.size > fileLimit)
    throw Error("Choose a file up to 768 KB.");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("Unable to read attachment"));
    reader.readAsDataURL(file);
  });
  return { data, mime: file.type };
}
async function api(url, method = "GET", body) {
  const r = await fetch(url, {
    method,
    cache: "no-store",
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const j = await r.json();
  if([401,403,503].includes(r.status))window.dispatchEvent(new Event("access-check"));
  if (!r.ok) throw Error(j.error||j.message||"Request failed");
  return j;
}

export default function Home(){return <AccessGate>{(info,refresh)=><Workspace key={info.user.id} accessStatus={info} refresh={refresh}/>}</AccessGate>}
function Workspace({accessStatus,refresh}){
  const [menu,setMenu]=useState(false);
  const router = useRouter();
  
  const [data, setData] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [version, setVersion] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("All parties");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
const [modal, setModal] = useState(null);
const [showDetails, setShowDetails] = useState(false);
const [showOpening, setShowOpening] = useState(false);
const [focusField, setFocusField] = useState("");
const user=accessStatus.user;

  async function load() {
    setReady(false);
    try {
      const j = await api("/api/ledger");
      setData(j.data);
      setContacts(j.contacts || []);
      setVersion(j.version);
      setReady(true);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(()=>{load()},[]);

  const [criteria, setCriteria] = useState({});
  const [highlight, setHighlight] = useState("");
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState("");
  const lock = useRef(false);
  const previous = useRef(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  async function save(change, upload) {
    if (lock.current || !ready || busy) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (upload) change.entry.file = await readUpload(upload);
      const j = await api(
        "/api/ledger" + (change.action === "restore" ? "?restore=1" : ""),
        "POST",
        { ...change, version },
      );
      setData(j.data);
      setContacts(j.contacts || []);
      setVersion(j.version);
      if (modal?.mode === "party" && !p) {
        setQuery("");
        setTab("All parties");
      }
      if (change.action === "addEntry" || change.action === "editEntry")
        resetEntries();
      setNotice(
        change.action.startsWith("delete")
          ? "Deleted successfully"
          : change.action === "restore"
            ? "Backup restored"
            : "Saved successfully",
      );
      setModal(null);
      return true;
    } catch (e) {
      setError(e.message);
      if (e.message.includes("another tab")) {
        setModal(null);
        window.scrollTo(0, 0);
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function resetEntries() {
    setQuery("");
    setCriteria({});
    setTab("All entries");
    setHighlight("");
  }
  function openLedger(x, t) {
    setNotice("");
    previous.current = { criteria, tab, query, sort };
    resetEntries();
    setSelected(x.id);
    setHighlight(t?.id || "");
    setSort("Recent");
    window.scrollTo(0, 0);
  }
  function back() {
    go(section);
    if (previous.current) {
      const last = previous.current;
      setCriteria(last.criteria);
      setTab(last.tab);
      setQuery(last.query);
      setSort(last.sort);
    }
  }
  async function download(format) {
    if (exporting) return;
    setExporting(format);
    setError("");
    try {
      const backup = format === "json";
      const url = backup
        ? "/api/ledger?backup=1"
        : "/api/export?" + new URLSearchParams({ ...applied, version, format });
      const response = await fetch(url, { cache: "no-store" });
      if([401,403,503].includes(response.status))window.dispatchEvent(new Event("access-check"));
      if (!response.ok)
        throw Error(
          response.status === 409
            ? "Ledger changed. Refresh before exporting."
            : "Could not download. Check your session and try again.",
        );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await response.blob());
      a.download =
        "khata-" +
        (backup ? "backup" : p ? "statement" : "transactions") +
        "." +
        format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setNotice("Download ready");
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting("");
    }
  }
  async function removeParty(x) {
    if (busy) return;
    const count = x.entries.length;
    const label =
      "Delete " +
      x.name +
      "?" +
      (count
        ? " This will also delete " +
          count +
          (count === 1 ? " transaction" : " transactions") +
          " under this party."
        : "") +
      " This cannot be undone.";
    if (!confirm(label)) return;
    const ok = await save({ action: "deleteParty", partyId: x.id });
    if (ok) go(section);
  }

  const p = data.find((x) => x.id === selected);
  const pFlows = p ? flowTotals(p) : null;
  const pOpening = p ? openingBalance(p) : 0;
  const held = p ? pFlows.received - pFlows.given : fundsHeld(data);
  const movement = p
    ? pFlows
    : totals(data.flatMap((x) => x.entries));
  const total = data.reduce((s, x) => s + Math.max(0, balance(x)), 0);
  const pay = data.reduce((s, x) => s + Math.max(0, -balance(x)), 0);

  function party(x, focus = "") {
    setError("");
    setShowDetails(false);
    setShowOpening(false);
    setFocusField(focus);
    setModal({
      mode: "party",
      id: x?.id,
      name: x?.name || "",
      kind: x?.kind || (tab === "Suppliers" ? "Supplier" : "Customer"),
      phone: x?.phone || "",
      due: x?.due || "",
      alternate_mobile: x?.alternate_mobile || "",
      email: x?.email || "",
      company_name: x?.company_name || "",
      address: x?.address || "",
      city: x?.city || "",
      state: x?.state || "",
      pin_code: x?.pin_code || "",
      gst_number: x?.gst_number || "",
      notes: x?.notes || "",
      opening_party_funds: x?.opening_party_funds || 0,
      openingType: x?.opening_receivable ? "receivable" : x?.opening_payable ? "payable" : "none",
      openingAmount: x?.opening_receivable || x?.opening_payable
        ? String((x.opening_receivable || x.opening_payable) / 100)
        : "",
    });
  }

  function transaction(type, t) {
    setError("");
    const purpose = t?.paymentPurpose || "Other";
    const custom =
      purpose !== "Other" && !purposes.includes(purpose) ? purpose : "";
    const contact = t?.counterpartyId
      ? contacts.find((c) => c.id === t.counterpartyId)
      : null;
    setModal({
      mode: "transaction",
      id: t?.id,
      type: t?.type || type,
      amount: t ? String(t.amount / 100) : "",
      date: t?.date || today(),
      note: t?.note || "",
      paymentMode: t ? t.paymentMode || "" : "Cash",
      reference: t?.reference || "",
      counterpartyId: t?.counterpartyId || "",
      counterpartyName: t?.counterpartyName || "",
      counterpartyMobile: t?.counterpartyMobile || "",
      counterpartyType: contact?.kind || "Individual",
      paymentPurpose: purposes.includes(purpose) ? purpose : "Other",
      customPurpose: custom,
      propertyProject: t?.propertyProject || "",
      paymentSource: t?.paymentSource || "",
      partyFundsUsed: t?.partyFundsUsed ? String(t.partyFundsUsed / 100) : "",
      ownFundsUsed: t?.ownFundsUsed ? String(t.ownFundsUsed / 100) : "",
      recoveryAmount: t?.recoveryAmount ? String(t.recoveryAmount / 100) : "",
      allocationType: t?.allocationType || "",
      chequeNumber: t?.chequeNumber || "",
      chequeBank: t?.chequeBank || "",
      chequeDate: t?.chequeDate || "",
      chequeStatus: t?.chequeStatus || "",
    });
  }
  function submit(e) {
    e.preventDefault();
    const { mode, id, upload, removeFile, ...v } = modal;
    if (mode === "party") {
      v.name = v.name.trim();
      if (!v.name) return setError("Name is required");
      const duplicate = data.find(
        (x) =>
          x.id !== id &&
          normalizePartyName(x.name) === normalizePartyName(v.name),
      );
      if (duplicate)
        return setError(
          `A party named "${duplicate.name}" already exists. Open the existing party or use a different name.`,
        );
      if (v.phone && !/^\d{1,40}$/.test(v.phone))
        return setError("Invalid phone");
      if (v.openingType !== "none" && !parsePaise(v.openingAmount)) {
        setShowOpening(true);
        return setError("Enter a positive opening amount with up to two decimal places.");
      }
      return save({
        action: id ? "editParty" : "addParty",
        partyId: id,
        party: v,
      });
    }
    if (!p) return;
    const amount = parsePaise(v.amount);
    if (!amount)
      return setError(
        "Enter a positive amount up to ₹99,99,99,999 with at most two decimal places.",
      );
    if (!v.paymentMode) return setError("Choose a payment mode.");
    if (v.paymentSource === "Split") {
      const partyFunds = parsePaise(v.partyFundsUsed);
      const ownFunds = parsePaise(v.ownFundsUsed);
      if (!partyFunds || !ownFunds || partyFunds + ownFunds !== amount)
        return setError("The split amounts must be positive and add up to the transaction amount.");
    }
    if (v.allocationType === "Split" &&
        (!parsePaise(v.recoveryAmount) || parsePaise(v.recoveryAmount) > amount))
      return setError("Enter a recovery amount within the amount received.");
    if (!dateOk(v.date)) return setError("Invalid date");
    const counterpartyName = (v.counterpartyName || "").trim();
    if (!counterpartyName)
      return setError("Recipient / sender name is required.");
    const sameId = contacts.find(
      (c) =>
        c.id === v.counterpartyId &&
        c.name.toLowerCase() === counterpartyName.toLowerCase(),
    );
    const sameKind = contacts.find(
      (c) =>
        c.name.toLowerCase() === counterpartyName.toLowerCase() &&
        c.kind === v.counterpartyType,
    );
    const sameName = contacts.filter(
      (c) => c.name.toLowerCase() === counterpartyName.toLowerCase(),
    );
    const contact =
      sameId || sameKind || (sameName.length === 1 ? sameName[0] : null);
    const purpose =
      v.paymentPurpose === "Other" && v.customPurpose.trim()
        ? v.customPurpose.trim()
        : v.paymentPurpose;
    const mobile = (v.counterpartyMobile || contact?.mobile || "").trim();
    save(
      {
        action: id ? "editEntry" : "addEntry",
        partyId: p.id,
        id,
        entry: {
          ...v,
          amount,
          counterpartyId: contact?.id || null,
          counterpartyName,
          counterpartyMobile: mobile || null,
          counterpartyType: contact?.kind || v.counterpartyType,
          paymentPurpose: purpose,
          propertyProject: v.propertyProject?.trim() || null,
          paymentSource: v.paymentSource || null,
          partyFundsUsed: v.paymentSource === "Split" ? parsePaise(v.partyFundsUsed) : 0,
          ownFundsUsed: v.paymentSource === "Split" ? parsePaise(v.ownFundsUsed) : 0,
          recoveryAmount: v.allocationType === "Split" ? parsePaise(v.recoveryAmount) : 0,
          allocationType: v.allocationType || null,
          chequeNumber: v.paymentMode === "Cheque" ? v.chequeNumber?.trim() || null : null,
          chequeBank: v.paymentMode === "Cheque" ? v.chequeBank?.trim() || null : null,
          chequeDate: v.paymentMode === "Cheque" ? v.chequeDate || null : null,
          chequeStatus: v.paymentMode === "Cheque" ? v.chequeStatus || null : null,
          ...(removeFile ? { file: null } : {}),
        },
      },
      upload,
    );
  }
  function remind(p) {
    let phone = p.phone.replace(/\D/g, "");
    if (phone.length === 10) phone = "91" + phone;
    if (!/^\d{10,15}$/.test(phone))
      return setError("Add a valid phone number first");
    if (balance(p) <= 0) return setError("No outstanding receivable");
    window.open(
      "https://wa.me/" +
        phone +
        "?text=" +
        encodeURIComponent(
          "Hello " +
            p.name +
            ", your outstanding balance is " +
            money(balance(p)) +
            ". Please arrange payment. Thank you.",
        ),
      "_blank",
      "noopener,noreferrer",
    );
  }

  const [section, setSection] = useState("Parties");
  const [sort, setSort] = useState("Recent");

  const dialog = useRef(null);
  useEffect(() => {
    if (modal && !dialog.current?.open) {
      dialog.current?.showModal();
      if (focusField) {
        document.getElementById(focusField)?.focus();
        setFocusField("");
      }
    }
  }, [modal, focusField]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const shortcut = new URLSearchParams(window.location.search).get("section");
    const s = ["Parties", "Transactions", "Reminders", "Reports"].find(
      (name) => name.toLowerCase() === shortcut?.toLowerCase(),
    );
    if (s) {
      setSection(s);
      setSort(s === "Reminders" ? "Due date" : "Recent");
    }
  }, []);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  function closeDialog() {
    if (!busy) {
      setModal(null);
      setError("");
    }
  }
  function go(s) {
    setNotice("");
    setCriteria({});
    setHighlight("");
    setSelected(null);
    setSection(s);
    setMenu(false);
    setQuery("");
    setTab("All parties");
    setSort(s === "Reminders" ? "Due date" : "Recent");
    setError("");
    window.scrollTo(0, 0);
  }
  function showSummary(i) {
    setTab(
      section === "Reports"
        ? ["All balances", "To receive", "To pay"][i]
        : ["All parties", "To receive", "To pay"][i],
    );
  }
  async function logout() {
    setBusy(true);
    try {
      await api("/api/auth", "DELETE");
      setData([]);


      router.replace("/login");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function restore(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 96 * 1024 * 1024)
      return setError("Choose a backup under 96 MB.");
    try {
      const v = JSON.parse(await f.text());
      const ids = new Set();
      function unique(id) {
        if (typeof id !== "string" || !id || ids.has(id)) return false;
        ids.add(id);
        return true;
      }
      if (
        !Array.isArray(v) ||
        !v.length ||
        !v.every(
          (x) =>
            unique(x.id) &&
            typeof x.name === "string" &&
            x.name.trim() &&
            typeof x.phone === "string" &&
            partyKinds.includes(x.kind) &&
            (!x.due || dateOk(x.due)) &&
            Array.isArray(x.entries) &&
            x.entries.every(
              (t) =>
                unique(t.id) &&
                dateOk(t.date) &&
                ["Given", "Received"].includes(t.type) &&
                Number.isSafeInteger(t.amount) &&
                t.amount > 0 &&
                typeof t.note === "string",
            ),
        )
      )
        throw Error();
      if (
        confirm(
          "Replace your current ledger with " +
            v.length +
            " parties? Download a backup first.",
        )
      )
        await save({ action: "restore", data: v });
    } catch {
      setError("Choose a valid non-empty Khata JSON backup.");
    }
  }

  const now = today(),
    due = (x) => x.due && x.due <= now && balance(x) !== 0;
  const format = (d) =>
    d
      ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";

  const tone = (n) => (n > 0 ? "green" : n < 0 ? "red" : "");
  const avatar = (name, index = 0) => (
    <span className={"av a" + (index % 5)}>
      {name
        ?.trim()
        .split(/\s+/)
        .map((x) => x[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "DK"}
    </span>
  );
  const nav = [
    ["Parties", "users"],
    ["Transactions", "receipt"],
    ["Reminders", "bell"],
    ["Reports", "barChart"],
    ["Backup & restore", "download"],
    ["My profile", "user"],
  ];
  const reminders = section === "Reminders",
    report = section === "Reports",
    tx = !!p || section === "Transactions",
    partyList = !tx && !reminders;
  const filters = tx
    ? ["All entries", "Given", "Received"]
    : reminders
      ? ["Due & overdue", "Upcoming"]
      : report
        ? ["All balances", "To receive", "To pay", "Settled"]
        : [
            "All parties",
            "Customers",
            "Suppliers",
            "Due today",
            "Overdue",
            "To receive",
            "To pay",
          ];
  const active = filters.includes(tab) ? tab : filters[0];
  const applied = {
    ...criteria,
    query,
    type: active === filters[0] ? "" : active,
    ...(p ? { partyId: p.id } : {}),
  };
  const rows = tx ? transactionRows(data, applied) : [];
  if (!tx) {
    data.forEach((x, i) => {
      if (
        ![x.name, x.phone]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      )
        return;
      const n = balance(x);
      const match = reminders
        ? active === "Upcoming"
          ? x.due > now && n
          : due(x)
        : active === filters[0] ||
          active === status(n) ||
          active === x.kind + "s" ||
          (active === "Due today" && x.due === now && n) ||
          (active === "Overdue" && x.due && x.due < now && n);
      if (match)
        rows.push({
          x,
          i,
          n,
          d: reminders ? x.due : x.entries.at(-1)?.date || "",
          ...flowTotals(x),
        });
    });
    rows.sort((a, b) =>
      sort === "Name A–Z"
        ? a.x.name.localeCompare(b.x.name)
        : sort === "Highest amount"
          ? Math.abs(b.n) - Math.abs(a.n)
          : sort === "Due date"
            ? a.d.localeCompare(b.d)
            : b.d.localeCompare(a.d),
    );
  }
  const exportsUI = (
    <div className="row wrap exports">
      {["pdf", "xlsx"].map((f) => (
        <button
          key={f}
          disabled={!!exporting || busy}
          onClick={() => download(f)}
        >
          <I name="download" />
          {exporting === f
            ? "Preparing…"
            : f === "pdf"
              ? p
                ? "Download PDF statement"
                : "Export PDF"
              : "Export Excel"}
        </button>
      ))}
    </div>
  );
  const detail = p
    ? p.kind + (p.phone ? " · " + p.phone : "") + " · Party dashboard"
    : {
        Parties: "Manage your customers and suppliers",
        Transactions: "Review entries across your parties",
        Reminders: "Track collections and upcoming payments",
        Reports: "Review outstanding balances by party",
        "Backup & restore": "Manage a local copy of your ledger",
        "My profile": "Your signed-in account",
      }[section];
  const partyCount = (n) => (n === 1 ? "1 party" : n + " parties");
  const summary = [
    ["Net balance", total - pay, "layers", status(total - pay)],
    [
      "You will receive",
      total,
      "arrowDownLeft",
      partyCount(data.filter((x) => balance(x) > 0).length),
    ],
    [
      "You will pay",
      pay,
      "arrowUpRight",
      partyCount(data.filter((x) => balance(x) < 0).length),
    ],
  ];
  return (
    <>
      {menu && (
        <button
          aria-label="Close navigation"
          className="overlay"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "open" : ""}>
        <Brand />
        {nav.map(([name, icon], i) => (
          <div key={name}>
            {(i === 0 || i === 4) && (
              <div className="cap">{i ? "Account" : "Workspace"}</div>
            )}
            <button
              className={section === name ? "on" : ""}
              onClick={() => go(name)}
            >
              <I name={icon} />
              {name}
              {name === "Reminders" && (
                <span className="count">{data.filter(due).length}</span>
              )}
            </button>
          </div>
        ))}
        <div className="push" />
        <InstallAppButton />
        <button disabled={busy} onClick={logout}>
          <I name="logout" />
          Sign out
        </button>
      </aside>
      <div className="shell">
        <header className="row">
          <button
            className="small bare"
            aria-label="Menu"
            onClick={() => setMenu(true)}
          >
            <I name="menu" />
          </button>
          {accessStatus && (accessStatus.status==="TRIAL" || (accessStatus.status!=="EXPIRED" && accessStatus.remainingMs!=null && accessStatus.remainingMs<=7*86400000)) && (
            <button className="badge" style={{background:"#fff8db",color:"#b7791f",cursor:"pointer",border:"1px solid #f2df9a"}} onClick={() => go("My profile")} title="Access notification">
              {accessStatus.status==="TRIAL" ? `Free Trial – ${accessStatus.remaining||""} remaining` : `Access expiring soon – ${accessStatus.remaining||""} remaining`}
            </button>
          )}

          <span className="push" />
          <span className="row muted hide">
            <I name="calendar" />
            {format(now)}
          </span>
          <button
            className="bare"
            aria-label="Payment reminders"
            onClick={() => go("Reminders")}
          >
            <I name="bell" />
          </button>
          <button
            className="bare"
            aria-label="Profile"
            onClick={() => go("My profile")}
          >
            {avatar(user.full_name)}
            <span className="hide clip" style={{ textAlign: "left" }}>
              {user.full_name}
              <small>{user.business_name || "My account"}</small>
            </span>
          </button>
        </header>
        <main className={p ? "ledger" : ""}>
          {(section==="Parties"&&!p||section==="My profile")&&<AccessInfo info={accessStatus} refresh={refresh} profile={section==="My profile"}/>}
          <div id="toast" role="status">
            {notice}
          </div>
          {error && !modal && (
            <div role="alert" className="error row spread">
              {error}
              <button
                disabled={busy}
                onClick={() => {
                  setError("");
                  load();
                }}
              >
                Reload
              </button>
            </div>
          )}
          {!ready ? (
            <div className="empty">
              {error ? "Ledger unavailable" : "Loading your ledger…"}
            </div>
          ) : (
            <>
              {p && (
                <button className="bare link" onClick={back}>
                  <I name="arrowLeft" />
                  Back to {section.toLowerCase()}
                </button>
              )}
              <div className="row spread title">
                <div>
                  <h1 className="row">
                    {p && avatar(p.name)}
                    {p?.name || section}
                  </h1>
                  <p>{detail}</p>
                </div>
                {p ? (
                  <div className="row wrap title-actions">
                    <button onClick={() => party(p)}>
                      <I name="edit" />
                      Edit party
                    </button>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => removeParty(p)}
                    >
                      <I name="trash" />
                      Delete party
                    </button>
                  </div>
                ) : section === "Parties" ? (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => party()}
                  >
                    <I name="plus" />
                    Add party
                  </button>
                ) : (
                  tx && exportsUI
                )}
              </div>
              {section !== "Backup & restore" && section !== "My profile" && (
                <div className="funds-bar box pad">
                  <div className="row spread wrap">
                    <div>
                      <small>
                        Net cash movement · {p ? "this party" : "all parties"}
                      </small>{" "}
                      <strong>{money(held)}</strong>{" "}
                      <div className="funds-math">
                        <span className="cash-in">
                          Received <b>{money(movement.received)}</b>
                        </span>{" "}
                        <span aria-hidden="true">−</span>{" "}
                        <span className="cash-out">
                          Given <b>{money(movement.given)}</b>
                        </span>{" "}
                        <span aria-hidden="true">=</span>{" "}
                        <span>
                          Net <b>{money(held)}</b>
                        </span>
                      </div>
                    </div>{" "}
                    <p className="muted">
                      {p
                        ? "Payments received from this party minus given to this party. Opening balance and unpaid dues are not cash movement."
                        : "Payments received minus given across all parties. Opening balances and unpaid dues are tracked separately in balances."}
                    </p>
                  </div>
                </div>
              )}
              {p ? (
                <section className="box pad actions">
                  <div className="row spread wrap">
                    <div>
                      {status(balance(p))}
                      <h1>{money(Math.abs(balance(p)))}</h1>
                      <small
                        className="party-totals"
                        title="Balance = Opening balance + Total given − Total received"
                      >
                        {pOpening !== 0 && (
                          <>
                            <span className="opening">
                              Opening balance {money(Math.abs(pOpening))}{" "}
                              {pOpening > 0 ? "to receive" : "to pay"}
                            </span>
                            {" · "}
                          </>
                        )}
                        <span className="given">
                          Total given {money(pFlows.given)}
                        </span>
                        {" · "}
                        <span className="received">
                          Total received {money(pFlows.received)}
                        </span>
                      </small>
                    </div>
                    <div className="ledger-dates">
                      <small>Last transaction</small>
                      <b>{format(p.entries.at(-1)?.date)}</b>
                      <small>Due date</small>
                      <b>{format(p.due)}</b>
                    </div>
                    <div className="row entry-actions">
                      <button
                        disabled={busy}
                        className="red"
                        onClick={() => transaction("Given")}
                      >
                        <I name="arrowUpRight" />
                        Given
                      </button>
                      <button
                        disabled={busy}
                        className="green"
                        onClick={() => transaction("Received")}
                      >
                        <I name="arrowDownLeft" />
                        Received
                      </button>
                    </div>
                  </div>
                  <div className="row wrap info">
                    <button onClick={() => party(p, "due")}>
                      <I name="calendar" />
                      Set due date
                    </button>
                    {p.phone ? (
                      <a
                        className="call"
                        href={"tel:" + p.phone.replace(/[^+0-9]/g, "")}
                      >
                        Call
                      </a>
                    ) : (
                      <button onClick={() => party(p, "phone")}>
                        Add phone to call
                      </button>
                    )}
                    <button onClick={() => remind(p)}>
                      <I name="message" />
                      WhatsApp reminder
                    </button>
                    {exportsUI}
                  </div>
                </section>
              ) : tx ? (
                <FlowCards rows={rows} />
              ) : (
                (report || section === "Parties") && (
                  <div className="stats">
                    {summary.map(([title, n, icon, sub], i) => (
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
                        onClick={() => showSummary(i)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            showSummary(i);
                          }
                        }}
                      >
                        <div className="row">
                          <span className={"symbol " + ["", "green", "red"][i]}>
                            <I name={icon} />
                          </span>
                          {title}
                        </div>
                        <strong>{money(Math.abs(n))}</strong>
                        <small>{sub}</small>
                        {!i && <Wave />}
                      </div>
                    ))}
                  </div>
                )
              )}
              {section === "Backup & restore" ? (
                <div className="duo">
                  <div className="stack box pad">
                    <h2>Download backup</h2>
                    <p>
                      {data.length} parties ·{" "}
                      {data.reduce((a, x) => a + x.entries.length, 0)}{" "}
                      transactions
                    </p>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => download("json")}
                    >
                      <I name="download" />
                      {exporting ? "Preparing…" : "Download JSON"}
                    </button>
                    <small>
                      Store this file privately. It contains your financial
                      records.
                    </small>
                  </div>
                  <div className="stack box pad">
                    <h2>Restore backup</h2>
                    <p>
                      Restoring replaces the current ledger. Save a copy first.
                    </p>
                    <label>
                      Choose JSON file
                      <input
                        type="file"
                        accept=".json"
                        disabled={busy}
                        onChange={restore}
                      />
                    </label>
                  </div>
                </div>
              ) : section === "My profile" ? (
                <div className="duo">
                  <div className="box pad">
                    <div className="row">
                      {avatar(user.full_name)}
                      <h2 className="clip">{user.full_name}</h2>
                    </div>
                    {[
                      ["Business", user.business_name],
                      ["Email", user.email],
                      ["Mobile", user.mobile],
                    ].map(([k, v]) => (
                      <div key={k} className="info clip">
                        <small>{k}</small>
                        {v || "—"}
                      </div>
                    ))}
                  </div>
                  <div className="box pad stack">
                    <h2>Account</h2>
                    <button onClick={() => go("Backup & restore")}>
                      Backup & restore
                    </button>
                    <a href="/reset-password">Reset password</a>
                    <PushNotifications />
                    <button disabled={busy} onClick={logout}>
                      Sign out
                    </button>
                  </div>
                </div>
              ) : (
                <section className="box">
                  <div className="row spread wrap" style={{gap:12,marginBottom:12}}>
                    <label className="row search" style={{maxWidth:420,flex:1}}>
                      <I name="search" />
                      <input
                        aria-label="Search"
                        type="search"
                        value={query}
                        placeholder={tx ? "Search entries" : "Search name or phone"}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="tabs flex">
                    {filters.map((f) => (
                      <button
                        key={f}
                        className={active === f ? "on" : ""}
                        onClick={() => setTab(f)}
                      >
                        {tx && !p && f === "All entries"
                          ? "All transactions"
                          : f}
                      </button>
                    ))}
                    <span className="push" />
                    {!tx && (
                      <select
                        aria-label="Sort"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                      >
                        {[
                          reminders ? "Due date" : "Recent",
                          "Name A–Z",
                          "Highest amount",
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  {tx ? (
                    <>
                      <TransactionFilters
                        party={p}
                        data={data}
                        contacts={contacts}
                        filters={criteria}
                        setFilters={setCriteria}
                        reset={resetEntries}
                      />
                      <TransactionList
                        rows={rows}
                        party={p}
                        version={version}
                        open={openLedger}
                        highlight={highlight}
                        edit={transaction}
                        busy={busy}
                        format={format}
                        remove={(t) => {
                          if (confirm("Delete this transaction?"))
                            save({
                              action: "deleteEntry",
                              id: t.id,
                              partyId: p.id,
                            });
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <div
                        className={"line head " + (partyList ? "party" : "")}
                      >
                        <div>Party name</div>
                        {partyList ? (
                          <>
                            <div className="right">Given (you gave)</div>
                            <div className="right">Received (you got)</div>
                          </>
                        ) : (
                          <div>Due date</div>
                        )}
                        <div className="right">Balance</div>
                        <div className="status">Status</div>
                      </div>
                      {rows.map(({ x, i, n, d, given, received }) => (
                        <button
                          key={x.id}
                          className={"line" + (partyList ? " party" : "")}
                          onClick={() => openLedger(x)}
                        >
                          <div className="row">
                            {avatar(x.name, i)}
                            <div>
                              <b>{x.name}</b>
                              <small>
                                {x.kind} · {x.phone || "No phone"}
                              </small>
                              {partyList && (
                                <small>
                                  {d
                                    ? "Last transaction " + format(d)
                                    : "No transactions yet"}
                                  {openingBalance(x) !== 0 &&
                                    " · Opening " +
                                      money(Math.abs(openingBalance(x))) +
                                      (openingBalance(x) > 0
                                        ? " to receive"
                                        : " to pay")}
                                </small>
                              )}
                              {reminders && openingBalance(x) !== 0 && (
                                <small>
                                  Opening balance{" "}
                                  {money(Math.abs(openingBalance(x)))}{" "}
                                  {openingBalance(x) > 0
                                    ? "to receive"
                                    : "to pay"}
                                </small>
                              )}
                            </div>
                          </div>
                          {partyList ? (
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
                          ) : (
                            <div className="muted">{format(d)}</div>
                          )}
                          <div className="right">
                            <b>{money(Math.abs(n))}</b>
                          </div>
                          <div className="status">
                            <span className={"badge " + tone(n)}>
                              {status(n)}
                            </span>
                          </div>
                          <I name="chevronRight" />
                        </button>
                      ))}
                    </>
                  )}
                  {!rows.length && (
                    <div className="empty">
                      <I name="book" />
                      <h3>
                        {query ||
                        (tx && (Object.keys(criteria).length || applied.type))
                          ? "No matching records"
                          : tx
                            ? "No entries yet"
                            : reminders
                              ? "No payments in this view"
                              : "No parties in this view"}
                      </h3>
                      <p>
                        {query ||
                        (tx && (Object.keys(criteria).length || applied.type))
                          ? "Try clearing filters or changing your search."
                          : p
                            ? "Select Given or Received to record an entry."
                            : tx
                              ? data.length
                                ? "Transactions are added from inside a party under Parties."
                                : "Add a customer or supplier under Parties to begin."
                              : !data.length
                                ? "Add a customer or supplier under Parties to begin."
                                : "Try another filter."}
                      </p>
                    </div>
                  )}
                  {!!rows.length && (
                    <div className="foot muted">
                      {tx
                        ? rows.length +
                          (rows.length === 1 ? " entry" : " entries")
                        : partyCount(rows.length)}
                      {report &&
                        !p &&
                        " · Net " + money(rows.reduce((a, x) => a + x.n, 0))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
          {modal && (
            <dialog
              ref={dialog}
              className={modal.mode === "transaction" ? "entry-dialog" : ""}
              aria-label="Ledger editor"
              onCancel={(e) => {
                e.preventDefault();
                closeDialog();
              }}
            >
              <div className="row spread" style={{ marginBottom: 18 }}>
                <h2>
                  {modal.id ? "Edit" : "Add"}{" "}
                  {modal.mode === "party"
                    ? "party"
                    : modal.type + " transaction"}
                </h2>
                <button
                  disabled={busy}
                  className="bare"
                  aria-label="Close"
                  onClick={closeDialog}
                >
                  <I name="x" />
                </button>
              </div>
              <form onSubmit={submit} className="stack">
                {modal.mode === "transaction" ? (
                  <TransactionFields
                    key={modal.id || "new"}
                    party={p}
                    modal={modal}
                    setModal={setModal}
                    contacts={contacts}
                  />
                ) : (
                  <>
                    {["name", "kind", "phone", "due"].map((key, i) => {
                      const props = {
                        id: key,
                        value: modal[key],
                        onChange: (e) =>
                          setModal({ ...modal, [key]: e.target.value }),
                      };
                      return (
                        <label key={key}>
                          {["Name", "Type", "Phone", "Due date"][i]}
                          {key === "kind" ? (
                            <select {...props}>
                              {partyKinds.map((kind) => <option key={kind}>{kind}</option>)}
                            </select>
                          ) : (
                            <input
                              {...props}
                              maxLength={key === "name" ? 100 : 40}
                              required={key === "name"}
                              type={["text", "", "tel", "date"][i]}
                            />
                          )}
                        </label>
                      );
                    })}
                    <button
                      type="button"
                      className="expand-btn"
                      onClick={() => setShowDetails((s) => !s)}
                    >
                      {showDetails ? "Hide additional details" : "Show additional details"}
                    </button>
                    {showDetails && (
                      <>
                        <label>
                          Alternate Mobile
                          <input
                            id="alternate_mobile"
                            value={modal.alternate_mobile || ""}
                            onChange={(e) => setModal({ ...modal, alternate_mobile: e.target.value })}
                            maxLength={40}
                            type="tel"
                          />
                        </label>
                        <label>
                          Email Address
                          <input
                            id="email"
                            value={modal.email || ""}
                            onChange={(e) => setModal({ ...modal, email: e.target.value })}
                            maxLength={255}
                            type="email"
                          />
                        </label>
                        <label>
                          Company Name
                          <input
                            id="company_name"
                            value={modal.company_name || ""}
                            onChange={(e) => setModal({ ...modal, company_name: e.target.value })}
                            maxLength={100}
                            type="text"
                          />
                        </label>
                        <label>
                          Address
                          <input
                            id="address"
                            value={modal.address || ""}
                            onChange={(e) => setModal({ ...modal, address: e.target.value })}
                            maxLength={500}
                            type="text"
                          />
                        </label>
                        <label>
                          City
                          <input
                            id="city"
                            value={modal.city || ""}
                            onChange={(e) => setModal({ ...modal, city: e.target.value })}
                            maxLength={100}
                            type="text"
                          />
                        </label>
                        <label>
                          State
                          <input
                            id="state"
                            value={modal.state || ""}
                            onChange={(e) => setModal({ ...modal, state: e.target.value })}
                            maxLength={100}
                            type="text"
                          />
                        </label>
                        <label>
                          PIN Code
                          <input
                            id="pin_code"
                            value={modal.pin_code || ""}
                            onChange={(e) => setModal({ ...modal, pin_code: e.target.value })}
                            maxLength={10}
                            type="text"
                          />
                        </label>
                        <label>
                          GST Number
                          <input
                            id="gst_number"
                            value={modal.gst_number || ""}
                            onChange={(e) => setModal({ ...modal, gst_number: e.target.value })}
                            maxLength={20}
                            type="text"
                          />
                        </label>
                        <label>
                          Notes
                          <textarea
                            id="notes"
                            value={modal.notes || ""}
                            onChange={(e) => setModal({ ...modal, notes: e.target.value })}
                            maxLength={2000}
                            rows={3}
                          />
                        </label>
                      </>
                    )}
                    <button
                      type="button"
                      className="expand-btn"
                      onClick={() => setShowOpening((s) => !s)}
                    >
                      {showOpening ? "Hide opening balance" : modal.openingType !== "none" ? "Edit opening balance" : "Add opening balance (optional)"}
                    </button>
                    {showOpening && (
                      <>
                        <label>
                          Opening Balance Type
                          <select
                            value={modal.openingType || "none"}
                            onChange={(e) => setModal({ ...modal, openingType: e.target.value })}
                          >
                            <option value="none">No Opening Balance</option>
                            <option value="receivable">You will receive (Party owes you)</option>
                            <option value="payable">You will pay (You owe party)</option>
                          </select>
                        </label>
                        {modal.openingType && modal.openingType !== "none" && (
                          <>
                            <label>
                              Opening Amount (₹)
                              <input
                                value={modal.openingAmount || ""}
                                onChange={(e) => setModal({ ...modal, openingAmount: e.target.value })}
                                inputMode="decimal"
                                placeholder="0.00"
                                maxLength={12}
                              />
                            </label>
                            <small>Applied before all transactions. Use party notes for any date or reference.</small>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
                <div
                  className="form-actions"
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 10,
                    paddingTop: 8,
                  }}
                >
                  <button
                    className="btn ghost"
                    type="button"
                    disabled={busy}
                    onClick={closeDialog}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>
            </dialog>
          )}
        </main>
      </div>
      {!p && <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[...nav.slice(0, 4), ["More", "menu"]].map(([name, icon]) => (
          <button
            key={name}
            className={section === name ? "on" : ""}
            onClick={() => {
              if (name === "More") setMenu(true);
              else go(name);
            }}
            aria-label={name}
            aria-current={section === name ? "page" : undefined}
          >
            <I name={icon} />
            <span>{name}</span>
          </button>
        ))}
      </nav>}
    </>
  );
}
