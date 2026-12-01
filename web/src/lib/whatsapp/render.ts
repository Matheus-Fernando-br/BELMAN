// Variáveis nas mensagens: {{nome}}, {{primeiro_nome}}, {{telefone}}, {{empresa}}.
// Regra de segurança: nenhuma mensagem sai com variável vazia, desconhecida ou sem substituir.

import { formatPhone } from "./phone";

export const VARIABLES = [
  ["nome", "Nome completo"],
  ["primeiro_nome", "Primeiro nome"],
  ["telefone", "Telefone"],
  ["empresa", "Empresa"],
] as const;
export type VariableKey = (typeof VARIABLES)[number][0];

export type ContactVars = { name: string; phone: string; company?: string | null };

const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;

export function valueOf(key: string, c: ContactVars): string | null {
  const k = key.trim().toLowerCase();
  if (k === "nome") return c.name?.trim() || null;
  if (k === "primeiro_nome") return c.name?.trim().split(/\s+/)[0] || null;
  if (k === "telefone") return c.phone ? formatPhone(c.phone) : null;
  if (k === "empresa") return c.company?.trim() || null;
  return null;
}

/** Variáveis usadas num texto (na ordem em que aparecem, sem repetir). */
export function variablesIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(TOKEN)) if (!out.includes(m[1].trim())) out.push(m[1].trim());
  return out;
}

export type Rendered = { ok: true; text: string } | { ok: false; text: string; error: string };

/** Troca as variáveis do Studio pelo dado do contato. */
export function renderMessage(template: string, c: ContactVars): Rendered {
  const missing: string[] = [];
  const text = template.replace(TOKEN, (all, key: string) => {
    const known = VARIABLES.some(([v]) => v === key.trim().toLowerCase());
    const v = known ? valueOf(key, c) : null;
    if (v == null) missing.push(known ? `{{${key.trim()}}} vazio` : `{{${key.trim()}}} não existe`);
    return v ?? all;
  });
  if (!template.trim()) return { ok: false, text, error: "Mensagem vazia" };
  if (missing.length) return { ok: false, text, error: missing.join(", ") };
  return { ok: true, text };
}

// ---------------------------------------------------------------- modelos da Meta ({{1}} ou {{nome_param}})

/** O que preenche cada variável do modelo da Meta: um campo do contato ou um texto fixo. */
export type ParamSource = { kind: "campo"; field: VariableKey } | { kind: "fixo"; text: string };
export type ParamMap = Record<string, ParamSource>;

export type MetaParams = { ok: true; params: { name: string; text: string }[]; preview: string } | { ok: false; preview: string; error: string };

/** Monta os parâmetros do corpo de um modelo da Meta para um contato e a prévia do texto. */
export function metaParams(body: string, map: ParamMap, c: ContactVars): MetaParams {
  const names = variablesIn(body);
  const params: { name: string; text: string }[] = [];
  const errors: string[] = [];
  for (const n of names) {
    const src = map[n];
    const v = !src ? null : src.kind === "fixo" ? src.text.trim() || null : valueOf(src.field, c);
    if (v == null) errors.push(`variável {{${n}}} ${src ? "vazia" : "sem valor escolhido"}`);
    // a Meta recusa parâmetro com quebra de linha, tab ou mais de 4 espaços seguidos
    params.push({ name: n, text: (v ?? "").replace(/[\n\t]+/g, " ").replace(/ {4,}/g, "   ") });
  }
  const preview = body.replace(TOKEN, (all, k: string) => params.find((p) => p.name === k.trim())?.text || all);
  return errors.length ? { ok: false, preview, error: errors.join(", ") } : { ok: true, params, preview };
}
