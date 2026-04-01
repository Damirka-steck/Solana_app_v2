"use client";

import { FC, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Asset } from "@/types";
import { useProgram } from "@/hooks/useProgram";
import toast from "react-hot-toast";

interface Props { asset: Asset; onSuccess: () => void; }

export const DeactivateButton: FC<Props> = ({ asset, onSuccess }) => {
  const { publicKey } = useWallet();
  const { deactivateAsset } = useProgram();
  const [loading, setLoading] = useState(false);

  const isOwner = publicKey?.equals(asset.owner);
  if (!isOwner || !asset.isActive) return null;

  const handleDeactivate = async () => {
    if (!confirm("Деактивировать актив? Это действие необратимо.\n\nУбедитесь что весь yield выплачен держателям.")) return;
    setLoading(true);
    try {
      await deactivateAsset(asset);
      toast.success("Актив деактивирован");
      onSuccess();
    } catch (e: any) {
      console.error(e);
      if (e.message?.includes("YieldNotClaimed")) {
        toast.error("Невозможно деактивировать: есть невыплаченный yield");
      } else {
        toast.error((e.message || "Ошибка").slice(0, 100));
      }
    } finally { setLoading(false); }
  };

  return (
    <button onClick={handleDeactivate} disabled={loading}
      className="w-full rounded-xl border border-red-500/10 bg-red-500/5 py-3 text-xs font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-40">
      {loading ? "Деактивация..." : "⚠️ Деактивировать актив"}
    </button>
  );
};
