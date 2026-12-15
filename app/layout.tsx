import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "lenis/dist/lenis.css";
import { Providers } from "./providers";

// Self-hosted at build time by next/font, so the CSP's font-src 'self' still holds.
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://vaultscope.dev"),
  title: "OCD — A VaultScope Project",
  description:
    "OCD is a VaultScope project exploring a clearer way to discover container images, tools and the building blocks of modern applications.",
  applicationName: "VaultScope OCD",
  alternates: { canonical: "https://vaultscope.dev" },
  openGraph: {
    title: "OCD — A VaultScope Project",
    description: "A clearer place to discover what runs your stack.",
    url: "https://vaultscope.dev",
    siteName: "VaultScope",
    type: "website"
  },
  twitter: {
    card: "summary_large_image",
    title: "OCD — A VaultScope Project",
    description: "A clearer place to discover what runs your stack."
  },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
