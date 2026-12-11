import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Replyora — Instagram Automation Dashboard",
    template: "%s · Replyora",
  },
  description:
    "Replyora is a private, single-owner Instagram automation dashboard built on official Meta APIs. Comment-to-DM, safe queues, and honest analytics.",
  applicationName: "Replyora",
  robots: { index: false, follow: false },
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1020",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[var(--bg)] font-sans text-[var(--fg)]">
        {children}
      </body>
    </html>
  );
}
