import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

import { Providers } from "../components/providers";

import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  metadataBase: new URL("https://studio.riffwave.top"),
  title: "RiffWave Studio · 即浪工坊 — 无限画布 AI 视觉工作台",
  description:
    "面向创作者的无限画布 AI 视觉工作台。Riff on ideas. Create in flow. 灵感即兴，画布无界。",
  icons: {
    icon: "/favicon.svg",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "RiffWave Studio · 即浪工坊",
    description:
      "面向创作者的无限画布 AI 视觉工作台。Riff on ideas. Create in flow.",
    url: "https://studio.riffwave.top",
    siteName: "RiffWave Studio",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "RiffWave Studio · 即浪工坊",
    description:
      "面向创作者的无限画布 AI 视觉工作台。Riff on ideas. Create in flow.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn(geist.variable, "scroll-smooth")} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <Providers>{children}</Providers>
        <Script
          src="https://app.lemonsqueezy.com/js/lemon.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
