// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import styles from "./layout.module.css";
import ViewportSync from "@/components/viewport-sync";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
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
        {children}
      </body>
    </html>
  );
}