"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/hooks/useProgram";
import { uploadToIPFS } from "@/lib/ipfs";
import { validateIdentifier } from "@/lib/validation";
import { verifyLandRecord, EgovLandRecord } from "@/lib/egov";
import toast from "react-hot-toast";

const ASSET_TYPES = [
  { value: "real_estate", label: "Недвижимость" },
  { value: "bond", label: "Облигации" },
  { value: "commodity", label: "Товары / Сырьё" },
  { value: "energy", label: "Энергия" },
  { value: "equipment", label: "Оборудование" },
  { value: "art", label: "Искусство" },
  { value: "other", label: "Другое" },
];

export default function CreateAssetPage() {
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const { createAsset } = useProgram();
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    name: "", description: "", imageUrl: "", totalShares: "", pricePerShare: "",
    assetType: "real_estate", proofDocumentHash: "", proofDetails: "", proofCID: "",
    identifier: "", cadastralNumber: "",
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [ready, setReady] = useState(false);
  const [idValidation, setIdValidation] = useState<{ valid: boolean; type: string; error?: string; info?: string } | null>(null);
  const [egovResult, setEgovResult] = useState<{ found: boolean; record?: EgovLandRecord; message: string } | null>(null);
  const [egovLoading, setEgovLoading] = useState(false);

  useEffect(() => { const t = setTimeout(() => setReady(true), 500); return () => clearTimeout(t); }, []);
  const updateField = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  // Валидация ИИН/БИН при вводе
  const handleIdentifierChange = (value: string) => {
    updateField("identifier", value);
    if (value.replace(/\s/g, "").length >= 10) {
      const result = validateIdentifier(value);
      setIdValidation(result);
    } else {
      setIdValidation(null);
    }
  };

  // Проверка кадастрового номера через eGov
  const handleCadastralCheck = async () => {
    if (!form.cadastralNumber) { toast.error("Введите кадастровый номер"); return; }
    setEgovLoading(true);
    setEgovResult(null);
    try {
      const result = await verifyLandRecord(form.cadastralNumber);
      setEgovResult(result);
      if (result.found) toast.success("Участок найден в реестре eGov!");
      else toast.error("Участок не найден");
    } catch (e) { toast.error("Ошибка проверки eGov"); }
    finally { setEgovLoading(false); }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error("Макс. 10MB"); return; }
    setUploading(true); setFileName(file.name);
    try {
      const { cid, hash } = await uploadToIPFS(file);
      setForm((prev) => ({ ...prev, proofDocumentHash: hash.slice(0, 64), proofCID: cid }));
      toast.success("Документ загружен на IPFS!");
    } catch (e: any) { toast.error("Ошибка загрузки"); setFileName(""); }
    finally { setUploading(false); }
  };

  const handleSubmit = async () => {
    if (!publicKey || !connected) { toast.error("Подключите кошелёк"); return; }
    if (!form.name || !form.totalShares || !form.pricePerShare) { toast.error("Заполните обязательные поля"); return; }
    if (Buffer.from(form.name).length > 32) { toast.error("Название: макс. 32 байта"); return; }
    if (!form.identifier && !form.cadastralNumber) { toast.error("Укажите ИИН/БИН или кадастровый номер"); return; }
    if (form.identifier && idValidation && !idValidation.valid) { toast.error("ИИН/БИН невалиден"); return; }

    setLoading(true);
    try {
      const proofParts = [];
      if (form.identifier) proofParts.push(form.identifier);
      if (form.cadastralNumber) proofParts.push("KN:" + form.cadastralNumber);
      if (form.proofCID) proofParts.push("IPFS:" + form.proofCID);
      if (egovResult?.found) proofParts.push("eGov:OK");
      const proofDetails = proofParts.join(" | ").slice(0, 128);

      const { tx, assetPDA } = await createAsset({
        name: form.name, description: form.description || "Без описания",
        imageUrl: form.imageUrl || "", totalShares: parseInt(form.totalShares),
        pricePerShare: parseFloat(form.pricePerShare), assetType: form.assetType,
        proofDocumentHash: form.proofDocumentHash || "", proofDetails,
      });
      toast.success("Актив создан!");
      router.push("/asset/" + assetPDA.toString());
    } catch (e: any) { console.error(e); toast.error((e.message || "Ошибка").slice(0, 100)); }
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

  const ic = "w-full rounded-xl border border-violet-500/10 bg-[#06060e]/60 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-500/30 focus:ring-1 focus:ring-violet-500/10";

  return (
    <div className="mx-auto max-w-2xl px-6 py-14">
      <div className="mb-8">
        <h1 className="mb-2 text-2xl font-bold text-white">Создать актив</h1>
        <p className="text-sm text-zinc-500">Токенизируйте актив с автоматической проверкой через государственные реестры</p>
      </div>

      <div className="space-y-5 rounded-2xl border border-violet-500/5 bg-[#0d0d1a] p-7">
        {/* Basic fields */}
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Название <span className="text-violet-400">*</span></label>
          <input type="text" value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Apartment-1" maxLength={32} className={ic} />
          <div className="mt-1 text-right text-xs text-zinc-600">{form.name.length}/32</div>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Описание</label>
          <textarea value={form.description} onChange={(e) => updateField("description", e.target.value)} placeholder="Описание актива" maxLength={128} rows={2} className={ic + " resize-none"} />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-300">Изображение (URL)</label>
          <input type="url" value={form.imageUrl} onChange={(e) => updateField("imageUrl", e.target.value)} placeholder="https://..." className={ic} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">Долей <span className="text-violet-400">*</span></label>
            <input type="number" min="1" value={form.totalShares} onChange={(e) => updateField("totalShares", e.target.value)} placeholder="100" className={ic} />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">Цена (SOL) <span className="text-violet-400">*</span></label>
            <input type="number" step="0.01" min="0.001" value={form.pricePerShare} onChange={(e) => updateField("pricePerShare", e.target.value)} placeholder="0.5" className={ic} />
          </div>
        </div>

        {/* PROOF-OF-ASSET */}
        <div className="border-t border-violet-500/5 pt-5">
          <h3 className="mb-1.5 text-sm font-bold text-white flex items-center gap-2">
            <span className="h-6 w-6 rounded-lg bg-blue-500/10 flex items-center justify-center text-xs">🔒</span>
            Proof-of-Asset
          </h3>
          <p className="mb-4 text-xs text-zinc-500">Автоматическая проверка через ИИН/БИН валидацию и государственный реестр eGov</p>

          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-zinc-300">Тип актива <span className="text-violet-400">*</span></label>
              <select value={form.assetType} onChange={(e) => updateField("assetType", e.target.value)} className={ic + " cursor-pointer"}>
                {ASSET_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            {/* ИИН/БИН */}
            <div>
              <label className="mb-2 block text-sm font-medium text-zinc-300">ИИН или БИН владельца</label>
              <input type="text" value={form.identifier} onChange={(e) => handleIdentifierChange(e.target.value)}
                placeholder="123456789012" maxLength={12} className={ic} />
              {idValidation && (
                <div className={`mt-2 rounded-lg p-2.5 text-xs ${idValidation.valid
                  ? "bg-emerald-500/10 border border-emerald-500/10 text-emerald-400"
                  : "bg-red-500/10 border border-red-500/10 text-red-400"}`}>
                  {idValidation.valid ? "✓ " : "✗ "}{idValidation.valid ? idValidation.info : idValidation.error}
                  {idValidation.valid && <span className="ml-2 text-zinc-500">({idValidation.type})</span>}
                </div>
              )}
            </div>

            {/* Кадастровый номер + eGov проверка */}
            {form.assetType === "real_estate" && (
              <div>
                <label className="mb-2 block text-sm font-medium text-zinc-300">Кадастровый номер</label>
                <div className="flex gap-2">
                  <input type="text" value={form.cadastralNumber} onChange={(e) => { updateField("cadastralNumber", e.target.value); setEgovResult(null); }}
                    placeholder="05-078-007-052" className={ic} />
                  <button onClick={handleCadastralCheck} disabled={egovLoading || !form.cadastralNumber}
                    className="flex-shrink-0 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-3 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40">
                    {egovLoading ? "..." : "Проверить eGov"}
                  </button>
                </div>
                {egovResult && (
                  <div className={`mt-2 rounded-lg p-3 text-xs ${egovResult.found
                    ? "bg-emerald-500/10 border border-emerald-500/10"
                    : "bg-red-500/10 border border-red-500/10"}`}>
                    <div className={egovResult.found ? "text-emerald-400" : "text-red-400"}>
                      {egovResult.found ? "✓ " : "✗ "}{egovResult.message}
                    </div>
                    {egovResult.record && (
                      <div className="mt-2 space-y-1 text-zinc-400">
                        <div>📍 <span className="text-white">{egovResult.record.fullPathRus}</span></div>
                        {egovResult.record.rca && <div>RCA: <span className="text-white font-mono">{egovResult.record.rca}</span></div>}
                        {egovResult.record.modified && <div>Обновлено: <span className="text-white">{egovResult.record.modified}</span></div>}
                        <div className="mt-1.5 rounded-md bg-blue-500/5 border border-blue-500/10 p-2 text-blue-400">
                          🏛️ Данные из государственного реестра eGov.kz (data.egov.kz)
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* File upload */}
            <div>
              <label className="mb-2 block text-sm font-medium text-zinc-300">Документ подтверждения</label>
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={handleFileUpload} className="hidden" />
              <div onClick={() => fileRef.current?.click()}
                className={`rounded-xl border-2 border-dashed ${fileName ? "border-blue-500/30 bg-blue-500/[0.03]" : "border-violet-500/10 bg-[#06060e]/40"} p-4 text-center cursor-pointer transition hover:border-violet-500/20`}>
                {uploading ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                    <span className="text-sm text-zinc-400">Загрузка на IPFS...</span>
                  </div>
                ) : fileName ? (
                  <div>
                    <div className="text-sm text-blue-400 font-medium">✓ {fileName}</div>
                    <div className="text-[10px] text-zinc-500 font-mono mt-1">SHA-256: {form.proofDocumentHash.slice(0, 32)}...</div>
                  </div>
                ) : (
                  <div>
                    <div className="text-xl mb-1">📄</div>
                    <div className="text-sm text-zinc-400">Загрузить документ (PDF, JPG, PNG)</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Summary */}
        {form.totalShares && form.pricePerShare && (
          <div className="rounded-xl bg-gradient-to-r from-blue-500/[0.03] to-violet-500/[0.03] border border-violet-500/10 p-4">
            <div className="text-xs text-violet-400 mb-3 font-semibold uppercase tracking-wider">Итого</div>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div><div className="text-xl font-bold text-white">{form.totalShares}</div><div className="text-[10px] text-zinc-500 uppercase mt-0.5">долей</div></div>
              <div><div className="text-xl font-bold text-white">{form.pricePerShare}</div><div className="text-[10px] text-zinc-500 uppercase mt-0.5">SOL / доля</div></div>
              <div><div className="text-xl font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{(parseInt(form.totalShares) * parseFloat(form.pricePerShare)).toFixed(2)}</div><div className="text-[10px] text-zinc-500 uppercase mt-0.5">SOL всего</div></div>
            </div>
          </div>
        )}

        {/* Verification status */}
        <div className="rounded-xl bg-[#06060e]/40 border border-violet-500/5 p-4">
          <div className="text-xs font-bold text-zinc-300 mb-2">Статус проверок:</div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className={idValidation?.valid ? "text-emerald-400" : "text-zinc-600"}>{idValidation?.valid ? "✓" : "○"}</span>
              <span className={idValidation?.valid ? "text-emerald-400" : "text-zinc-500"}>ИИН/БИН валидация</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={egovResult?.found ? "text-emerald-400" : "text-zinc-600"}>{egovResult?.found ? "✓" : "○"}</span>
              <span className={egovResult?.found ? "text-emerald-400" : "text-zinc-500"}>Реестр eGov.kz</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={fileName ? "text-emerald-400" : "text-zinc-600"}>{fileName ? "✓" : "○"}</span>
              <span className={fileName ? "text-emerald-400" : "text-zinc-500"}>Документ на IPFS + SHA-256</span>
            </div>
          </div>
        </div>

        <button onClick={handleSubmit} disabled={loading || !connected}
          className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 py-4 text-sm font-bold text-white transition hover:opacity-90 hover:shadow-xl hover:shadow-violet-500/20 disabled:opacity-40">
          {loading ? "Создание..." : !connected ? "Подключите кошелёк" : "Создать и отправить на верификацию"}
        </button>
      </div>
    </div>
  );
}
