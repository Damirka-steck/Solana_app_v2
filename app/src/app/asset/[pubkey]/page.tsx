"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useProgram } from "@/hooks/useProgram";
import { YieldDistribution } from "@/components/YieldDistribution";
import { TokenMetadata } from "@/components/TokenMetadata";
import { DeactivateButton } from "@/components/DeactivateButton";
import { TransactionHistory } from "@/components/TransactionHistory";
import { SellPanel } from "@/components/SellPanel";
import { Asset, Holder } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import toast from "react-hot-toast";
import Link from "next/link";

export default function AssetPage() {
  const params = useParams();
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { program, fetchAllAssets, fetchHolder, buyShares, claimYield, getAssetPDA } = useProgram();

  const [asset, setAsset] = useState<Asset | null>(null);
  const [holder, setHolder] = useState<Holder | null>(null);
  const [buyAmount, setBuyAmount] = useState("1");
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimable, setClaimable] = useState(0);
  const assetPubkey = params.pubkey as string;

  const loadData = useCallback(async () => {
    if (!program) return;
    setLoading(true);
    const allAssets = await fetchAllAssets();
    const found = allAssets.find((a) => a.publicKey.toString() === assetPubkey);
    setAsset(found || null);
    if (found && publicKey) {
      const [assetPDA] = getAssetPDA(found.owner, found.name);
      const h = await fetchHolder(assetPDA, publicKey);
      setHolder(h);
      if (h && h.shares > 0) {
        const entitled = (found.totalYieldDistributed * h.shares) / found.totalShares;
        setClaimable(Math.max(0, entitled - h.yieldClaimed));
      }
    }
    setLoading(false);
  }, [program, publicKey, assetPubkey, fetchAllAssets, fetchHolder, getAssetPDA]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleBuy = async () => {
    if (!asset) return;
    const amt = parseInt(buyAmount);
    if (!amt || amt <= 0) { toast.error("Укажите количество"); return; }
    if (amt > asset.totalShares - asset.sharesSold) { toast.error("Недостаточно долей"); return; }
    setBuying(true);
    try { await buyShares(asset, amt); toast.success("Куплено " + amt + " долей!"); loadData(); }
    catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setBuying(false); }
  };

  const handleClaim = async () => {
    if (!asset) return;
    setClaiming(true);
    try { await claimYield(asset); toast.success("Доход получен!"); loadData(); }
    catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setClaiming(false); }
  };

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" /></div>;
  if (!asset) return (
    <div className="mx-auto max-w-2xl px-6 py-24 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔍</div>
      <p className="mb-4 text-lg font-semibold text-white">Актив не найден</p>
      <Link href="/" className="text-sm text-violet-400 hover:text-violet-300">← Вернуться</Link>
    </div>
  );

  const priceSOL = asset.pricePerShare / LAMPORTS_PER_SOL;
  const progress = (asset.sharesSold / asset.totalShares) * 100;
  const available = asset.totalShares - asset.sharesSold;
  const totalCost = parseInt(buyAmount || "0") * priceSOL;
  const isOwner = publicKey?.equals(asset.owner);
  const claimableSOL = claimable / LAMPORTS_PER_SOL;

  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-violet-400 transition">
        ← Назад к активам
      </Link>

      <div className="grid gap-8 lg:grid-cols-5">
        {/* Left */}
        <div className="lg:col-span-3 space-y-6">
          <div className="h-64 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f0f20] to-[#12122a] lg:h-80">
            {asset.imageUrl ? <img src={asset.imageUrl} alt={asset.name} className="h-full w-full object-cover" /> :
              <div className="flex h-full items-center justify-center">
                <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-4xl">🏢</div>
              </div>}
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2 flex-wrap">
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${asset.isActive ? "bg-blue-500/10 text-blue-400 border border-blue-500/10" : "bg-red-500/10 text-red-400 border border-red-500/10"}`}>
                {asset.isActive ? "Активен" : "Закрыт"}
              </span>
              {isOwner && <span className="rounded-full bg-violet-500/10 border border-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-400">Ваш актив</span>}
            </div>
            <h1 className="mb-2 text-2xl font-bold text-white">{asset.name}</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">{asset.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Mint", value: asset.mint.toString().slice(0, 14) + "..." },
              { label: "Владелец", value: asset.owner.toString().slice(0, 14) + "..." },
              { label: "Создан", value: new Date(asset.createdAt * 1000).toLocaleDateString("ru") },
              { label: "Yield", value: (asset.totalYieldDistributed / LAMPORTS_PER_SOL).toFixed(4) + " SOL" },
            ].map((item, i) => (
              <div key={i} className="rounded-xl border border-violet-500/5 bg-[#0d0d1a] p-3.5">
                <div className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">{item.label}</div>
                <div className="text-sm font-medium text-white truncate">{item.value}</div>
              </div>
            ))}
          </div>

          <YieldDistribution asset={asset} onSuccess={loadData} />
          <TokenMetadata asset={asset} />
          <DeactivateButton asset={asset} onSuccess={loadData} />
          <TransactionHistory pubkey={asset.publicKey} mode="asset" title="История транзакций актива" />
        </div>

        {/* Right */}
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] p-6">
            <div className="mb-5 text-center">
              <div className="text-3xl font-extrabold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{priceSOL} SOL</div>
              <div className="text-xs text-zinc-500 mt-1">за одну долю</div>
            </div>

            <div className="mb-6">
              <div className="mb-2 flex justify-between text-xs">
                <span className="text-zinc-500">Прогресс</span>
                <span className="text-white font-medium">{progress.toFixed(1)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/[0.03]">
                <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: Math.min(progress, 100) + "%" }} />
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-zinc-600 uppercase tracking-wider">
                <span>{asset.sharesSold} продано</span><span>{available} осталось</span>
              </div>
            </div>

            {available > 0 && !isOwner && (
              <div>
                <label className="mb-2 block text-xs text-zinc-500">Количество долей</label>
                <div className="mb-3 flex gap-2">
                  <button onClick={() => setBuyAmount((p) => String(Math.max(1, parseInt(p || "1") - 1)))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/10 text-white transition hover:bg-violet-500/5 text-lg">−</button>
                  <input type="number" min="1" max={available} value={buyAmount} onChange={(e) => setBuyAmount(e.target.value)}
                    className="flex-1 rounded-xl border border-violet-500/10 bg-[#06060e]/60 text-center text-sm text-white outline-none focus:border-violet-500/30" />
                  <button onClick={() => setBuyAmount((p) => String(Math.min(available, parseInt(p || "1") + 1)))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/10 text-white transition hover:bg-violet-500/5 text-lg">+</button>
                </div>

                <div className="mb-4 rounded-xl bg-violet-500/[0.03] border border-violet-500/5 p-3 text-center">
                  <span className="text-xs text-zinc-500">Итого: </span>
                  <span className="text-sm font-bold text-white">{totalCost.toFixed(4)} SOL</span>
                </div>

                <button onClick={handleBuy} disabled={buying}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-3.5 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-lg hover:shadow-violet-500/20 disabled:opacity-40">
                  {buying ? "Покупка..." : "Купить доли"}
                </button>
              </div>
            )}
            {available === 0 && <div className="rounded-xl bg-violet-500/5 border border-violet-500/10 p-3 text-center text-sm text-violet-400 font-medium">Все доли проданы</div>}
          </div>

          {holder && holder.shares > 0 && (
            <div className="rounded-2xl border border-blue-500/10 bg-gradient-to-br from-blue-500/[0.03] to-violet-500/[0.03] p-6">
              <h3 className="mb-3 text-sm font-bold text-white">Ваши доли</h3>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="rounded-xl bg-[#06060e]/60 border border-violet-500/5 p-3">
                  <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Доли</div>
                  <div className="text-lg font-bold text-white mt-0.5">{holder.shares}</div>
                </div>
                <div className="rounded-xl bg-[#06060e]/60 border border-violet-500/5 p-3">
                  <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Владение</div>
                  <div className="text-lg font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent mt-0.5">{((holder.shares / asset.totalShares) * 100).toFixed(1)}%</div>
                </div>
              </div>
              {claimableSOL > 0 && (
                <div>
                  <div className="mb-3 rounded-xl bg-violet-500/5 border border-violet-500/10 p-3">
                    <div className="text-[10px] text-violet-400 uppercase tracking-wider mb-0.5">К получению</div>
                    <div className="text-lg font-bold text-white">{claimableSOL.toFixed(6)} SOL</div>
                  </div>
                  <button onClick={handleClaim} disabled={claiming}
                    className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-3 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-lg hover:shadow-violet-500/20 disabled:opacity-40">
                    {claiming ? "Получение..." : "Получить доход"}
                  </button>
                </div>
              )}
              {claimableSOL === 0 && <div className="text-center text-xs text-zinc-500">Нет дохода для получения</div>}
              <SellPanel asset={asset} maxShares={holder.shares} onSuccess={loadData} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
