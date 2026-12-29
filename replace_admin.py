#!/usr/bin/env python3
with open('E:/Demo Website/ok-credit-nextjs/app/admin/page.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find and replace lines 339-352 (0-indexed 338-351)
# We need to replace the block from "if (!user) return" through the summary/bind sections

# Let's find the exact range to replace
start_line = None
end_line = None
for i, line in enumerate(lines):
    if 'if (!user) return' in line and start_line is None:
        start_line = i
    if start_line is not None and 'const bind' in line and end_line is None:
        # Check if this is the right "const bind" (the one after summary)
        for j in range(i-20, i):
            if 'const summary' in lines[j]:
                end_line = i
                break
        if end_line:
            break

print(f"Start line: {start_line+1}, End line: {end_line+1}")
if start_line is not None and end_line is not None:
    # Replace lines start_line to end_line (inclusive) - 0-indexed
    # So we use lines[:start_line] + [new_content] + lines[end_line+1:]
    new_content = """  // Find the superadmin account from the dashboard data
  const superadminUser = data?.users?.find((u) => u.role === "superadmin");
  const superadminId = superadminUser?.id;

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
        <button className="on">
          <I name="dashboard" />
          Dashboard
        </button>
        <div className="push" />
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
          <div className="admin-heading">
            <b>Superadmin</b>
            <small>Dashboard</small>
          </div>
          <span className="push" />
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
            <div className="empty">Loading dashboard...</div>
          ) : !data ? (
            <div className="empty">Dashboard unavailable</div>
          ) : dashboardAccount === null && data?.users?.length > 0 ? (
            // Show individual account dashboard for the superadmin's own account
            <AccountDashboard
              account={{
                id: superadminId,
                full_name: data?.users?.[0]?.full_name || "Superadmin",
                business_name: null,
                email: data?.users?.[0]?.email || "",
                mobile: data?.users?.[0]?.mobile || "",
                role: "superadmin",
              }}
              onBack={() => setDashboardAccount(null)}
            />
          ) : dashboardAccount ? (
            <AccountDashboard
              account={{...dashboardAccount}}
              onBack={() => setDashboardAccount(null)}
            />
          ) : (
            <div>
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
                  visibleAccounts.map((account, index) => {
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
                              onClick={() => toggleParties(account)}
                              aria-expanded={open}
                            >
                              <I name={open ? "chevronDown" : "chevronRight"} />
                              {open ? "Hide parties" : "Parties"}
                            </button>
                            {account.id === user.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(account)}
                                  disabled={busy}
                                >
                                  <I name="edit" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={openReset(account)}
                                  disabled={busy}
                                >
                                  <I name="key" />
                                  Reset password
                                </button>
                                <button
                                  type="button"
                                  className="danger"
                                  onClick={() => removeUser(account)}
                                  disabled={busy}
                                >
                                  <I name="trash" />
                                  Delete
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(account)}
                                  disabled={busy}
                                >
                                  <I name="edit" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openReset(account)}
                                  disabled={busy}
                                >
                                  <I name="key" />
                                  Reset password
                                </button>
                                <button
                                  type="button"
                                  className="danger"
                                  onClick={() => removeUser(account)}
                                  disabled={busy}
                                >
                                  <I name="trash" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {open && (
                          <div className="admin-parties">
                            {!parties || parties.loading ? (
                              <p className="muted">Loading parties...</p>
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
                                </div>
                              )))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="empty">
                    <I name="users" />
                    <h3>No matching accounts</h3>
                    <p>Try another search.</p>
                  </div>
                )}
                <div className="foot-muted">
                  Showing {visibleAccounts.length} of {accounts.length} accounts
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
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
  );"""

    # Replace lines start_line to end_line (inclusive) - 0-indexed
    # lines[:start_line] keeps everything before the match
    # lines[end_line+1:] keeps everything after the match (end_line is inclusive, so +1 skips it)
    new_lines = lines[:start_line] + [new_content] + lines[end_line+1:]
    
    with open('E:/Demo Website/ok-credit-nextjs/app/admin/page.js', 'w', encoding='utf-8') as f:
        f.writelines(new_lines)
    print(f"Replaced lines {start_line+1} through {end_line+1}")