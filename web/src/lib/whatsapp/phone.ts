// Telefones no padrão internacional (E.164, guardado sem o "+": 5531999990001).
// Brasil: aceita com ou sem 55, com ou sem DDD formatado, zero de operadora etc.

export type PhoneResult = { ok: true; phone: string; display: string } | { ok: false; error: string };

const DDD_BR = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74,
  75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/** Formata para leitura: +55 (31) 99999-0001. */
export function formatPhone(phone: string) {
  if (phone.startsWith("55") && (phone.length === 12 || phone.length === 13)) {
    const ddd = phone.slice(2, 4);
    const n = phone.slice(4);
    return `+55 (${ddd}) ${n.slice(0, n.length - 4)}-${n.slice(-4)}`;
  }
  return `+${phone}`;
}

function brNational(n: string): PhoneResult {
  const ddd = Number(n.slice(0, 2));
  if (!DDD_BR.has(ddd)) return { ok: false, error: `DDD ${n.slice(0, 2)} não existe` };
  const local = n.slice(2);
  if (local.length === 9 && local[0] !== "9") return { ok: false, error: "Celular com 9 dígitos deve começar com 9" };
  if (local.length === 8 && !/[2-5]/.test(local[0])) return { ok: false, error: "Número incompleto (falta o 9 do celular?)" };
  const phone = `55${n}`;
  return { ok: true, phone, display: formatPhone(phone) };
}

/** Normaliza um telefone digitado ou vindo de planilha. defaultCountry: código do país sem "+". */
export function normalizePhone(raw: unknown, defaultCountry = "55"): PhoneResult {
  let s = String(raw ?? "").trim();
  if (!s) return { ok: false, error: "Telefone vazio" };
  // planilhas às vezes trazem número em notação científica (3,1999990001E+10)
  if (/^\d+([.,]\d+)?e\+?\d+$/i.test(s)) s = BigInt(Math.round(Number(s.replace(",", ".")))).toString();
  const plus = s.startsWith("+") || s.startsWith("00");
  let d = s.replace(/\D/g, "");
  if (s.startsWith("00")) d = d.slice(2);
  if (!d) return { ok: false, error: "Telefone sem números" };

  if (plus) {
    if (d.startsWith("55")) {
      const n = d.slice(2);
      return n.length === 10 || n.length === 11 ? brNational(n) : { ok: false, error: "Telefone do Brasil com tamanho inválido" };
    }
    if (d.length < 8 || d.length > 15) return { ok: false, error: "Telefone internacional com tamanho inválido" };
    return { ok: true, phone: d, display: `+${d}` };
  }
  if (defaultCountry !== "55") {
    const full = d.startsWith(defaultCountry) ? d : `${defaultCountry}${d.replace(/^0+/, "")}`;
    if (full.length < 8 || full.length > 15) return { ok: false, error: "Telefone com tamanho inválido" };
    return { ok: true, phone: full, display: `+${full}` };
  }
  // Brasil sem "+": tira zero de longa distância / operadora (0 31…, 0xx15 31…)
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return brNational(d.slice(2));
  d = d.replace(/^0+/, "");
  if (d.length === 12 || d.length === 13) d = d.slice(2); // 0 + operadora (2 dígitos) + DDD + número
  if (d.length === 10 || d.length === 11) return brNational(d);
  if (d.length === 8 || d.length === 9) return { ok: false, error: "Falta o DDD" };
  return { ok: false, error: "Telefone com tamanho inválido" };
}

/** Link oficial de conversa do WhatsApp com o texto preenchido (o envio continua manual). */
export function waLink(phone: string, text: string) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
