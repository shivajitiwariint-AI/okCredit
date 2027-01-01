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

const EMPTY_FORM = {
  full_name: "",
  business_name: "",
  email: "",
  mobile: "",
  password: "",
  confirm_password: "",
};

export default function RegisterPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!form.full_name.trim()) throw Error("Full name is required");
      if (
        !form.email.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
      )
        throw Error("Valid email is required");
      if (
        !form.mobile.trim() ||
        !/^\+?[\d\s\-()]{7,20}$/.test(form.mobile.trim())
      )
        throw Error("Valid mobile number is required");
      if (!form.password || form.password.length < 8)
        throw Error("Password must be at least 8 characters");
      if (form.password !== form.confirm_password)
        throw Error("Passwords do not match");

      await api("/api/auth", "POST", {
        action: "register",
        full_name: form.full_name.trim(),
        business_name: form.business_name.trim() || undefined,
        email: form.email.trim().toLowerCase(),
        mobile: form.mobile.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
      });
      router.push("/");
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
        title="Create Account"
        subtitle="Set up your business ledger"
        icon="userPlus"
      />
      <form className="auth-body compact" onSubmit={handleSubmit} noValidate>
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthField
          id="reg-full-name"
          label="Full Name"
          icon="user"
          value={form.full_name}
          onChange={set("full_name")}
          autoComplete="name"
          placeholder="Enter your full name"
          autoFocus
        />
        <AuthField
          id="reg-business"
          label="Business Name (optional)"
          icon="briefcase"
          value={form.business_name}
          onChange={set("business_name")}
          autoComplete="organization"
          placeholder="Your shop or business name"
        />
        <AuthField
          id="reg-email"
          label="Email Address"
          icon="mail"
          type="email"
          value={form.email}
          onChange={set("email")}
          autoComplete="email"
          placeholder="you@example.com"
          inputMode="email"
        />
        <AuthField
          id="reg-mobile"
          label="Mobile Number"
          icon="phone"
          type="tel"
          value={form.mobile}
          onChange={set("mobile")}
          autoComplete="tel"
          placeholder="9876543210"
          inputMode="tel"
        />
        <AuthField
          id="reg-password"
          label="Password"
          icon="lock"
          type="password"
          value={form.password}
          onChange={set("password")}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          minLength={8}
          visible={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
        />
        <AuthField
          id="reg-confirm"
          label="Confirm Password"
          icon="lock"
          type="password"
          value={form.confirm_password}
          onChange={set("confirm_password")}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          minLength={8}
          visible={showConfirm}
          onToggle={() => setShowConfirm((v) => !v)}
        />
        <button className="auth-submit" type="submit" disabled={busy}>
          <Icon name="userPlus" size={18} />
          {busy ? "Creating account..." : "Create Account"}
        </button>
      </form>
      <div className="auth-footer">
        <p>
          Already have an account?{" "}
          <button
            type="button"
            className="auth-link"
            onClick={() => router.push("/login")}
          >
            Sign in
          </button>
        </p>
        <InstallAppButton />
      </div>
    </AuthShell>
  );
}
