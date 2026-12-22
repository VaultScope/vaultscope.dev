import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Anybody, Geist, Geist_Mono } from "next/font/google";
import "lenis/dist/lenis.css";
import "./globals.css";
import { Providers } from "./providers";

// Self-hosted at build time by next/font, so the CSP's font-src 'self' still holds.
// Anybody's width axis is what lets every address fill its line.
const display = Anybody({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });
const text = Geist({ subsets: ["latin"], variable: "--font-text", display: "swap" });
const code = Geist_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap", preload: false });

const title = "One-Click Deploy: app and game server hosting | VaultScope";
const description =
  "Run open-source apps and game servers in their own container in Germany. HTTPS and a free vaultscope.dev address are included, from €2.49 a month.";

export const metadata: Metadata = {
  metadataBase: new URL("https://vaultscope.dev"),
  title,
  description,
  applicationName: "VaultScope One-Click Deploy",
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "VaultScope", locale: "en", type: "website" },
  twitter: { card: "summary_large_image", site: "@vaultscope_dev", title, description },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = { themeColor: "#0d0524" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-tone="night" className={`${display.variable} ${text.variable} ${code.variable}`} suppressHydrationWarning>
      <body>
        {/* Lets the stylesheet hold the plain address back while the block world starts. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
