"use client";

import { useEffect, useState, useCallback } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL as SOL_CONST } from "@solana/web3.js";
import { useProgram } from "@/hooks/useProgram";
import { Asset, SellOrder } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import { TransactionHistory } from "@/components/TransactionHistory";
import Link from "next/link";
import toast from "react-hot-toast";

interface HoldingInfo { asset: Asset; shares: number; yieldClaimed: number; claimable: number; ownershipPercent: number; valueSOL: number; }

const TYPE_LABELS: Record<string, string> = {
  real_estate: "Недвижимость", bond: "Облигации", commodity: "Товары",
  energy: "Энергия", equipment: "Оборудование", art: "Искусство", other: "Другое",
};

export default function DashboardPage() {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { program, fetchAllAssets, fetchHolder, fetchAllOrders, getAssetPDA, claimYield, cancelOrder } = useProgram();
  const [balance, setBalance] = useState(0);
  const [ownedAssets, setOwnedAssets] = useState<Asset[]>([]);
  const [holdings, setHoldings] = useState<HoldingInfo[]>([]);
  const [myOrders, setMyOrders] = useState<SellOrder[]>([]);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!program || !publicKey) return;
    setLoading(true);
    try {
      const bal = await connection.getBalance(publicKey);
      setBalance(bal / SOL_CONST);
      const assets = await fetchAllAssets();
      setAllAssets(assets);
      setOwnedAssets(assets.filter((a) => a.owner.equals(publicKey)));

      const myHoldings: HoldingInfo[] = [];
      for (const asset of assets) {
        const [assetPDA] = getAssetPDA(asset.owner, asset.name);
        const holder = await fetchHolder(assetPDA, publicKey);
        if (holder && holder.shares > 0) {
          const entitled = (asset.totalYieldDistributed * holder.shares) / asset.totalShares;
          const valueSOL = (holder.shares * asset.pricePerShare) / LAMPORTS_PER_SOL;
          myHoldings.push({
            asset, shares: holder.shares, yieldClaimed: holder.yieldClaimed,
            claimable: Math.max(0, entitled - holder.yieldClaimed),
            ownershipPercent: (holder.shares / asset.totalShares) * 100,
            valueSOL,
          });
        }
      }
      setHoldings(myHoldings);

      const orders = await fetchAllOrders();
      setMyOrders(orders.filter(o => o.isActive && o.seller.equals(publicKey)));
    } catch (e) { console.error(e); }
    setLoading(false);
  }, [program, publicKey, connection, fetchAllAssets, fetchHolder, fetchAllOrders, getAssetPDA]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleClaim = async (asset: Asset) => {
    setClaimingId(asset.publicKey.toString());
    try { await claimYield(asset); toast.success("Доход получен!"); loadData(); }
    catch (e: any) { toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setClaimingId(null); }
  };

  const handleCancelOrder = async (order: SellOrder) => {
    setCancellingId(order.publicKey.toString());
    try { await cancelOrder(order); toast.success("Ордер отменён"); loadData(); }
    catch (e: any) { toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setCancellingId(null); }
  };

  if (!publicKey) return (
    <div className="mx-auto max-w-4xl px-6 py-24 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔐</div>
      <p className="text-lg font-semibold text-white">Подключите кошелёк</p>
      <p className="mt-2 text-sm text-zinc-500">Для просмотра портфеля и управления активами</p>
    </div>
  );
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" /></div>;

  const totalClaimable = holdings.reduce((s, h) => s + h.claimable, 0);
  const totalShares = holdings.reduce((s, h) => s + h.shares, 0);
  const totalValue = holdings.reduce((s, h) => s + h.valueSOL, 0);
  const totalYieldReceived = holdings.reduce((s, h) => s + h.yieldClaimed, 0) / LAMPORTS_PER_SOL;

  return (
    <div className="mx-auto max-w-6xl px-6 py-14">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Дашборд</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {publicKey.toString().slice(0, 8)}...{publicKey.toString().slice(-6)}
          </p>
        </div>
        <button onClick={loadData} className="rounded-lg border border-violet-500/10 bg-violet-500/5 px-3 py-2 text-xs text-violet-400 transition hover:bg-violet-500/10">
          ↻ Обновить
        </button>
      </div>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Баланс", value: balance.toFixed(3) + " SOL", icon: "💰" },
          { label: "Мои активы", value: ownedAssets.length, icon: "🏠" },
          { label: "Инвестиции", value: holdings.length + " активов", icon: "📊" },
          { label: "Портфель", value: totalValue.toFixed(2) + " SOL", icon: "🧩" },
          { label: "К получению", value: (totalClaimable / LAMPORTS_PER_SOL).toFixed(4) + " SOL", icon: "💎", highlight: true },
        ].map((s, i) => (
          <div key={i} className={`rounded-xl p-4 border transition hover:border-violet-500/15 ${s.highlight ? "border-violet-500/15 bg-gradient-to-br from-violet-500/[0.05] to-blue-500/[0.05]" : "border-violet-500/5 bg-[#0d0d1a]"}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm">{s.icon}</span>
              <span className="text-[10px] uppercase tracking-wider text-zinc-600">{s.label}</span>
            </div>
            <div className={`text-lg font-bold ${s.highlight ? "bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent" : "text-white"}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Left column */}
        <div className="space-y-8">
          {/* My assets */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span className="h-6 w-6 rounded-lg bg-blue-500/10 flex items-center justify-center text-xs">🏢</span>
                Мои активы
              </h2>
              <Link href="/create" className="text-xs text-violet-400 hover:text-violet-300 transition">+ Создать</Link>
            </div>
            {ownedAssets.length === 0 ? (
              <div className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] py-10 text-center">
                <p className="text-xs text-zinc-500 mb-3">Вы пока не создали активов</p>
                <Link href="/create" className="inline-flex rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-bold text-white">Создать актив</Link>
              </div>
            ) : (
              <div className="space-y-2">
                {ownedAssets.map((asset) => {
                  const progress = (asset.sharesSold / asset.totalShares) * 100;
                  const yieldSOL = asset.totalYieldDistributed / LAMPORTS_PER_SOL;
                  return (
                    <Link key={asset.publicKey.toString()} href={"/asset/" + asset.publicKey.toString()}>
                      <div className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-4 transition hover:border-violet-500/15 group">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="h-10 w-10 flex-shrink-0 rounded-xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-base">🏢</div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate group-hover:text-violet-300 transition">{asset.name}</div>
                            <div className="text-[10px] text-zinc-600">{TYPE_LABELS[asset.assetType] || asset.assetType}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-bold text-white">{progress.toFixed(0)}%</div>
                            <div className="text-[10px] text-zinc-600">продано</div>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.03] overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: `${Math.min(progress, 100)}%` }} />
                        </div>
                        <div className="flex justify-between mt-2 text-[10px] text-zinc-600">
                          <span>{asset.sharesSold}/{asset.totalShares} долей</span>
                          {yieldSOL > 0 && <span className="text-violet-400">Yield: {yieldSOL.toFixed(4)} SOL</span>}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* P2P Orders */}
          {myOrders.length > 0 && (
            <div>
              <h2 className="mb-4 text-base font-bold text-white flex items-center gap-2">
                <span className="h-6 w-6 rounded-lg bg-orange-500/10 flex items-center justify-center text-xs">📤</span>
                Мои ордера на продажу
              </h2>
              <div className="space-y-2">
                {myOrders.map((order) => {
                  const asset = allAssets.find(a => a.publicKey.toString() === order.asset.toString());
                  const priceSOL = order.pricePerShare / LAMPORTS_PER_SOL;
                  const isCancelling = cancellingId === order.publicKey.toString();
                  return (
                    <div key={order.publicKey.toString()} className="rounded-xl border border-orange-500/5 bg-[#0d0d1a] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-white">{asset?.name || "Актив"}</span>
                        <span className="rounded-full bg-orange-500/10 border border-orange-500/10 px-2 py-0.5 text-[10px] text-orange-400">Продажа</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-zinc-400 mb-3">
                        <span>{order.amount} долей × {priceSOL} SOL</span>
                        <span className="font-bold text-white">{((order.amount * order.pricePerShare) / LAMPORTS_PER_SOL).toFixed(4)} SOL</span>
                      </div>
                      <button onClick={() => handleCancelOrder(order)} disabled={isCancelling}
                        className="w-full rounded-lg border border-red-500/10 bg-red-500/5 py-2 text-xs text-red-400 transition hover:bg-red-500/10 disabled:opacity-40">
                        {isCancelling ? "Отмена..." : "Отменить ордер"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-8">
          {/* Investments */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span className="h-6 w-6 rounded-lg bg-violet-500/10 flex items-center justify-center text-xs">📊</span>
                Мои инвестиции
              </h2>
              {totalYieldReceived > 0 && (
                <span className="text-[10px] text-zinc-500">Всего получено: {totalYieldReceived.toFixed(4)} SOL</span>
              )}
            </div>
            {holdings.length === 0 ? (
              <div className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] py-10 text-center">
                <p className="text-xs text-zinc-500 mb-3">Нет инвестиций</p>
                <Link href="/" className="inline-flex rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-bold text-white">К активам</Link>
              </div>
            ) : (
              <div className="space-y-2">
                {holdings.map((h) => {
                  const claimSOL = h.claimable / LAMPORTS_PER_SOL;
                  const isClaiming = claimingId === h.asset.publicKey.toString();
                  return (
                    <div key={h.asset.publicKey.toString()} className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-4">
                      <div className="flex items-center justify-between mb-3">
                        <Link href={"/asset/" + h.asset.publicKey.toString()} className="text-sm font-bold text-white hover:text-violet-400 transition">{h.asset.name}</Link>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-violet-500/5 border border-violet-500/10 px-2 py-0.5 text-[10px] text-violet-400 font-medium">{h.ownershipPercent.toFixed(1)}%</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 mb-3">
                        <div className="rounded-lg bg-[#06060e]/60 border border-violet-500/5 p-2.5">
                          <div className="text-[10px] text-zinc-600 uppercase">Доли</div>
                          <div className="text-sm font-bold text-white">{h.shares}</div>
                        </div>
                        <div className="rounded-lg bg-[#06060e]/60 border border-violet-500/5 p-2.5">
                          <div className="text-[10px] text-zinc-600 uppercase">Стоимость</div>
                          <div className="text-sm font-bold text-white">{h.valueSOL.toFixed(2)}</div>
                        </div>
                        <div className="rounded-lg bg-violet-500/[0.03] border border-violet-500/10 p-2.5">
                          <div className="text-[10px] text-violet-400 uppercase">Доступно</div>
                          <div className="text-sm font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{claimSOL.toFixed(4)}</div>
                        </div>
                      </div>
                      {claimSOL > 0 && (
                        <button onClick={() => handleClaim(h.asset)} disabled={isClaiming}
                          className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40">
                          {isClaiming ? "Получение..." : "💎 Получить " + claimSOL.toFixed(4) + " SOL"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transaction history */}
      <div className="mt-10">
        <TransactionHistory pubkey={publicKey} mode="wallet" title="История транзакций Revault" />
      </div>
    </div>
  );
}
