import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import styles from "./layout.module.css";
import ViewportSync from "@/components/viewport-sync";
import { MiniPlayerProvider } from "@/components/mini-player";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://beam-app-supabase.vercel.app"), // update to your prod domain
  title: "Beam",
  description: "Share and watch videos together.",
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
        <MiniPlayerProvider>
          <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#09090b" }} />}>
            {children}
          </Suspense>
        </MiniPlayerProvider>
      </body>
    </html>
  );
}