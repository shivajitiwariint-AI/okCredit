"use client";
import { usePathname } from "next/navigation";

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/register", "/reset-password"]);

export default function SiteCreditBadge() {
  const pathname = usePathname();
  // Show attribution only on public auth screens; keep inner app pages clean.
  if (!PUBLIC_AUTH_ROUTES.has(pathname)) return null;
  return (
    <a
      href="https://medhavya.com"
      target="_blank"
      rel="noopener noreferrer"
      className="product-badge credit-badge credit-glow"
      aria-label="Product of Medhavya"
    >
      <span className="credit-sheen" aria-hidden="true" />
      <span className="credit-dot" aria-hidden="true" />
      <span className="credit-label">Product of&nbsp;</span>
      <span className="credit-brand">Medhavya</span>
    </a>
  );
}
