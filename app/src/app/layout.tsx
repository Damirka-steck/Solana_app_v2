import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { Toaster } from "react-hot-toast";
import "./globals.css";

const Providers = dynamic(() => import("@/components/Providers").then(mod => ({ default: mod.Providers })), { ssr: false });
const Navbar = dynamic(() => import("@/components/Navbar").then(mod => ({ default: mod.Navbar })), { ssr: false });

export const metadata: Metadata = {
  title: "Revault — Токенизация реальных активов на Solana",
  description: "Платформа токенизации реальных активов с автоматическим распределением дохода и верификацией через eGov",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="dark">
      <body className="min-h-screen bg-[#0a0a0f]">
        <Providers>
          <Navbar />
          <main className="pt-16">{children}</main>
          <Toaster position="bottom-right" toastOptions={{
            style: { background: "#1a1a2e", color: "#e4e4e7", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", fontSize: "14px" },
          }} />
        </Providers>
      </body>
    </html>
  );
}
