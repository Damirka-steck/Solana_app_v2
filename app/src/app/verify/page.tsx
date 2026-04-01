"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/hooks/useProgram";
import { Asset, Platform } from "@/types";
import { LAMPORTS_PER_SOL } from "@/lib/constants";
import { getIPFSUrl } from "@/lib/ipfs";
import { validateIIN, validateBIN, detectType } from "@/lib/validation";
import { verifyLandRecord } from "@/lib/egov";
import toast from "react-hot-toast";

const TYPE_LABELS: Record<string, string> = {
  real_estate: "Недвижимость", bond: "Облигации", commodity: "Товары",
  energy: "Энергия", equipment: "Оборудование", art: "Искусство", other: "Другое",
};

interface AutoCheck {
  label: string;
  status: "pending" | "pass" | "fail" | "checking";
  detail: string;
}

function extractIPFSCID(pd: string): string | null { const m = pd.match(/IPFS:(\S+)/); return m ? m[1] : null; }
function extractIdentifier(pd: string): string | null { for (const p of pd.split("|").map(s => s.trim())) { if (/^\d{12}$/.test(p)) return p; } return null; }
function extractCadastral(pd: string): string | null { const m = pd.match(/KN:([\S]+)/); return m ? m[1] : null; }

export default function VerifyPage() {
  const { publicKey } = useWallet();
  const { program, fetchAllAssets, fetchPlatform, verifyAsset, initPlatform } = useProgram();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [loading, setLoading] = useState(true);
  const [checks, setChecks] = useState<Record<string, AutoCheck[]>>({});
  const [verifyStatus, setVerifyStatus] = useState<Record<string, "idle" | "checking" | "verifying" | "done" | "rejected">>({});
  const processedRef = useRef<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    if (!program) return;
    setLoading(true);
    const p = await fetchPlatform();
    setPlatform(p);
    const all = await fetchAllAssets();
    setAssets(all.filter((a) => !a.isVerified));
    setLoading(false);
  }, [program, fetchPlatform, fetchAllAssets]);

  useEffect(() => { loadData(); }, [loadData]);

  // Автозапуск проверок для каждого актива при загрузке
  const runAutoCheck = useCallback(async (asset: Asset) => {
    const key = asset.publicKey.toString();
    if (processedRef.current.has(key)) return;
    processedRef.current.add(key);

    setVerifyStatus(prev => ({ ...prev, [key]: "checking" }));

    const results: AutoCheck[] = [
      { label: "Метаданные актива", status: "checking", detail: "" },
      { label: "Документ на IPFS", status: "checking", detail: "" },
      { label: "SHA-256 хеш on-chain", status: "checking", detail: "" },
      { label: "ИИН/БИН валидация", status: "checking", detail: "" },
      { label: "Реестр eGov.kz", status: "checking", detail: "" },
    ];
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // 1
    await new Promise(r => setTimeout(r, 400));
    const hasMeta = asset.name?.length > 0 && asset.description?.length > 0 && asset.assetType?.length > 0 && asset.proofDetails?.length > 0;
    results[0] = { label: "Метаданные актива", status: hasMeta ? "pass" : "fail", detail: hasMeta ? "Все поля заполнены" : "Обязательные поля отсутствуют" };
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // 2
    await new Promise(r => setTimeout(r, 500));
    const cid = extractIPFSCID(asset.proofDetails);
    if (cid) {
      try {
        const res = await fetch(getIPFSUrl(cid), { method: "HEAD" });
        results[1] = { label: "Документ на IPFS", status: res.ok ? "pass" : "fail", detail: res.ok ? "Доступен: " + cid.slice(0, 16) + "..." : "Недоступен" };
      } catch { results[1] = { label: "Документ на IPFS", status: "fail", detail: "Ошибка IPFS" }; }
    } else { results[1] = { label: "Документ на IPFS", status: "fail", detail: "CID не найден" }; }
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // 3
    await new Promise(r => setTimeout(r, 300));
    const hasHash = asset.proofDocumentHash?.length >= 32;
    results[2] = { label: "SHA-256 хеш on-chain", status: hasHash ? "pass" : "fail", detail: hasHash ? "Записан: " + asset.proofDocumentHash.slice(0, 20) + "..." : "Отсутствует" };
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // 4
    await new Promise(r => setTimeout(r, 400));
    const id = extractIdentifier(asset.proofDetails);
    if (id) {
      const t = detectType(id);
      const v = t === "iin" ? validateIIN(id) : t === "bin" ? validateBIN(id) : null;
      results[3] = { label: "ИИН/БИН валидация", status: v?.valid ? "pass" : "fail", detail: v?.valid ? v.info || "OK" : v?.error || "Ошибка" };
    } else { results[3] = { label: "ИИН/БИН валидация", status: "fail", detail: "Не найден" }; }
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // 5
    await new Promise(r => setTimeout(r, 400));
    const cadastral = extractCadastral(asset.proofDetails);
    if (cadastral) {
      try {
        const eg = await verifyLandRecord(cadastral);
        results[4] = { label: "Реестр eGov.kz", status: eg.found ? "pass" : "fail", detail: eg.message };
      } catch { results[4] = { label: "Реестр eGov.kz", status: "fail", detail: "Ошибка запроса" }; }
    } else { results[4] = { label: "Реестр eGov.kz", status: "pending", detail: "Не указан (опционально)" }; }
    setChecks(prev => ({ ...prev, [key]: [...results] }));

    // AUTO-DECISION
    const criticalPass = results.slice(0, 4).every(c => c.status === "pass");

    if (criticalPass) {
      await new Promise(r => setTimeout(r, 600));
      setVerifyStatus(prev => ({ ...prev, [key]: "verifying" }));
      try {
        await verifyAsset(asset, true);
        setVerifyStatus(prev => ({ ...prev, [key]: "done" }));
        toast.success(asset.name + " — автоматически верифицирован!");
      } catch (e: any) {
        console.error(e);
        setVerifyStatus(prev => ({ ...prev, [key]: "rejected" }));
        toast.error("Ошибка on-chain: " + (e.message || "").slice(0, 80));
      }
    } else {
      setVerifyStatus(prev => ({ ...prev, [key]: "rejected" }));
    }
  }, [verifyAsset]);

  // Автозапуск при появлении активов
  useEffect(() => {
    if (!platform || !publicKey || !publicKey.equals(platform.verifier)) return;
    assets.forEach(asset => {
      const key = asset.publicKey.toString();
      if (!processedRef.current.has(key)) {
        runAutoCheck(asset);
      }
    });
  }, [assets, platform, publicKey, runAutoCheck]);

  const handleInitPlatform = async () => {
    try { await initPlatform(); toast.success("Платформа инициализирована!"); loadData(); }
    catch (e: any) { toast.error((e.message || "Ошибка").slice(0, 100)); }
  };

  const isVerifier = platform && publicKey && publicKey.equals(platform.verifier);

  if (!publicKey) return (
    <div className="mx-auto max-w-4xl px-6 py-24 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">🔐</div>
      <p className="text-lg font-semibold text-white">Подключите кошелёк</p>
    </div>
  );
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" /></div>;
  if (!platform) return (
    <div className="mx-auto max-w-2xl px-6 py-20 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 flex items-center justify-center text-2xl">⚙️</div>
      <p className="mb-2 text-lg font-semibold text-white">Платформа не инициализирована</p>
      <button onClick={handleInitPlatform} className="mt-4 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3 text-sm font-bold text-white hover:opacity-90">Инициализировать</button>
    </div>
  );
  if (!isVerifier) return (
    <div className="mx-auto max-w-2xl px-6 py-20 text-center">
      <div className="mb-4 mx-auto h-16 w-16 rounded-2xl bg-red-500/10 flex items-center justify-center text-2xl">🚫</div>
      <p className="mb-2 text-lg font-semibold text-white">Нет доступа</p>
    </div>
  );

  const verified = Object.values(verifyStatus).filter(s => s === "done").length;
  const rejected = Object.values(verifyStatus).filter(s => s === "rejected").length;
  const inProgress = Object.values(verifyStatus).filter(s => s === "checking" || s === "verifying").length;

  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-white">Автоматическая верификация</h1>
          <div className="rounded-full bg-blue-500/10 border border-blue-500/10 px-3 py-1 text-xs text-blue-400 font-medium">🤖 Full Auto</div>
        </div>
        <p className="text-sm text-zinc-500 mb-4">Проверка и подтверждение активов происходит автоматически без участия человека</p>

        {/* Progress bar */}
        {assets.length > 0 && (
          <div className="rounded-xl bg-[#0d0d1a] border border-violet-500/5 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-zinc-500">Обработка активов</span>
              <span className="text-xs text-white font-medium">{verified + rejected}/{assets.length}</span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.03] overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-1000"
                style={{ width: `${((verified + rejected) / Math.max(assets.length, 1)) * 100}%` }} />
            </div>
            <div className="flex gap-4 mt-2">
              {inProgress > 0 && <span className="text-[10px] text-violet-400">⟳ Проверка: {inProgress}</span>}
              {verified > 0 && <span className="text-[10px] text-emerald-400">✓ Верифицировано: {verified}</span>}
              {rejected > 0 && <span className="text-[10px] text-red-400">✗ Отклонено: {rejected}</span>}
            </div>
          </div>
        )}
      </div>

      {assets.length === 0 ? (
        <div className="rounded-2xl border border-violet-500/5 bg-[#0d0d1a] py-16 text-center">
          <div className="mb-3 text-3xl">✅</div>
          <p className="text-sm font-semibold text-white">Нет активов для проверки</p>
        </div>
      ) : (
        <div className="space-y-4">
          {assets.map((asset) => {
            const key = asset.publicKey.toString();
            const assetChecks = checks[key] || [];
            const status = verifyStatus[key] || "idle";
            const passCount = assetChecks.filter(c => c.status === "pass").length;
            const totalChecks = assetChecks.length;

            return (
              <div key={key} className={`rounded-2xl border bg-[#0d0d1a] p-5 transition-all duration-700 ${
                status === "done" ? "border-emerald-500/20" : status === "rejected" ? "border-red-500/20" : "border-violet-500/5"
              }`}>
                {/* Header row */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">{asset.name}</h3>
                    <span className="text-[10px] text-zinc-600">{TYPE_LABELS[asset.assetType] || asset.assetType}</span>
                  </div>
                  <div>
                    {status === "done" && <span className="rounded-full bg-emerald-500/10 border border-emerald-500/10 px-2.5 py-0.5 text-[10px] text-emerald-400 font-bold">✓ ВЕРИФИЦИРОВАН</span>}
                    {status === "rejected" && <span className="rounded-full bg-red-500/10 border border-red-500/10 px-2.5 py-0.5 text-[10px] text-red-400 font-bold">✗ ОТКЛОНЁН</span>}
                    {status === "verifying" && <span className="rounded-full bg-blue-500/10 border border-blue-500/10 px-2.5 py-0.5 text-[10px] text-blue-400 font-bold flex items-center gap-1"><span className="h-2 w-2 animate-spin rounded-full border border-blue-400 border-t-transparent" />ON-CHAIN...</span>}
                    {status === "checking" && <span className="rounded-full bg-violet-500/10 border border-violet-500/10 px-2.5 py-0.5 text-[10px] text-violet-400 font-bold flex items-center gap-1"><span className="h-2 w-2 animate-spin rounded-full border border-violet-400 border-t-transparent" />ПРОВЕРКА...</span>}
                    {status === "idle" && <span className="rounded-full bg-zinc-500/10 border border-zinc-500/10 px-2.5 py-0.5 text-[10px] text-zinc-500">ОЖИДАНИЕ</span>}
                  </div>
                </div>

                {/* Checks */}
                {assetChecks.length > 0 && (
                  <div className="space-y-1.5">
                    {assetChecks.map((check, i) => (
                      <div key={i} className="flex items-center gap-2.5 py-1">
                        <div className="flex-shrink-0 w-4 text-center">
                          {check.status === "pass" && <span className="text-emerald-400 text-xs">✓</span>}
                          {check.status === "fail" && <span className="text-red-400 text-xs">✗</span>}
                          {check.status === "checking" && <div className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-violet-500 border-t-transparent mx-auto" />}
                          {check.status === "pending" && <span className="text-zinc-600 text-xs">—</span>}
                        </div>
                        <span className={`text-xs ${check.status === "pass" ? "text-emerald-400" : check.status === "fail" ? "text-red-400" : check.status === "checking" ? "text-violet-400" : "text-zinc-500"}`}>
                          {check.label}
                        </span>
                        <span className="text-[10px] text-zinc-600 truncate">{check.detail}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Auto-decision message */}
                {status === "done" && (
                  <div className="mt-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10 px-3 py-2 text-[11px] text-emerald-400 text-center">
                    Проверки пройдены ({passCount}/{totalChecks}) → транзакция verify_asset отправлена автоматически
                  </div>
                )}
                {status === "rejected" && (
                  <div className="mt-3 rounded-lg bg-red-500/5 border border-red-500/10 px-3 py-2 text-[11px] text-red-400 text-center">
                    Критические проверки не пройдены ({passCount}/{totalChecks}) → актив отклонён автоматически
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8 rounded-xl bg-[#06060e]/40 border border-violet-500/5 p-5">
        <h3 className="text-sm font-bold text-white mb-2">🤖 Полная автоматизация</h3>
        <p className="text-xs text-zinc-500 leading-relaxed">
          При открытии страницы система автоматически запускает проверку всех ожидающих активов.
          Каждый актив проходит 5 проверок: метаданные, IPFS документ, SHA-256 хеш, ИИН/БИН контрольная сумма,
          реестр eGov.kz. Если 4 из 5 критических проверок пройдены — транзакция verify_asset отправляется on-chain
          автоматически. Человек не участвует в принятии решения.
        </p>
      </div>
    </div>
  );
}
