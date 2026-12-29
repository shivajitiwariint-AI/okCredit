import "./globals.css";
import "./workflow.css";
export const metadata = {
  title: "Digital Khata V1",
  description: "Local multi-user digital ledger",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
