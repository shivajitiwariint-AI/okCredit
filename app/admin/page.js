"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppIcon as I } from "../components/AppIcons";
import { Brand } from "../components/KhataDesign";
import { money, status } from "../../lib/finance";
import AccountDashboard from "./AccountDashboard";
import AccessManagement from "./AccessManagement";

async function api(url, method = "GET", body) {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || "Request failed");
  return result;
}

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

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState("dashboard");
  const [accessTab, setAccessTab] = useState("All Users");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: "name", dir: "asc" });
  const [dashboardAccount, setDashboardAccount] = useState(null);
  const [dashboardParty, setDashboardParty] = useState(null);
  const [partyCache, setPartyCache] = useState({});
  const [expanded, setExpanded] = useState("");
  const [modal, setModal] = useState(null);
  const [manageAccess, setManageAccess] = useState(null);
  const [accessMessage, setAccessMessage] = useState("");
  const [accessDays, setAccessDays] = useState("30");
  const [pendingAccess, setPendingAccess] = useState(0);
  const [expiringSoon, setExpiringSoon] = useState(0);
  const pendingAccessRef = useRef(0);
  const expiringRef = useRef(0);
  const dialog = useRef(null);
  const accessDialog = useRef(null);

  async function load() {
    try {
      const result = await api("/api/admin");
      setData(result);
      setReady(true);
    } catch (e) {
      if (e.message === "Login required") {
        router.replace("/login");
        return;
      }
      if (e.message.includes("Superadmin")) {
        router.replace("/");
        return;
      }
      setError(e.message);
      setReady(true);
    }
  }

  useEffect(() => {
    api("/api/auth")
      .then((result) => {
        if (!result.authenticated || !result.user) {
          router.replace("/login");
          return;
        }
        if (result.user.role !== "superadmin") {
          router.replace("/");
          return;
        }
        setUser(result.user);
        load();
      })
      .catch(() => router.replace("/login"));
  }, []);

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const result = await api("/api/admin/access");
        const count = (result.requests || []).filter(
          (r) => r.status === "PENDING",
        ).length;
        const soon = (result.users || []).filter((u) =>
          u.status !== "SUSPENDED" && u.status !== "EXPIRED" && u.remainingMs != null && u.remainingMs > 0 && u.remainingMs <= 7 * 86400000
        ).length;
        if (!active) return;
        if (count > pendingAccessRef.current && pendingAccessRef.current !== 0) {
          setNotice(count - pendingAccessRef.current + " new access request(s)");
        } else if (soon > expiringRef.current && expiringRef.current !== 0) {
          setNotice(soon - expiringRef.current + " more account(s) expiring within 7 days");
        }
        pendingAccessRef.current = count;
        expiringRef.current = soon;
        setPendingAccess(count);
        setExpiringSoon(soon);
      } catch {}
    }
    check();
    const id = setInterval(check, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (modal && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [modal]);
  useEffect(() => {
    if (manageAccess && accessDialog.current && !accessDialog.current.open) accessDialog.current.showModal();
  }, [manageAccess]);

  function closeModal() {
    if (busy) return;
    setModal(null);
    setError("");
  }

  function openAdd() {
    setError("");
    setModal({
      mode: "user",
      id: null,
      full_name: "",
      business_name: "",
      email: "",
      mobile: "",
      password: "",
      confirm: "",
    });
  }

  function openEdit(account) {
    if (!account) return;
    setError("");
    setModal({
      mode: "user",
      id: account.id,
      full_name: account.full_name || "",
      business_name: account.business_name || "",
      email: account.email || "",
      mobile: account.mobile || "",
    });
  }

  function openReset(account) {
    setError("");
    setModal({
      mode: "password",
      id: account.id,
      name: account.full_name,
      newPassword: "",
      confirm: "",
    });
  }

  function openOwnPassword() {
    setError("");
    setModal({ mode: "change", current: "", newPassword: "", confirm: "" });
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || !modal) return;
    setError("");

    if (modal.mode === "user") {
      const fields = {
        full_name: modal.full_name.trim(),
        business_name: modal.business_name.trim(),
        email: modal.email.trim(),
        mobile: modal.mobile.trim(),
      };
      if (!fields.full_name) return setError("Full name is required");
      if (!fields.email) return setError("Valid email is required");
      if (!fields.mobile) return setError("Valid mobile number is required");
      if (!modal.id) {
        if (modal.password.length < 8)
          return setError("Password must be at least 8 characters");
        if (modal.password !== modal.confirm)
          return setError("Passwords do not match");
      }
      setBusy(true);
      try {
        if (modal.id) {
          const result = await api("/api/admin", "POST", {
            action: "updateUser",
            userId: modal.id,
            ...fields,
          });
          if (modal.id === user.id)
            setUser((current) => ({
              ...current,
              full_name: result.user.full_name,
              business_name: result.user.business_name,
              email: result.user.email,
              mobile: result.user.mobile,
            }));
          setNotice("User updated");
        } else {
          await api("/api/admin", "POST", {
            action: "createUser",
            ...fields,
            password: modal.password,
          });
          setNotice("User created");
        }
        setModal(null);
        await load();
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (modal.mode === "password") {
      if (modal.newPassword.length < 8)
        return setError("Password must be at least 8 characters");
      if (modal.newPassword !== modal.confirm)
        return setError("Passwords do not match");
      setBusy(true);
      try {
        await api("/api/admin", "POST", {
          action: "resetPassword",
          userId: modal.id,
          newPassword: modal.newPassword,
        });
        setModal(null);
        setNotice("Password updated");
        await load();
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (modal.mode === "change") {
      if (!modal.current) return setError("Current password is required");
      if (modal.newPassword.length < 8)
        return setError("New password must be at least 8 characters");
      if (modal.newPassword !== modal.confirm)
        return setError("Passwords do not match");
      setBusy(true);
      try {
        await api("/api/auth", "PUT", {
          action: "change_password",
          current_password: modal.current,
          new_password: modal.newPassword,
        });
        setModal(null);
        setNotice("Password changed");
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
    }
  }

  async function removeUser(account) {
    if (busy) return;
    const message =
      "Delete " +
      account.full_name +
      "?" +
      (account.party_count
        ? " This also removes " +
          account.party_count +
          (account.party_count === 1 ? " party" : " parties") +
          " and " +
          account.transaction_count +
          (account.transaction_count === 1
            ? " transaction"
            : " transactions") +
          "."
        : "") +
      " This cannot be undone.";
    if (!confirm(message)) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/admin", "POST", {
        action: "deleteUser",
        userId: account.id,
      });
      if (expanded === account.id) setExpanded("");
      setPartyCache((current) => {
        const next = { ...current };
        delete next[account.id];
        return next;
      });
      setNotice("User deleted");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleParties(account) {
    if (expanded === account.id) {
      setExpanded("");
      return;
    }
    setExpanded(account.id);
    if (partyCache[account.id]) return;
    setPartyCache((current) => ({
      ...current,
      [account.id]: { loading: true, parties: [] },
    }));
    try {
      const result = await api(
        "/api/admin?userId=" + encodeURIComponent(account.id),
      );
      setPartyCache((current) => ({
        ...current,
        [account.id]: { loading: false, parties: result.parties },
      }));
    } catch (err) {
      setPartyCache((current) => ({
        ...current,
        [account.id]: { loading: false, parties: [], error: err.message },
      }));
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await api("/api/auth", "DELETE");
      router.replace("/login");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <div className="empty">Opening admin dashboard…</div>;
// Find the superadmin account from the dashboard data

  // Find the superadmin account from the dashboard data
  const superadminUser = data?.users?.find((u) => u.role === "superadmin");
  const superadminId = superadminUser?.id;
  const accounts = (data?.users || []).filter(
    (account) => account.role !== "superadmin",
  );
  const needle = query.trim().toLowerCase();
  const visibleAccounts = accounts
    .filter(
      (account) =>
        !needle ||
        [
          account.full_name,
          account.business_name,
          account.email,
          account.mobile,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(needle),
    )
    .sort((a, b) => {
      const dir = sort.dir === "asc" ? 1 : -1;
      const value = (account) => {
        switch (sort.key) {
          case "parties":
            return Number(account.party_count || 0);
          case "transactions":
            return Number(account.transaction_count || 0);
          case "balance":
            return Number(account.receivable || 0) - Number(account.payable || 0);
          case "name":
          default:
            return String(account.full_name || "").toLowerCase();
        }
      };
      const av = value(a);
      const bv = value(b);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return String(a.full_name || "")
        .toLowerCase()
        .localeCompare(String(b.full_name || "").toLowerCase());
    });
  function toggleSort(key) {
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );
  }
  const sortMark = (key) =>
    sort.key === key ? (sort.dir === "asc" ? " ↑" : " ↓") : "";

  // Render full dashboard with all accounts list

  const summary = [
    [
      "Total users",
      data?.users?.length ?? 0,
      "users",
      (data?.users?.length ?? 0) === 1
        ? "1 registered account"
        : (data?.users?.length ?? 0) + " registered accounts",
      "",
    ],
    [
      "Parties",
      data?.stats?.parties ?? 0,
      "book",
      (data?.stats?.parties ?? 0) === 1
        ? "1 party"
        : (data?.stats?.parties ?? 0) + " parties",
      "green",
    ],
    [
      "To receive",
      money(data?.stats?.receivable ?? 0),
      "arrowDownLeft",
      (data?.stats?.receivable_parties ?? 0) === 1
        ? "1 party"
        : (data?.stats?.receivable_parties ?? 0) + " parties",
      "green",
    ],
    [
      "To pay",
      money(data?.stats?.payable ?? 0),
      "arrowUpRight",
      (data?.stats?.payable_parties ?? 0) === 1
        ? "1 party"
        : (data?.stats?.payable_parties ?? 0) + " parties",
      "red",
    ],
  ];
  const selfAccount = accounts.find((account) => account.id === user.id) || user;
  function openPartyDashboard(account, party) {
    setDashboardAccount(account);
    setDashboardParty(party);
  }
  const modalTitle = !modal
    ? ""
    : modal.mode === "user"
      ? modal.id
        ? "Edit user"
        : "Add user"
      : modal.mode === "password"
        ? "Reset password"
        : "Change password";
  const modalSubmit = !modal
    ? ""
    : modal.mode === "user"
      ? modal.id
        ? "Save changes"
        : "Create user"
      : modal.mode === "password"
        ? "Update password"
        : "Change password";
  const bind = (key) => ({
    id:
      key === "full_name"
        ? "admin-full-name"
        : key === "business_name"
          ? "admin-business"
          : key === "email"
            ? "admin-email"
            : key === "mobile"
              ? "admin-mobile"
              : key === "password"
                ? "admin-password"
                : key === "confirm"
                  ? "admin-confirm"
                  : key === "newPassword"
                    ? "admin-new-password"
                    : key === "current"
                      ? "admin-current-password"
                      : key,
    value: modal[key] || "",
    onChange: (e) => setModal({ ...modal, [key]: e.target.value }),
  });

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
        <div className="cap">Superadmin</div>
        <button className={view==="dashboard"?"on":""} onClick={() => { setView("dashboard"); setDashboardAccount(null); setDashboardParty(null); setMenu(false); window.scrollTo({top:0,behavior:"smooth"}); }}>
          <I name="dashboard" />
          Dashboard
        </button>
        <button className={view==="users"?"on":""} onClick={() => { setView("users"); setMenu(false); window.scrollTo({top:0,behavior:"smooth"}); }}>
          <I name="users" />
          User Management
        </button>
        <div className="push" />
        <div className="aside-account">
          <div className="cap">Account</div>
          <button
            disabled={busy}
            onClick={() => {
              setMenu(false);
              openOwnPassword();
            }}
          >
            <I name="key" />
            Change password
          </button>
          <button disabled={busy} onClick={logout}>
            <I name="logout" />
            Sign out
          </button>
        </div>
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
          <div className="admin-heading">
            <b>Superadmin</b>
            <small>{view === "users" ? "User Management" : "Dashboard"}</small>
          </div>
          <span className="push" />
          {pendingAccess > 0 && (
            <span className="badge admin-role super" title="Pending access requests" style={{cursor:"pointer"}} onClick={() => { setAccessTab("Access Requests"); setView("users"); }}>
              {pendingAccess} pending request{pendingAccess>1?"s":""}
            </span>
          )}
          {expiringSoon > 0 && (
            <span className="badge" title="Accounts expiring within 7 days" style={{cursor:"pointer",background:"#fff8db",color:"#b7791f"}} onClick={() => { setAccessTab("Expiring Soon"); setView("users"); }}>
              {expiringSoon} expiring soon
            </span>
          )}
          <span className="row muted hide">
            <I name="dashboard" />
            Admin dashboard
          </span>
          <button
            className="bare"
            aria-label="Change my password"
            onClick={openOwnPassword}
          >
            <I name="key" />
          </button>
          <button
            className="bare"
            aria-label="Profile"
            onClick={() => openEdit(selfAccount)}
          >
            {avatar(user.full_name)}
            <span className="hide clip" style={{ textAlign: "left" }}>
              {user.full_name}
              <small>Superadmin</small>
            </span>
          </button>
        </header>
        <main>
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
            <div className="empty">Loading dashboard…</div>
          ) : !data ? (
            <div className="empty">Dashboard unavailable</div>
          ) : dashboardAccount ? (
              <AccountDashboard
                key={dashboardAccount.id + ":" + (dashboardParty?.id || "all")}
                account={dashboardAccount}
                initialPartyId={dashboardParty?.id || null}
                onBack={() => {
                  setDashboardAccount(null);
                  setDashboardParty(null);
                }}
              />
            ) : view === "users" ? (
              <AccessManagement currentUserId={user.id} initialTab={accessTab} />
            ) : (
              <>
                <div className="row spread title">
                <div>
                  <h1>Admin dashboard</h1>
                  <p>
                    Overview of every account, party and balance. Superadmin
                    access only.
                  </p>
                </div>
                <span className="badge admin-role super">Superadmin</span>
              </div>
              <div className="stats admin-stats">
                {summary.map(([title, value, icon, sub, symbol], index) => (
                  <div className="card box" key={title}>
                    <div className="row">
                      <span className={"symbol " + symbol}>
                        <I name={icon} />
                      </span>
                      {title}
                    </div>
                    <strong>{value}</strong>
                    <small>{sub}</small>
                  </div>
                ))}
              </div>
              <section className="box">
                <div className="admin-toolbar">
                  <div>
                    <h2>Manage users &amp; parties</h2>
                    <p>Search accounts, review party ledgers and reset passwords.</p>
                  </div>
                  <div className="admin-toolbar-actions">
                    <label className="admin-search">
                      <I name="search" />
                      <input
                        aria-label="Search users"
                        type="search"
                        value={query}
                        placeholder="Search name, email or mobile"
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={openAdd}
                    >
                      <I name="plus" />
                      Add user
                    </button>
                  </div>
                </div>
                {visibleAccounts.length ? (
                  <>
                    <div className="admin-list-head">
                      <button type="button" className="admin-sort" onClick={() => toggleSort("name")}>
                        Account{sortMark("name")}
                      </button>
                      <div className="admin-list-head-meta">
                        <button type="button" className="admin-sort" onClick={() => toggleSort("parties")}>
                          Parties{sortMark("parties")}
                        </button>
                        <button type="button" className="admin-sort" onClick={() => toggleSort("transactions")}>
                          Transactions{sortMark("transactions")}
                        </button>
                        <button type="button" className="admin-sort right" onClick={() => toggleSort("balance")}>
                          Balance{sortMark("balance")}
                        </button>
                      </div>
                      <span className="right">Actions</span>
                    </div>
                    {visibleAccounts.map((account, index) => {
                    const parties = partyCache[account.id];
                    const open = expanded === account.id;
                    return (
                      <div className="admin-user-wrap" key={account.id}>
                        <div className="admin-user">
                          <div className="admin-user-main">
                            {avatar(account.full_name, index)}
                            <div className="admin-user-info">
                              <b className="clip">
                                {account.full_name}
                                {account.id === user.id && (
                                  <span className="admin-you">You</span>
                                )}
                                <span
                                  className={
                                    "admin-role" +
                                    (account.role === "superadmin"
                                      ? " super"
                                      : "")
                                  }
                                >
                                  {account.role === "superadmin"
                                    ? "Superadmin"
                                    : "User"}
                                </span>
                              </b>
                              <small className="clip">
                                {account.business_name || "No business name"}
                              </small>
                              <small className="clip">
                                {account.email} · {account.mobile}
                              </small>
                              <small>Joined {formatDate(account.created_at)}</small>
                            </div>
                          </div>
                          <div className="admin-user-meta">
                            <div>
                              <small>Parties</small>
                              <b>{account.party_count}</b>
                            </div>
                            <div>
                              <small>Transactions</small>
                              <b>{account.transaction_count}</b>
                            </div>
                            <div className="right">
                              <small>Balance</small>
                              {account.receivable > 0 && (
                                <b className="admin-recv">
                                  To receive {money(account.receivable)}
                                </b>
                              )}
                              {account.payable > 0 && (
                                <b className="admin-pay">
                                  To pay {money(account.payable)}
                                </b>
                              )}
                              {!account.receivable && !account.payable && (
                                <b>Settled</b>
                              )}
                            </div>
                          </div>
                          <div className="admin-user-actions">
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label="Manage Access"
                              data-tooltip="Manage Access"
                              title="Manage Access"
                              onClick={() => {
                                setManageAccess(account);
                                setAccessMessage("");
                              }}
                            >
                              <I name="shield" />
                            </button>
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label="Dashboard"
                              data-tooltip="Dashboard"
                              onClick={() => openPartyDashboard(account, null)}
                            >
                              <I name="dashboard" />
                            </button>
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label={open ? "Hide parties" : "Parties"}
                              aria-expanded={open}
                              data-tooltip={open ? "Hide parties" : "Parties"}
                              onClick={() => toggleParties(account)}
                            >
                              <I name={open ? "chevronDown" : "chevronRight"} />
                            </button>
                            {account.id === user.id ? (
                              <>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Edit"
                                  data-tooltip="Edit account"
                                  onClick={() => openEdit(account)}
                                  disabled={busy}
                                >
                                  <I name="edit" />
                                </button>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Change password"
                                  data-tooltip="Change password"
                                  onClick={openOwnPassword}
                                  disabled={busy}
                                >
                                  <I name="key" />
                                </button>
                              </>
                            ) : account.role === "superadmin" ? (
                              <span className="muted small">Superadmin</span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Edit"
                                  data-tooltip="Edit account"
                                  onClick={() => openEdit(account)}
                                  disabled={busy}
                                >
                                  <I name="edit" />
                                </button>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Reset password"
                                  data-tooltip="Reset password"
                                  onClick={() => openReset(account)}
                                  disabled={busy}
                                >
                                  <I name="key" />
                                </button>
                                <button
                                  type="button"
                                  className="admin-icon-btn danger"
                                  aria-label="Delete"
                                  data-tooltip="Delete account"
                                  onClick={() => removeUser(account)}
                                  disabled={busy}
                                >
                                  <I name="trash" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {open && (
                          <div className="admin-parties">
                            {!parties || parties.loading ? (
                              <p className="muted">Loading parties…</p>
                            ) : parties.error ? (
                              <p className="error" role="alert">
                                {parties.error}
                              </p>
                            ) : !parties.parties.length ? (
                              <p className="muted">
                                No parties in this account.
                              </p>
                            ) : (
                              parties.parties.map((party) => (
                                <div className="admin-party" key={party.id}>
                                  <div>
                                    <b className="clip">{party.name}</b>
                                    <small>
                                      {party.kind} · {party.phone || "No phone"}
                                      {party.due
                                        ? " · Due " + formatDate(party.due)
                                        : ""}
                                    </small>
                                  </div>
                                  <div className="admin-party-balance">
                                    <b
                                      className={
                                        party.balance > 0
                                          ? "admin-recv"
                                          : party.balance < 0
                                            ? "admin-pay"
                                            : ""
                                      }
                                    >
                                      {money(Math.abs(party.balance))}
                                    </b>
                                    <small>{status(party.balance)}</small>
                                  </div>
                                  <div className="admin-party-count">
                                    <small>
                                      {party.tx_count}{" "}
                                      {party.tx_count === 1
                                        ? "entry"
                                        : "entries"}
                                    </small>
                                  </div>
                                  <div className="admin-party-actions">
                                    <button
                                      type="button"
                                      className="admin-icon-btn"
                                      aria-label="Dashboard"
                                      data-tooltip="Open party dashboard"
                                      title={"Open " + party.name + " dashboard"}
                                      onClick={() =>
                                        openPartyDashboard(account, party)
                                      }
                                    >
                                      <I name="dashboard" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                    })}
                  </>
                ) : (
                  <div className="empty">
                    <I name="users" />
                    <h3>No matching accounts</h3>
                    <p>Try another search.</p>
                  </div>
                )}
                <div className="foot muted">
                  Showing {visibleAccounts.length} of {accounts.length} accounts
                </div>
              </section>
            </>
          )}
        </main>
      </div>
      {manageAccess && (
        <dialog ref={accessDialog} className="admin-dialog" aria-label="Manage access" onCancel={(e) => { e.preventDefault(); try{accessDialog.current?.close();}catch{} setManageAccess(null); }}>
          <div className="row spread" style={{ marginBottom: 18 }}>
            <h2>Manage Access</h2>
            <button disabled={busy} className="bare" aria-label="Close" onClick={() => { try{accessDialog.current?.close();}catch{} setManageAccess(null); }}>
              <I name="x" />
            </button>
          </div>
          {accessMessage && <p role="alert" className="error">{accessMessage}</p>}
          <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setAccessMessage(""); try { await api("/api/admin/access", "POST", { action: "grant", userId: manageAccess.id, days: Number(accessDays) }); setAccessMessage("Access granted"); setManageAccess(null); await load(); } catch (err) { setAccessMessage(err.message); } finally { setBusy(false); } }} className="stack">
            <label>User name
              <input value={manageAccess.full_name} readOnly />
            </label>
            <label>Business name
              <input value={manageAccess.business_name || ""} readOnly />
            </label>
            <label>Email
              <input value={manageAccess.email} readOnly />
            </label>
            <label>Mobile
              <input value={manageAccess.mobile} readOnly />
            </label>
            <div className="admin-form-grid">
              <label>Access duration (days)
                <select value={accessDays} onChange={(e) => setAccessDays(e.target.value)}>
                  <option value="7">7 Days</option>
                  <option value="15">15 Days</option>
                  <option value="30">30 Days</option>
                  <option value="60">60 Days</option>
                  <option value="90">90 Days</option>
                  <option value="180">180 Days</option>
                  <option value="365">365 Days</option>
                  <option value="5">Custom (5)</option>
                </select>
              </label>
              <label>Reason
                <input value={manageAccess.reason || ""} onChange={(e) => setManageAccess({ ...manageAccess, reason: e.target.value })} placeholder="Reason" />
              </label>
            </div>
            <div className="form-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => { try{accessDialog.current?.close();}catch{} setManageAccess(null); }}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? "Saving..." : "Grant/Extend Access"}</button>
            </div>
          </form>
        </dialog>
      )}
      {modal && (
        <dialog
          ref={dialog}
          className="admin-dialog"
          aria-label="Account editor"
          onCancel={(e) => {
            e.preventDefault();
            closeModal();
          }}
        >
          <div className="row spread" style={{ marginBottom: 18 }}>
            <h2>{modalTitle}</h2>
            <button
              disabled={busy}
              className="bare"
              aria-label="Close"
              onClick={closeModal}
            >
              <I name="x" />
            </button>
          </div>
          <form onSubmit={submit} className="stack">
            {modal.mode === "user" && (
              <>
                <label>
                  Full name
                  <input {...bind("full_name")} maxLength={100} required />
                </label>
                <label>
                  Business name
                  <input {...bind("business_name")} maxLength={100} />
                </label>
                <div className="admin-form-grid">
                  <label>
                    Email
                    <input {...bind("email")} type="email" maxLength={255} required />
                  </label>
                  <label>
                    Mobile
                    <input {...bind("mobile")} type="tel" maxLength={40} required />
                  </label>
                </div>
                {!modal.id && (
                  <div className="admin-form-grid">
                    <label>
                      Password
                      <input
                        {...bind("password")}
                        type="password"
                        minLength={8}
                        required
                        autoComplete="new-password"
                      />
                    </label>
                    <label>
                      Confirm password
                      <input
                        {...bind("confirm")}
                        type="password"
                        minLength={8}
                        required
                        autoComplete="new-password"
                      />
                    </label>
                  </div>
                )}
              </>
            )}
            {modal.mode === "password" && (
              <>
                <p className="muted">
                  Set a new password for <b>{modal.name}</b>. Their active
                  sessions will be signed out.
                </p>
                <label>
                  New password
                  <input
                    {...bind("newPassword")}
                    type="password"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    {...bind("confirm")}
                    type="password"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            {modal.mode === "change" && (
              <>
                <label>
                  Current password
                  <input
                    {...bind("current")}
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </label>
                <label>
                  New password
                  <input
                    {...bind("newPassword")}
                    type="password"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    {...bind("confirm")}
                    type="password"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                </label>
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
                onClick={closeModal}
              >
                Cancel
              </button>
              <button className="btn primary" disabled={busy}>
                {busy ? "Saving..." : modalSubmit}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
