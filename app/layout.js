import "./globals.css";
import "./workflow.css";
import "./access.css";
import PwaProvider from "./components/PwaClient";
import SiteCreditBadge from "./components/SiteCreditBadge";
export const metadata = {
  title: "Digital Khata",
  description:
    "Manage customers, suppliers, payments, receipts and outstanding balances from one application.",
  applicationName: "Digital Khata",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Digital Khata",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon-180x180.png", sizes: "180x180", type: "image/png" }],
    shortcut: [{ url: "/favicon-32x32.png", type: "image/png" }],
  },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#5743DF",
};
export default function Layout({ children }) {
  return (
    <html lang="en-IN">
      <body>
        <PwaProvider>{children}</PwaProvider>
        <SiteCreditBadge />
      </body>
    </html>
  );
}
