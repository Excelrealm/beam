import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import styles from "./layout.module.css";
import ViewportSync from "@/components/viewport-sync";
import PwaRegister from "@/components/pwa-register";
import { MiniPlayerProvider } from "@/components/mini-player";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://beam-five-rho.vercel.app"),
  applicationName: "Beam",
  title: "Beam",
  description: "Share and watch videos together.",
  appleWebApp: {
    capable: true,
    title: "Beam",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090b",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} ${styles.body}`}>
        <ViewportSync />
        <PwaRegister />
        <MiniPlayerProvider>
          <Suspense
            fallback={
              <div style={{ minHeight: "100dvh", background: "#09090b" }} />
            }
          >
            {children}
          </Suspense>
        </MiniPlayerProvider>
      </body>
    </html>
  );
}