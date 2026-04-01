export function validateIIN(iin: string): { valid: boolean; error?: string; info?: string } {
  const clean = iin.replace(/\s/g, "");
  if (!/^\d{12}$/.test(clean)) return { valid: false, error: "ИИН должен содержать 12 цифр" };
  const d = clean.split("").map(Number);
  const month = parseInt(clean.substring(2, 4));
  const day = parseInt(clean.substring(4, 6));
  const cc = d[6];
  if (month < 1 || month > 12) return { valid: false, error: "Некорректный месяц" };
  if (day < 1 || day > 31) return { valid: false, error: "Некорректный день" };
  if (cc < 1 || cc > 6) return { valid: false, error: "Некорректный код века" };
  let century = cc <= 2 ? 18 : cc <= 4 ? 19 : 20;
  const year = century * 100 + parseInt(clean.substring(0, 2));
  const gender = cc % 2 === 1 ? "муж." : "жен.";
  const w1 = [1,2,3,4,5,6,7,8,9,10,11], w2 = [3,4,5,6,7,8,9,10,11,1,2];
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += d[i] * w1[i];
  let ctrl = sum % 11;
  if (ctrl === 10) { sum = 0; for (let i = 0; i < 11; i++) sum += d[i] * w2[i]; ctrl = sum % 11; if (ctrl === 10) return { valid: false, error: "Ошибка контрольной суммы" }; }
  if (ctrl !== d[11]) return { valid: false, error: "Контрольная сумма не совпадает" };
  return { valid: true, info: "ИИН валиден. " + day + "." + String(month).padStart(2,"0") + "." + year + ", " + gender };
}

export function validateBIN(bin: string): { valid: boolean; error?: string; info?: string } {
  const clean = bin.replace(/\s/g, "");
  if (!/^\d{12}$/.test(clean)) return { valid: false, error: "БИН должен содержать 12 цифр" };
  const d = clean.split("").map(Number);
  const month = parseInt(clean.substring(2, 4));
  if (month < 1 || month > 12) return { valid: false, error: "Некорректный месяц" };
  const tc = d[4];
  if (![4,5,6].includes(tc)) return { valid: false, error: "Некорректный тип (5-я цифра: 4, 5 или 6)" };
  const w1 = [1,2,3,4,5,6,7,8,9,10,11], w2 = [3,4,5,6,7,8,9,10,11,1,2];
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += d[i] * w1[i];
  let ctrl = sum % 11;
  if (ctrl === 10) { sum = 0; for (let i = 0; i < 11; i++) sum += d[i] * w2[i]; ctrl = sum % 11; if (ctrl === 10) return { valid: false, error: "Ошибка контрольной суммы" }; }
  if (ctrl !== d[11]) return { valid: false, error: "Контрольная сумма не совпадает" };
  const types: Record<number,string> = { 4: "ИП", 5: "Юрлицо", 6: "Филиал" };
  const y = parseInt(clean.substring(0,2)); const fy = y > 50 ? 1900+y : 2000+y;
  return { valid: true, info: "БИН валиден. " + types[tc] + ", рег: " + String(month).padStart(2,"0") + "." + fy };
}

export function validateCadastral(num: string): { valid: boolean; error?: string; info?: string } {
  const clean = num.replace(/\s/g, "");
  if (!/^[\d:.\-/]{5,30}$/.test(clean)) return { valid: false, error: "Формат: цифры и разделители (: . - /)" };
  const parts = clean.split(/[:.\-/]+/).filter(Boolean);
  if (parts.length < 3) return { valid: false, error: "Минимум 3 секции (пр: 05-078-007-052)" };
  return { valid: true, info: "Формат корректен (" + parts.length + " секций)" };
}

export function detectType(v: string): "iin" | "bin" | "cadastral" | "unknown" {
  const c = v.replace(/\s/g, "");
  if (/^\d{12}$/.test(c)) { return [4,5,6].includes(parseInt(c[4])) ? "bin" : "iin"; }
  if (/[:.\-/]/.test(c)) return "cadastral";
  return "unknown";
}

export function validateIdentifier(v: string): { valid: boolean; type: string; error?: string; info?: string } {
  const t = detectType(v);
  if (t === "iin") { const r = validateIIN(v); return { ...r, type: "ИИН" }; }
  if (t === "bin") { const r = validateBIN(v); return { ...r, type: "БИН" }; }
  if (t === "cadastral") { const r = validateCadastral(v); return { ...r, type: "Кадастровый номер" }; }
  return { valid: false, type: "Неизвестный", error: "Введите ИИН, БИН или кадастровый номер" };
}
