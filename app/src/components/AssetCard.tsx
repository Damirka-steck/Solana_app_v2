"use client";

import { FC } from "react";
import Link from "next/link";
import { Asset } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";

const TYPE_LABELS: Record<string, string> = {
  real_estate: "Недвижимость", bond: "Облигации", commodity: "Товары",
  energy: "Энергия", equipment: "Оборудование", art: "Искусство", other: "Другое",
};

interface Props { asset: Asset; }

export const AssetCard: FC<Props> = ({ asset }) => {
  const priceSOL = asset.pricePerShare / LAMPORTS_PER_SOL;
  const progress = (asset.sharesSold / asset.totalShares) * 100;
  const yieldSOL = asset.totalYieldDistributed / LAMPORTS_PER_SOL;

  return (
    <Link href={`/asset/${asset.publicKey.toString()}`}>
      <div className="group relative overflow-hidden rounded-2xl border border-violet-500/5 bg-[#0d0d1a] transition-all duration-300 hover:border-violet-500/15 hover:shadow-xl hover:shadow-violet-500/5 hover:-translate-y-0.5">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/[0.02] to-violet-500/[0.02] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        <div className="relative h-48 overflow-hidden bg-gradient-to-br from-[#0f0f20] to-[#12122a]">
          {asset.imageUrl ? (
            <img src={asset.imageUrl} alt={asset.name} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
          ) : (
            <div className="flex h-full items-center justify-center">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🏢</div>
            </div>
          )}
          <div className="absolute right-3 top-3 flex gap-1.5">
            {asset.isVerified ? (
              <span className="rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm">✓ Верифицирован</span>
            ) : (
              <span className="rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm">⏳ Ожидает</span>
            )}
          </div>
          {yieldSOL > 0 && (
            <div className="absolute left-3 top-3">
              <span className="rounded-full bg-violet-500/20 border border-violet-500/20 px-2.5 py-1 text-[11px] font-semibold text-violet-300 backdrop-blur-sm">
                Yield: {yieldSOL.toFixed(2)} SOL
              </span>
            </div>
          )}
          {asset.assetType && (
            <div className="absolute left-3 bottom-3">
              <span className="rounded-full bg-black/50 border border-white/5 px-2.5 py-1 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
                {TYPE_LABELS[asset.assetType] || asset.assetType}
              </span>
            </div>
          )}
        </div>
        <div className="relative p-5">
          <h3 className="mb-1.5 text-[15px] font-semibold text-white truncate">{asset.name}</h3>
          <p className="mb-4 text-xs text-zinc-500 line-clamp-2 leading-relaxed">{asset.description}</p>
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-zinc-500">Продано</span>
              <span className="text-zinc-300 font-medium">{asset.sharesSold} / {asset.totalShares}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.03]">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-700" style={{ width: `${Math.min(progress, 100)}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-white/[0.03]">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-600 mb-0.5">Цена доли</div>
              <div className="text-sm font-bold text-white">{priceSOL} SOL</div>
            </div>
            <div className="rounded-lg bg-gradient-to-r from-blue-500/10 to-violet-500/10 border border-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-300">
              Подробнее →
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};
