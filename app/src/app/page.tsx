"use client";

import { useEffect, useState, useMemo } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { AssetCard } from "@/components/AssetCard";
import { useProgram } from "@/hooks/useProgram";
import { Asset } from "@/types";
import Link from "next/link";

const CATEGORIES = [
  { value: "all", label: "Все", icon: "📦" },
  { value: "real_estate", label: "Недвижимость", icon: "🏢" },
  { value: "bond", label: "Облигации", icon: "📜" },
  { value: "commodity", label: "Товары", icon: "🛢️" },
  { value: "energy", label: "Энергия", icon: "⚡" },
  { value: "equipment", label: "Оборудование", icon: "⚙️" },
  { value: "art", label: "Искусство", icon: "🎨" },
  { value: "other", label: "Другое", icon: "📋" },
];

export default function HomePage() {
  const { publicKey } = useWallet();
  const { fetchAllAssets, program } = useProgram();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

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

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      const matchCategory = category === "all" || a.assetType === category;
      const matchSearch = !search ||
        a.name.toLowerCase().includes(search.toLowerCase()) ||
        a.description.toLowerCase().includes(search.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [assets, category, search]);

  const stats = useMemo(() => ({
    total: assets.length,
    shares: assets.reduce((s, a) => s + a.totalShares, 0),
    sold: assets.reduce((s, a) => s + a.sharesSold, 0),
    yield: (assets.reduce((s, a) => s + a.totalYieldDistributed, 0) / 1e9).toFixed(2),
  }), [assets]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      {/* Hero */}
      <div className="relative mb-16 text-center">
        <div className="absolute inset-0 -top-20 bg-gradient-to-b from-violet-500/[0.03] via-blue-500/[0.02] to-transparent rounded-3xl" />
        <div className="relative">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-500/10 bg-violet-500/5 px-4 py-1.5 text-xs text-violet-400 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
            Solana Devnet
          </div>
          <h1 className="mb-5 text-5xl font-extrabold tracking-tight text-white md:text-6xl leading-[1.1]">
            Токенизируй.{" "}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">Инвестируй.</span>
            <br />Получай доход.
          </h1>
          <p className="mx-auto mb-10 max-w-xl text-base text-zinc-400 leading-relaxed">
            Revault — платформа токенизации реальных активов с автоматическим
            распределением дохода и верификацией через eGov
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link href="/create" className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-7 py-3.5 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-xl hover:shadow-violet-500/20 hover:-translate-y-0.5">
              Создать актив
            </Link>
            <a href="#assets" className="rounded-xl border border-violet-500/10 bg-violet-500/5 px-7 py-3.5 text-sm font-semibold text-violet-300 transition hover:bg-violet-500/10 hover:border-violet-500/20">
              Смотреть активы
            </a>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-10 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Активов", value: stats.total, icon: "📦" },
          { label: "Всего долей", value: stats.shares, icon: "🧩" },
          { label: "Продано", value: stats.sold, icon: "✅" },
          { label: "Yield", value: stats.yield + " SOL", icon: "💎" },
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

      {/* Search + Categories */}
      <div id="assets" className="mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <h2 className="text-xl font-bold text-white">Активы</h2>
          <div className="relative w-full md:w-72">
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию..."
              className="w-full rounded-xl border border-violet-500/10 bg-[#0d0d1a] px-4 py-2.5 pl-10 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-500/30" />
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-600 text-sm">🔍</span>
          </div>
        </div>

        {/* Category tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {CATEGORIES.map((cat) => {
            const count = cat.value === "all" ? assets.length : assets.filter(a => a.assetType === cat.value).length;
            const isActive = category === cat.value;
            return (
              <button key={cat.value} onClick={() => setCategory(cat.value)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition flex items-center gap-1.5 ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600/20 to-violet-600/20 border border-violet-500/20 text-violet-300"
                    : "border border-violet-500/5 bg-[#0d0d1a] text-zinc-500 hover:text-zinc-300 hover:border-violet-500/10"
                }`}>
                <span>{cat.icon}</span>
                {cat.label}
                {count > 0 && <span className={`text-[10px] ${isActive ? "text-violet-400" : "text-zinc-600"}`}>{count}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Assets grid */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      ) : !publicKey ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-24 text-center">
          <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔗</div>
          <p className="mb-2 text-lg font-semibold text-white">Подключите кошелёк</p>
          <p className="text-sm text-zinc-500">Для просмотра и покупки активов подключите Phantom или Solflare</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-24 text-center">
          <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">
            {search || category !== "all" ? "🔍" : "📦"}
          </div>
          <p className="mb-2 text-lg font-semibold text-white">
            {search || category !== "all" ? "Ничего не найдено" : "Активов пока нет"}
          </p>
          <p className="mb-5 text-sm text-zinc-500">
            {search || category !== "all"
              ? "Попробуйте изменить фильтры"
              : "Станьте первым — токенизируйте актив"}
          </p>
          {!search && category === "all" && (
            <Link href="/create" className="inline-flex rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-bold text-white">
              Создать
            </Link>
          )}
          {(search || category !== "all") && (
            <button onClick={() => { setSearch(""); setCategory("all"); }}
              className="inline-flex rounded-xl border border-violet-500/10 bg-violet-500/5 px-6 py-2.5 text-sm font-semibold text-violet-300">
              Сбросить фильтры
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((asset, i) => (
            <div key={asset.publicKey.toString()} className="animate-fade-in" style={{ animationDelay: `${i * 80}ms` }}>
              <AssetCard asset={asset} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
