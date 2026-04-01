"use client";

import { useEffect, useState, useCallback } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/hooks/useProgram";
import { Asset, SellOrder } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import toast from "react-hot-toast";
import Link from "next/link";

export default function MarketPage() {
  const { publicKey } = useWallet();
  const { program, fetchAllAssets, fetchAllOrders, executeOrder, cancelOrder } = useProgram();
  const [orders, setOrders] = useState<SellOrder[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!program) return;
    setLoading(true);
    const [allOrders, allAssets] = await Promise.all([fetchAllOrders(), fetchAllAssets()]);
    setOrders(allOrders.filter(o => o.isActive));
    setAssets(allAssets);
    setLoading(false);
  }, [program, fetchAllOrders, fetchAllAssets]);

  useEffect(() => { loadData(); }, [loadData]);

  const getAssetForOrder = (order: SellOrder) => assets.find(a => a.publicKey.toString() === order.asset.toString());

  const handleBuy = async (order: SellOrder) => {
    const asset = getAssetForOrder(order);
    if (!asset) { toast.error("Актив не найден"); return; }
    setActionId(order.publicKey.toString());
    try {
      await executeOrder(order, asset);
      toast.success("Доли куплены на вторичном рынке!");
      loadData();
    } catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setActionId(null); }
  };

  const handleCancel = async (order: SellOrder) => {
    setActionId(order.publicKey.toString());
    try {
      await cancelOrder(order);
      toast.success("Ордер отменён");
      loadData();
    } catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setActionId(null); }
  };

  if (!publicKey) return (
    <div className="mx-auto max-w-4xl px-6 py-24 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔐</div>
      <p className="text-lg font-semibold text-white">Подключите кошелёк</p>
    </div>
  );
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" /></div>;

  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      <div className="mb-8">
        <h1 className="mb-2 text-2xl font-bold text-white">Вторичный рынок</h1>
        <p className="text-sm text-zinc-500">P2P торговля долями активов между пользователями</p>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-16 text-center">
          <div className="mb-3 text-3xl">📊</div>
          <p className="text-sm font-semibold text-white">Нет активных ордеров</p>
          <p className="text-xs text-zinc-500 mt-1">Держатели долей могут выставить их на продажу со страницы актива</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const asset = getAssetForOrder(order);
            const priceSOL = order.pricePerShare / LAMPORTS_PER_SOL;
            const totalSOL = (order.amount * order.pricePerShare) / LAMPORTS_PER_SOL;
            const isMine = publicKey.equals(order.seller);
            const isProcessing = actionId === order.publicKey.toString();

            return (
              <div key={order.publicKey.toString()} className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <Link href={asset ? `/asset/${asset.publicKey.toString()}` : "#"} className="text-base font-bold text-white hover:text-violet-400 transition">
                      {asset?.name || "Актив"}
                    </Link>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Продавец: {order.seller.toString().slice(0, 12)}...
                      {isMine && <span className="ml-2 text-violet-400">(Вы)</span>}
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-500/10 border border-blue-500/10 px-2.5 py-1 text-xs text-blue-400 font-medium">
                    Продажа
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="rounded-xl bg-[#06060e]/60 border border-violet-500/5 p-3">
                    <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Долей</div>
                    <div className="text-lg font-bold text-white">{order.amount}</div>
                  </div>
                  <div className="rounded-xl bg-[#06060e]/60 border border-violet-500/5 p-3">
                    <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Цена / доля</div>
                    <div className="text-lg font-bold text-white">{priceSOL} SOL</div>
                  </div>
                  <div className="rounded-xl bg-violet-500/[0.03] border border-violet-500/10 p-3">
                    <div className="text-[10px] text-violet-400 uppercase tracking-wider">Итого</div>
                    <div className="text-lg font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{totalSOL.toFixed(4)} SOL</div>
                  </div>
                </div>

                {isMine ? (
                  <button onClick={() => handleCancel(order)} disabled={isProcessing}
                    className="w-full rounded-xl border border-red-500/20 bg-red-500/5 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-40">
                    {isProcessing ? "Отмена..." : "Отменить ордер"}
                  </button>
                ) : (
                  <button onClick={() => handleBuy(order)} disabled={isProcessing}
                    className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-3 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-lg hover:shadow-violet-500/20 disabled:opacity-40">
                    {isProcessing ? "Покупка..." : `Купить за ${totalSOL.toFixed(4)} SOL`}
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
