import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import styles from "./layout.module.css";
import ViewportSync from "@/components/viewport-sync";
import PwaRegister from "@/components/pwa-register";
import { MiniPlayerProvider } from "@/components/mini-player";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Beam",
  description: "Share and watch videos together.",
  manifest: "/manifest.json",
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
        <PwaRegister />
        <ViewportSync />
        <MiniPlayerProvider>{children}</MiniPlayerProvider>
      </body>
    </html>
  );
}