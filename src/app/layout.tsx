import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#161616",
};

export const metadata: Metadata = {
  title: "FlashNow Business — Store, Rider & Dispatch Control Center",
  description:
    "Unified retail store portal, mobile-first rider delivery app, and zero-deploy dynamic dispatch control center for FlashNow quick-commerce fashion.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FlashNow",
  },
  icons: {
    icon: "/flashnow-logo.png",
    apple: "/flashnow-logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body className="font-sans min-h-screen antialiased selection:bg-[#F01E44] selection:text-white">
        {children}
      </body>
    </html>
  );
}
