import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import { BRAND } from "@/config/brand";
import { AuthProvider } from "@/lib/auth-context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#f6f2ea",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — Verified Skilled Professionals, Booked Directly`,
    template: `%s | ${BRAND.name}`,
  },
  description:
    "Connect with verified local tradespeople and skilled professionals through location-aware discovery, structured booking workflows, live route tracking, and accountable governance.",
  openGraph: {
    title: `${BRAND.name} — Verified Skilled Professionals`,
    description:
      "A trustworthy workforce service marketplace built for real customers, skilled independent professionals, and transparent operations.",
    type: "website",
    siteName: BRAND.name,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[var(--bg-canvas)] font-sans text-[var(--ink-primary)] antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--accent)]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
