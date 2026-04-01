export interface EgovLandRecord {
  id: string;
  cadastreNumber: string;
  rca: string;
  fullPathRus: string;
  fullPathKaz: string;
  number: string;
  actual: string;
  modified: string;
}

function mapRecords(data: any[]): EgovLandRecord[] {
  return data.map((item: any) => ({
    id: item.id || "", cadastreNumber: item.cadastre_number || "",
    rca: item.rca || "", fullPathRus: item.full_path_rus || "",
    fullPathKaz: item.full_path_kaz || "", number: item.number || "",
    actual: item.actual || "", modified: item.modified || "",
  }));
}

export async function searchByCadastralNumber(cadastralNumber: string): Promise<EgovLandRecord[]> {
  try {
    const res = await fetch("/api/egov?cadastral=" + encodeURIComponent(cadastralNumber));
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return mapRecords(data);
  } catch (e) { console.error("eGov error:", e); return []; }
}

export async function searchByAddress(address: string): Promise<EgovLandRecord[]> {
  try {
    const res = await fetch("/api/egov?address=" + encodeURIComponent(address));
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return mapRecords(data);
  } catch (e) { console.error("eGov error:", e); return []; }
}

export async function verifyLandRecord(cadastralNumber: string): Promise<{
  found: boolean; record?: EgovLandRecord; message: string;
}> {
  if (!cadastralNumber || cadastralNumber.trim().length < 5) {
    return { found: false, message: "Кадастровый номер слишком короткий" };
  }
  const results = await searchByCadastralNumber(cadastralNumber.trim());
  if (results.length === 0) {
    return { found: false, message: "Участок не найден в реестре eGov" };
  }
  const exact = results.find(r =>
    r.cadastreNumber.replace(/\s/g, "").toLowerCase() === cadastralNumber.replace(/\s/g, "").toLowerCase()
  );
  if (exact) {
    return { found: true, record: exact, message: "Найден в государственном реестре: " + exact.fullPathRus };
  }
  return { found: true, record: results[0], message: "Похожее совпадение: " + results[0].fullPathRus };
}
