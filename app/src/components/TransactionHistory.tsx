"use client";

import { FC, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { AssetTransaction, fetchAssetTransactions, fetchWalletTransactions, getTypeColor } from "@/lib/transactions";
import { LAMPORTS_PER_SOL } from "@/lib/constants";

interface Props {
  pubkey: PublicKey;
  mode: "asset" | "wallet";
  title?: string;
}

const TYPE_ICONS: Record<string, string> = {
  create: "🏗️", buy: "🛒", yield_deposit: "💰", yield_claim: "🎁",
  sell_order: "📤", execute_order: "🤝", verify: "✅", unknown: "📋",
};

const TYPE_COLORS: Record<string, string> = {
  violet: "bg-violet-500/10 text-violet-400 border-violet-500/10",
  blue: "bg-blue-500/10 text-blue-400 border-blue-500/10",
  amber: "bg-amber-500/10 text-amber-400 border-amber-500/10",
  emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/10",
  orange: "bg-orange-500/10 text-orange-400 border-orange-500/10",
  cyan: "bg-cyan-500/10 text-cyan-400 border-cyan-500/10",
  indigo: "bg-indigo-500/10 text-indigo-400 border-indigo-500/10",
  zinc: "bg-zinc-500/10 text-zinc-400 border-zinc-500/10",
};

export const TransactionHistory: FC<Props> = ({ pubkey, mode, title }) => {
  const { connection } = useConnection();
  const [txs, setTxs] = useState<AssetTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = mode === "asset"
        ? await fetchAssetTransactions(connection, pubkey, 20)
        : await fetchWalletTransactions(connection, pubkey, 30);
      setTxs(data);
      setLoading(false);
    };
    load();
  }, [connection, pubkey, mode]);

  const displayed = expanded ? txs : txs.slice(0, 5);

  return (
    <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <span className="h-6 w-6 rounded-lg bg-violet-500/10 flex items-center justify-center text-xs">📋</span>
          {title || "История транзакций"}
        </h3>
        <span className="text-[10px] text-zinc-600">{txs.length} транзакций</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      ) : txs.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-xs text-zinc-500">Нет транзакций</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {displayed.map((tx) => {
              const color = getTypeColor(tx.type);
              const colorClass = TYPE_COLORS[color] || TYPE_COLORS.zinc;
              const icon = TYPE_ICONS[tx.type] || "📋";
              const time = tx.blockTime ? new Date(tx.blockTime * 1000) : null;

              return (
                <div key={tx.signature} className="flex items-center gap-3 rounded-xl bg-[#06060e]/40 border border-violet-500/[0.03] p-3 transition hover:border-violet-500/10">
                  <div className="text-base">{icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colorClass}`}>
                        {tx.description}
                      </span>
                      {!tx.success && (
                        <span className="rounded-full bg-red-500/10 border border-red-500/10 px-2 py-0.5 text-[10px] text-red-400">Failed</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <a href={`https://explorer.solana.com/tx/${tx.signature}?cluster=devnet`}
                        target="_blank" rel="noopener noreferrer"
                        className="text-[10px] text-zinc-600 font-mono hover:text-violet-400 transition truncate">
                        {tx.signature.slice(0, 20)}...
                      </a>
                      {tx.from && (
                        <span className="text-[10px] text-zinc-700">от {tx.from.slice(0, 8)}...</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    {tx.amount && tx.amount > 10000 && (
                      <div className="text-xs font-bold text-white">
                        {(tx.amount / LAMPORTS_PER_SOL).toFixed(4)} SOL
                      </div>
                    )}
                    {time && (
                      <div className="text-[10px] text-zinc-600">
                        {time.toLocaleDateString("ru", { day: "numeric", month: "short" })}{" "}
                        {time.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {txs.length > 5 && (
            <button onClick={() => setExpanded(!expanded)}
              className="w-full mt-3 rounded-xl border border-violet-500/5 py-2 text-xs text-zinc-500 transition hover:bg-violet-500/5 hover:text-violet-400">
              {expanded ? "Свернуть" : `Показать все (${txs.length})`}
            </button>
          )}
        </>
      )}
    </div>
  );
};
