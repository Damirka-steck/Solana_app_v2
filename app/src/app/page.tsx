"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { AssetCard } from "@/components/AssetCard";
import { useProgram } from "@/hooks/useProgram";
import { Asset } from "@/types";
import Link from "next/link";

export default function HomePage() {
  const { publicKey } = useWallet();
  const { fetchAllAssets, program } = useProgram();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!program) { setLoading(false); return; }
    const load = async () => {
      setLoading(true);
      const data = await fetchAllAssets();
      setAssets(data.filter((a) => a.isActive));
      setLoading(false);
    };
    load();
  }, [program, fetchAllAssets]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      {/* Hero */}
      <div className="relative mb-20 text-center">
        <div className="absolute inset-0 -top-20 bg-gradient-to-b from-violet-500/[0.03] via-blue-500/[0.02] to-transparent rounded-3xl" />
        <div className="relative">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-500/10 bg-violet-500/5 px-4 py-1.5 text-xs text-violet-400 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
            Solana Devnet
          </div>
          <h1 className="mb-5 text-5xl font-extrabold tracking-tight text-white md:text-6xl leading-[1.1]">
            Токенизируй.{" "}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
              Инвестируй.
            </span>
            <br />
            Получай доход.
          </h1>
          <p className="mx-auto mb-10 max-w-xl text-base text-zinc-400 leading-relaxed">
            Платформа токенизации реальных активов с автоматическим распределением дохода между держателями токенов
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link href="/create"
              className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-7 py-3.5 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-xl hover:shadow-violet-500/20 hover:-translate-y-0.5">
              Создать актив
            </Link>
            <a href="#assets"
              className="rounded-xl border border-violet-500/10 bg-violet-500/5 px-7 py-3.5 text-sm font-semibold text-violet-300 transition hover:bg-violet-500/10 hover:border-violet-500/20">
              Смотреть активы
            </a>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-14 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Активов", value: assets.length, icon: "📦" },
          { label: "Всего долей", value: assets.reduce((s, a) => s + a.totalShares, 0), icon: "🧩" },
          { label: "Продано", value: assets.reduce((s, a) => s + a.sharesSold, 0), icon: "✅" },
          { label: "Yield", value: (assets.reduce((s, a) => s + a.totalYieldDistributed, 0) / 1e9).toFixed(2) + " SOL", icon: "💎" },
        ].map((stat, i) => (
          <div key={i} className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-4 transition hover:border-violet-500/10">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm">{stat.icon}</span>
              <span className="text-[10px] uppercase tracking-wider text-zinc-600">{stat.label}</span>
            </div>
            <div className="text-xl font-bold text-white">{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Assets */}
      <div id="assets" className="mb-8">
        <h2 className="text-xl font-bold text-white">Активы</h2>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      ) : !publicKey ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-24 text-center">
          <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔗</div>
          <p className="mb-2 text-lg font-semibold text-white">Подключите кошелёк</p>
          <p className="text-sm text-zinc-500">Для просмотра и покупки активов подключите Phantom</p>
        </div>
      ) : assets.length === 0 ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-24 text-center">
          <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">📦</div>
          <p className="mb-2 text-lg font-semibold text-white">Активов пока нет</p>
          <p className="mb-5 text-sm text-zinc-500">Станьте первым — токенизируйте актив</p>
          <Link href="/create" className="inline-flex rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-bold text-white">
            Создать
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset, i) => (
            <div key={asset.publicKey.toString()} className="animate-fade-in" style={{ animationDelay: `${i * 80}ms` }}>
              <AssetCard asset={asset} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
