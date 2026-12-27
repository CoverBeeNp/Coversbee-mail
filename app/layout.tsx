import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Kept in the repo, so a build never depends on reaching Google Fonts.
const manrope = localFont({
  src: "./fonts/Manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
});

export const metadata: Metadata = {
  title: { template: "%s · Coversbee Data", default: "Coversbee Data" },
  description: "CoversBee staff order and finance tool",
};

// Deliberately minimal: the staff nav bar, Zoho-connection banner, and
// log-out control live in app/(staff)/layout.tsx instead, so pages outside
// that group — /login and the customer-facing /unsubscribe — don't show
// internal staff navigation to someone who isn't logged in (or isn't staff
// at all, in /unsubscribe's case).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-paper text-ink">{children}</body>
    </html>
  );
}
