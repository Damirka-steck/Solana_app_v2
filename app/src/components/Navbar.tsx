"use client";

import { FC } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

export const Navbar: FC = () => {
  const { publicKey } = useWallet();
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-violet-500/5 bg-[#06060e]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-violet-500/20">
              <span className="text-sm font-black text-white tracking-tight">RV</span>
            </div>
            <span className="text-lg font-bold tracking-tight text-white">
              Re<span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">vault</span>
            </span>
          </Link>
          <div className="hidden items-center gap-0.5 md:flex">
            <Link href="/" className="rounded-lg px-3.5 py-2 text-[13px] text-zinc-400 transition hover:bg-violet-500/5 hover:text-violet-300">Маркетплейс</Link>
            <Link href="/market" className="rounded-lg px-3.5 py-2 text-[13px] text-zinc-400 transition hover:bg-violet-500/5 hover:text-violet-300">P2P Рынок</Link>
            <Link href="/create" className="rounded-lg px-3.5 py-2 text-[13px] text-zinc-400 transition hover:bg-violet-500/5 hover:text-violet-300">Создать</Link>
            {publicKey && (
              <>
                <Link href="/dashboard" className="rounded-lg px-3.5 py-2 text-[13px] text-zinc-400 transition hover:bg-violet-500/5 hover:text-violet-300">Дашборд</Link>
                <Link href="/verify" className="rounded-lg px-3.5 py-2 text-[13px] text-zinc-400 transition hover:bg-violet-500/5 hover:text-violet-300">Верификация</Link>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-blue-500/10 bg-blue-500/5 px-3 py-1 text-xs text-blue-400 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" /> Devnet
          </div>
          <WalletMultiButton />
        </div>
      </div>
    </nav>
  );
};
