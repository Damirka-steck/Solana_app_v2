"use client";

import { FC } from "react";
import { Asset } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";

interface Props { asset: Asset; }

export const TokenMetadata: FC<Props> = ({ asset }) => {
  if (!asset.isActive || !asset.mint) return null;

  const symbol = "RY-" + asset.name.slice(0, 5).toUpperCase().replace(/[^A-Z0-9]/g, "");

  return (
    <div className="rounded-xl border border-blue-500/5 bg-blue-500/[0.02] p-4">
      <div className="text-[10px] text-blue-400 uppercase tracking-wider font-semibold mb-2">Информация о токене</div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-[#06060e]/40 p-2">
          <div className="text-[10px] text-zinc-600">Название</div>
          <div className="text-xs text-white font-medium">RealYield: {asset.name}</div>
        </div>
        <div className="rounded-lg bg-[#06060e]/40 p-2">
          <div className="text-[10px] text-zinc-600">Символ</div>
          <div className="text-xs text-white font-mono">{symbol}</div>
        </div>
        <div className="rounded-lg bg-[#06060e]/40 p-2">
          <div className="text-[10px] text-zinc-600">Стандарт</div>
          <div className="text-xs text-white">SPL Token</div>
        </div>
        <div className="rounded-lg bg-[#06060e]/40 p-2">
          <div className="text-[10px] text-zinc-600">Decimals</div>
          <div className="text-xs text-white">0 (целые доли)</div>
        </div>
      </div>
      <a href={"https://explorer.solana.com/address/" + asset.mint.toString() + "?cluster=devnet"}
        target="_blank" rel="noopener noreferrer"
        className="mt-2 inline-flex text-[10px] text-violet-400 hover:text-violet-300 transition">
        Посмотреть в Solana Explorer →
      </a>
    </div>
  );
};
