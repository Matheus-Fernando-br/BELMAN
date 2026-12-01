// Leitura de planilhas no navegador (sem enviar o arquivo a ninguém): CSV e XLSX.
// XLSX é um .zip com XML: abre com fflate (já usado no projeto) e lê a primeira aba.

import { strFromU8, unzipSync } from "fflate";

export type Sheet = { headers: string[]; rows: string[][] };

/** CSV com vírgula, ponto e vírgula ou tab; aspas e quebras de linha dentro de aspas. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, "");
  const first = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", ",", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const xmlText = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** Primeira aba de um .xlsx como linhas de texto. */
export function parseXlsx(data: Uint8Array): string[][] {
  const files = unzipSync(data, { filter: (f) => f.name.startsWith("xl/") });
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "");
  // descobre o arquivo da primeira aba pelo workbook + relações
  const wb = read("xl/workbook.xml");
  const rid = wb.match(/<sheet\b[^>]*r:id="([^"]+)"/)?.[1];
  const rels = read("xl/_rels/workbook.xml.rels");
  const target = rid ? new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ?? new RegExp(`Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels)?.[1] : null;
  const sheetPath = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`) : "xl/worksheets/sheet1.xml";
  const sheet = read(sheetPath) || read("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("Não encontrei a planilha dentro do arquivo.");
  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, "")));
  const rows: string[][] = [];
  for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const inner = c[2] ?? "";
      let v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
      if (type === "s") v = shared[Number(v)] ?? "";
      else if (type === "inlineStr") v = xmlText(inner.match(/<is>([\s\S]*?)<\/is>/)?.[1] ?? "");
      else v = xmlText(v);
      // número grande salvo como 3.1999990001E10 → 31999990001
      if (!type && /^\d+(\.\d+)?E\+?\d+$/i.test(v)) v = BigInt(Math.round(Number(v))).toString();
      else if (!type && /^\d+\.0+$/.test(v)) v = v.replace(/\.0+$/, "");
      const idx = ref ? colIndex(ref) : row.length;
      while (row.length < idx) row.push("");
      row[idx] = v;
    }
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
}

/** Lê o arquivo escolhido (CSV ou XLSX) e separa cabeçalho e linhas. */
export async function readSheetFile(file: File): Promise<Sheet> {
  const name = file.name.toLowerCase();
  let rows: string[][];
  if (name.endsWith(".xlsx")) rows = parseXlsx(new Uint8Array(await file.arrayBuffer()));
  else if (name.endsWith(".csv") || name.endsWith(".txt")) rows = parseCsv(await file.text());
  else if (name.endsWith(".xls")) throw new Error("Arquivo .xls antigo: abra no Excel e salve como .xlsx ou .csv.");
  else throw new Error("Use uma planilha .xlsx ou .csv.");
  return splitHeader(rows);
}

const PHONE_HINT = /telefone|celular|whats|fone|phone|n[uú]mero|contato|tel\b/i;
const NAME_HINT = /^nome|name|cliente|contato\s*nome/i;
const COMPANY_HINT = /empresa|company|loja|neg[oó]cio/i;

/** Se a primeira linha parecer cabeçalho (texto, sem telefone), vira cabeçalho. */
export function splitHeader(rows: string[][]): Sheet {
  if (!rows.length) return { headers: [], rows: [] };
  const width = Math.max(...rows.map((r) => r.length));
  const norm = rows.map((r) => Array.from({ length: width }, (_, i) => String(r[i] ?? "").trim()));
  const first = norm[0];
  const looksHeader = first.some((c) => PHONE_HINT.test(c) || NAME_HINT.test(c)) || first.every((c) => !/\d{6,}/.test(c.replace(/\D/g, "")));
  if (looksHeader) return { headers: first.map((h, i) => h || `Coluna ${i + 1}`), rows: norm.slice(1) };
  return { headers: first.map((_, i) => `Coluna ${i + 1}`), rows: norm };
}

/** Adivinha as colunas de nome, telefone e empresa (pelo título ou pelo conteúdo). */
export function guessColumns(sheet: Sheet): { name: number; phone: number; company: number } {
  const byHeader = (re: RegExp, not: number[] = []) => sheet.headers.findIndex((h, i) => re.test(h) && !not.includes(i));
  let phone = byHeader(PHONE_HINT);
  if (phone < 0) {
    // a coluna com mais valores "cheios de dígitos"
    const score = sheet.headers.map((_, i) => sheet.rows.slice(0, 50).filter((r) => (r[i] ?? "").replace(/\D/g, "").length >= 8).length);
    const best = score.indexOf(Math.max(...score));
    phone = score[best] > 0 ? best : -1;
  }
  let name = byHeader(NAME_HINT, [phone]);
  if (name < 0) name = sheet.headers.findIndex((_, i) => i !== phone && sheet.rows.slice(0, 20).some((r) => /[a-zA-ZÀ-ú]{2,}/.test(r[i] ?? "")));
  const company = byHeader(COMPANY_HINT, [phone, name]);
  return { name, phone, company };
}
