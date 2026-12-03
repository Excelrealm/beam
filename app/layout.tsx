// app/layout.tsx
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import styles from "./layout.module.css"; // Import the new layout CSS

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Beam",
  description: "Share and watch videos together.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} ${styles.body}`}>
        {children}
      </body>
    </html>
  );
}