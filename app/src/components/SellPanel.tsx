"use client";

import { FC, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Asset } from "@/types";
import { useProgram } from "@/hooks/useProgram";
import toast from "react-hot-toast";

interface Props { asset: Asset; maxShares: number; onSuccess: () => void; }

export const SellPanel: FC<Props> = ({ asset, maxShares, onSuccess }) => {
  const { publicKey } = useWallet();
  const { createSellOrder } = useProgram();
  const [amount, setAmount] = useState("1");
  const [price, setPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  if (!publicKey || maxShares <= 0) return null;

  const handleSell = async () => {
    const amt = parseInt(amount);
    const prc = parseFloat(price);
    if (!amt || amt <= 0 || amt > maxShares) { toast.error("Неверное количество"); return; }
    if (!prc || prc <= 0) { toast.error("Укажите цену"); return; }
    setLoading(true);
    try {
      await createSellOrder(asset, amt, prc);
      toast.success("Ордер создан!");
      setShowForm(false);
      onSuccess();
    } catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setLoading(false); }
  };

  const ic = "w-full rounded-xl border border-violet-500/10 bg-[#06060e]/60 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-500/30";

  if (!showForm) {
    return (
      <button onClick={() => setShowForm(true)}
        className="w-full rounded-xl border border-violet-500/10 bg-violet-500/5 py-3 text-sm font-semibold text-violet-400 transition hover:bg-violet-500/10 mt-3">
        Продать доли на P2P рынке
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-violet-500/10 bg-violet-500/[0.03] p-4">
      <h4 className="text-xs font-bold text-violet-400 uppercase tracking-wider mb-3">Создать ордер на продажу</h4>
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Долей (макс: {maxShares})</label>
          <input type="number" min="1" max={maxShares} value={amount} onChange={(e) => setAmount(e.target.value)} className={ic} />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Цена за долю (SOL)</label>
          <input type="number" step="0.01" min="0.001" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.5" className={ic} />
        </div>
      </div>
      {amount && price && (
        <div className="text-xs text-zinc-400 mb-3">
          Итого: <span className="text-white font-bold">{(parseInt(amount || "0") * parseFloat(price || "0")).toFixed(4)} SOL</span>
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={handleSell} disabled={loading}
          className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40">
          {loading ? "Создание..." : "Выставить на продажу"}
        </button>
        <button onClick={() => setShowForm(false)}
          className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs text-zinc-400 hover:bg-zinc-800">
          Отмена
        </button>
      </div>
    </div>
  );
};
