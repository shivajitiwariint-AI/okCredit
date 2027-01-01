"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AuthShell,
  AuthHeader,
  AuthField,
  AuthAlert,
  Icon,
} from "../components/KhataDesign";
import InstallAppButton from "../components/InstallAppButton";

async function api(url, method = "POST", body) {
  const r = await fetch(url, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Request failed");
  return j;
}

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!login.trim() || !password) {
      setError("Please enter your email or mobile and password.");
      return;
    }
    setBusy(true);
    try {
      const result = await api("/api/auth", "POST", {
        action: "login",
        login: login.trim(),
        password,
      });
      router.push(result.user?.role === "superadmin" ? "/admin" : "/");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <AuthHeader
        title="Welcome back"
        subtitle="Sign in to your Digital Khata account"
      />
      <form className="auth-body" onSubmit={handleSubmit} noValidate>
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthField
          id="login-identity"
          label="Email or Mobile"
          icon="mail"
          type="text"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoComplete="username"
          placeholder="you@example.com or 9876543210"
          autoFocus
        />
        <AuthField
          id="login-password"
          label="Password"
          icon="lock"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          placeholder="Enter your password"
          visible={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
        />
        <button className="auth-submit" type="submit" disabled={busy}>
          <Icon name="login" size={18} />
          {busy ? "Signing in..." : "Sign In"}
        </button>
      </form>
      <div className="auth-footer">
        <p>
          <button
            type="button"
            className="auth-link"
            onClick={() => router.push("/reset-password")}
          >
            Forgot password?
          </button>
        </p>
        <p>
          New to Digital Khata?{" "}
          <button
            type="button"
            className="auth-link"
            onClick={() => router.push("/register")}
          >
            Create an account
          </button>
        </p>
        <InstallAppButton />
      </div>
    </AuthShell>
  );
}
