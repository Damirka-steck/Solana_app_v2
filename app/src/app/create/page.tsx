"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/hooks/useProgram";
import toast from "react-hot-toast";

export default function CreateAssetPage() {
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const { createAsset } = useProgram();
  const [form, setForm] = useState({ name: "", description: "", imageUrl: "", totalShares: "", pricePerShare: "" });
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => { const t = setTimeout(() => setReady(true), 500); return () => clearTimeout(t); }, []);
  const updateField = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    if (!publicKey || !connected) { toast.error("Подключите кошелёк"); return; }
    if (!form.name || !form.totalShares || !form.pricePerShare) { toast.error("Заполните обязательные поля"); return; }
    if (Buffer.from(form.name).length > 32) { toast.error("Название: макс. 32 байта"); return; }
    setLoading(true);
    try {
      const { tx, assetPDA } = await createAsset({ name: form.name, description: form.description || "Без описания", imageUrl: form.imageUrl || "", totalShares: parseInt(form.totalShares), pricePerShare: parseFloat(form.pricePerShare) });
      toast.success("Актив создан!");
      router.push("/asset/" + assetPDA.toString());
    } catch (e: any) { console.error("Create error:", e); toast.error((e.message || "Ошибка").slice(0, 100)); }
    finally { setLoading(false); }
  };

  if (ready && !connected) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔐</div>
        <p className="text-lg font-semibold text-white">Подключите кошелёк</p>
      </div>
    );
  }

  const inputClass = "w-full rounded-xl border border-violet-500/10 bg-[#06060e]/60 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-500/30 focus:ring-1 focus:ring-violet-500/10";

  return (
    <div className="mx-auto max-w-2xl px-6 py-14">
      <div className="mb-8">
        <h1 className="mb-2 text-2xl font-bold text-white">Создать актив</h1>
        <p className="text-sm text-zinc-500">Токенизируйте актив, установите количество долей и цену</p>
      </div>
      <div className="space-y-5 rounded-2xl border border-violet-500/5 bg-[#0d0d1a] p-7">
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Название <span className="text-violet-400">*</span></label>
          <input type="text" value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Apartment-1" maxLength={32} className={inputClass} />
          <div className="mt-1 text-right text-xs text-zinc-600">{form.name.length}/32</div>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Описание</label>
          <textarea value={form.description} onChange={(e) => updateField("description", e.target.value)} placeholder="Описание актива" maxLength={128} rows={3} className={inputClass + " resize-none"} />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Изображение (URL)</label>
          <input type="url" value={form.imageUrl} onChange={(e) => updateField("imageUrl", e.target.value)} placeholder="https://..." className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">Долей <span className="text-violet-400">*</span></label>
            <input type="number" min="1" value={form.totalShares} onChange={(e) => updateField("totalShares", e.target.value)} placeholder="100" className={inputClass} />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">Цена (SOL) <span className="text-violet-400">*</span></label>
            <input type="number" step="0.01" min="0.001" value={form.pricePerShare} onChange={(e) => updateField("pricePerShare", e.target.value)} placeholder="0.5" className={inputClass} />
          </div>
        </div>
        {form.totalShares && form.pricePerShare && (
          <div className="rounded-xl bg-gradient-to-r from-blue-500/[0.03] to-violet-500/[0.03] border border-violet-500/10 p-4">
            <div className="text-xs text-violet-400 mb-3 font-semibold uppercase tracking-wider">Итого</div>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div><div className="text-xl font-bold text-white">{form.totalShares}</div><div className="text-[10px] text-zinc-500 uppercase tracking-wider mt-0.5">долей</div></div>
              <div><div className="text-xl font-bold text-white">{form.pricePerShare}</div><div className="text-[10px] text-zinc-500 uppercase tracking-wider mt-0.5">SOL / доля</div></div>
              <div><div className="text-xl font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{(parseInt(form.totalShares) * parseFloat(form.pricePerShare)).toFixed(2)}</div><div className="text-[10px] text-zinc-500 uppercase tracking-wider mt-0.5">SOL всего</div></div>
            </div>
          </div>
        )}
        <button onClick={handleSubmit} disabled={loading || !connected}
          className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 py-4 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-xl hover:shadow-violet-500/20 disabled:opacity-40">
          {loading ? "Создание..." : !connected ? "Подключите кошелёк" : "Создать и токенизировать"}
        </button>
      </div>
    </div>
  );
}
