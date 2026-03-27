"use client";

import { FC, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Asset } from "@/types";
import { useProgram } from "@/hooks/useProgram";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import toast from "react-hot-toast";

interface Props { asset: Asset; onSuccess: () => void; }

export const YieldDistribution: FC<Props> = ({ asset, onSuccess }) => {
  const { publicKey } = useWallet();
  const { depositYield } = useProgram();
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  const isOwner = publicKey?.equals(asset.owner);
  const totalYieldSOL = asset.totalYieldDistributed / LAMPORTS_PER_SOL;

  if (!isOwner) return null;

  const handleDeposit = async () => {
    const amtNum = parseFloat(amount);
    if (!amtNum || amtNum <= 0) { toast.error("Укажите сумму"); return; }
    setLoading(true);
    try {
      const tx = await depositYield(asset, amtNum);
      toast.success("Доход внесён!");
      setAmount("");
      onSuccess();
    } catch (e: any) { console.error(e); toast.error(e.message || "Ошибка"); }
    finally { setLoading(false); }
  };

  return (
    <div className="rounded-2xl border border-violet-500/10 bg-gradient-to-br from-violet-500/[0.03] to-blue-500/[0.03] p-6">
      <h3 className="mb-1.5 text-base font-semibold text-white flex items-center gap-2">
        <span className="h-7 w-7 rounded-lg bg-violet-500/10 flex items-center justify-center text-sm">⚡</span>
        Распределение дохода
      </h3>
      <p className="mb-4 text-sm text-zinc-500">
        Внесите доход от актива. Он распределится между держателями пропорционально их долям.
      </p>
      <div className="mb-4 rounded-xl bg-[#06060e]/60 border border-violet-500/5 p-4">
        <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-600">Всего распределено</div>
        <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{totalYieldSOL.toFixed(4)} SOL</div>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00" className="w-full rounded-xl border border-violet-500/10 bg-[#06060e]/60 px-4 py-3 pr-14 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-500/30 focus:ring-1 focus:ring-violet-500/10" />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-zinc-500">SOL</span>
        </div>
        <button onClick={handleDeposit} disabled={loading}
          className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 hover:shadow-lg hover:shadow-violet-500/20 disabled:opacity-50">
          {loading ? "..." : "Внести"}
        </button>
      </div>
    </div>
  );
};
