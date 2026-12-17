import "./globals.css";
import localFont from "next/font/local";

const serif = localFont({
  src: "../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
  weight: "200 900",
  variable: "--cw-serif",
  display: "swap",
});
const sans = localFont({
  src: "../node_modules/@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2",
  weight: "200 900",
  variable: "--cw-sans",
  display: "swap",
});
import AuthProvider from "@/components/AuthProvider";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "Chalkwise — calm, simple help for professors",
  description:
    "Design assignments, create rubrics and review assessments in one private faculty workspace.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <a href="#main" className="skip-link no-print">
          Skip to main content
        </a>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
