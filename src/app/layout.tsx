import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Everyday Shopping Study", template: "%s · Everyday Shopping Study" },
  description: "A 10–12 minute online research study about choosing products with the help of a shopping assistant.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f6f4ef" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers(); // render dynamically so the per-request CSP nonce applies
  return (
    <html lang="en-GB">
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
