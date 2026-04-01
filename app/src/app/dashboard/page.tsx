"use client";

import { useEffect, useState, useCallback } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL as SOL_CONST } from "@solana/web3.js";
import { useProgram } from "@/hooks/useProgram";
import { Asset } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import Link from "next/link";
import { TransactionHistory } from "@/components/TransactionHistory";
import toast from "react-hot-toast";

interface HoldingInfo { asset: Asset; shares: number; yieldClaimed: number; claimable: number; ownershipPercent: number; }

export default function DashboardPage() {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { program, fetchAllAssets, fetchHolder, getAssetPDA, claimYield } = useProgram();
  const [balance, setBalance] = useState(0);
  const [ownedAssets, setOwnedAssets] = useState<Asset[]>([]);
  const [holdings, setHoldings] = useState<HoldingInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!program || !publicKey) return;
    setLoading(true);
    const bal = await connection.getBalance(publicKey);
    setBalance(bal / SOL_CONST);
    const allAssets = await fetchAllAssets();
    setOwnedAssets(allAssets.filter((a) => a.owner.equals(publicKey)));
    const myHoldings: HoldingInfo[] = [];
    for (const asset of allAssets) {
      const [assetPDA] = getAssetPDA(asset.owner, asset.name);
      const holder = await fetchHolder(assetPDA, publicKey);
      if (holder && holder.shares > 0) {
        const entitled = (asset.totalYieldDistributed * holder.shares) / asset.totalShares;
        myHoldings.push({ asset, shares: holder.shares, yieldClaimed: holder.yieldClaimed, claimable: Math.max(0, entitled - holder.yieldClaimed), ownershipPercent: (holder.shares / asset.totalShares) * 100 });
      }
    }
    setHoldings(myHoldings);
    setLoading(false);
  }, [program, publicKey, connection, fetchAllAssets, fetchHolder, getAssetPDA]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleClaim = async (asset: Asset) => {
    setClaimingId(asset.publicKey.toString());
    try { await claimYield(asset); toast.success("Доход получен!"); loadData(); }
    catch (e: any) { toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setClaimingId(null); }
  };

  if (!publicKey) return (
    <div className="mx-auto max-w-4xl px-6 py-24 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔐</div>
      <p className="text-lg font-semibold text-white">Подключите кошелёк</p>
    </div>
  );
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" /></div>;

  const totalClaimable = holdings.reduce((s, h) => s + h.claimable, 0);
  const totalShares = holdings.reduce((s, h) => s + h.shares, 0);

  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      <h1 className="mb-8 text-2xl font-bold text-white">Дашборд</h1>

      <div className="mb-10 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Баланс", value: balance.toFixed(3) + " SOL", icon: "💰" },
          { label: "Мои активы", value: ownedAssets.length, icon: "🏠" },
          { label: "Всего долей", value: totalShares, icon: "🧩" },
          { label: "К получению", value: (totalClaimable / LAMPORTS_PER_SOL).toFixed(4) + " SOL", icon: "💎", highlight: true },
        ].map((s, i) => (
          <div key={i} className={`rounded-xl p-5 border ${s.highlight ? "border-violet-500/15 bg-gradient-to-br from-violet-500/[0.04] to-blue-500/[0.04]" : "border-violet-500/5 bg-[#0d0d1a]"}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm">{s.icon}</span>
              <span className="text-[10px] uppercase tracking-wider text-zinc-600">{s.label}</span>
            </div>
            <div className={`text-xl font-bold ${s.highlight ? "bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent" : "text-white"}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {ownedAssets.length > 0 && (
        <div className="mb-10">
          <h2 className="mb-4 text-lg font-bold text-white">Мои активы</h2>
          <div className="space-y-2.5">
            {ownedAssets.map((asset) => (
              <Link key={asset.publicKey.toString()} href={"/asset/" + asset.publicKey.toString()}>
                <div className="flex items-center gap-4 rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-4 transition hover:border-violet-500/15 hover:bg-[#0d0d1a]/80">
                  <div className="h-11 w-11 flex-shrink-0 rounded-xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-lg">🏢</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{asset.name}</div>
                    <div className="text-xs text-zinc-500">{asset.sharesSold}/{asset.totalShares} продано</div>
                  </div>
                  <div className="text-sm font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
                    {((asset.sharesSold / asset.totalShares) * 100).toFixed(0)}%
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <h2 className="mb-4 text-lg font-bold text-white">Мои инвестиции</h2>
      {holdings.length === 0 ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-16 text-center">
          <p className="mb-1.5 text-sm font-semibold text-white">Нет инвестиций</p>
          <p className="mb-4 text-xs text-zinc-500">Купите доли на маркетплейсе</p>
          <Link href="/" className="inline-flex rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white">К активам</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {holdings.map((h) => {
            const claimSOL = h.claimable / LAMPORTS_PER_SOL;
            return (
              <div key={h.asset.publicKey.toString()} className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-5">
                <div className="flex items-center justify-between mb-3">
                  <Link href={"/asset/" + h.asset.publicKey.toString()} className="text-sm font-bold text-white hover:text-violet-400 transition">{h.asset.name}</Link>
                  <span className="rounded-full bg-violet-500/5 border border-violet-500/10 px-2.5 py-0.5 text-xs text-violet-400 font-medium">{h.ownershipPercent.toFixed(1)}%</span>
                </div>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <div className="rounded-lg bg-[#06060e]/60 border border-violet-500/5 p-2.5">
                    <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Доли</div>
                    <div className="text-sm font-bold text-white">{h.shares}</div>
                  </div>
                  <div className="rounded-lg bg-[#06060e]/60 border border-violet-500/5 p-2.5">
                    <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Получено</div>
                    <div className="text-sm font-bold text-white">{(h.yieldClaimed / LAMPORTS_PER_SOL).toFixed(4)}</div>
                  </div>
                  <div className="rounded-lg bg-violet-500/[0.03] border border-violet-500/10 p-2.5">
                    <div className="text-[10px] text-violet-400 uppercase tracking-wider">Доступно</div>
                    <div className="text-sm font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{claimSOL.toFixed(6)}</div>
                  </div>
                </div>
                {claimSOL > 0 && (
                  <button onClick={() => handleClaim(h.asset)} disabled={claimingId === h.asset.publicKey.toString()}
                    className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40">
                    {claimingId === h.asset.publicKey.toString() ? "Получение..." : "Получить доход"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
